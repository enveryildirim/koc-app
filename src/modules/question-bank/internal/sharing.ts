import { prisma } from "@/shared/db";
import { conflict, forbidden, invalid, notFound, unauthorized } from "@/shared/errors";
import { getFile, putFile, removeFiles, sniff } from "@/shared/storage";
import type { Session } from "@/modules/identity/server";
import { answerLabel, needsAnswer, normalizeAnswer, parseContent, searchKey, TEXT_LIMITS } from "../written";
import { cleanWritten, tidyBank } from "./items";
import type { WrittenMeta } from "../types";

const publicOrder = [{ publishedAt: "desc" }, { questionId: "desc" }] as const;
const pageSize = 24;
export const SHARE_SCOPES = ["KURUM", "GENEL"] as const;

function accountId(session: Session) {
  if (!session.account) throw forbidden("Kişisel sorular için kullanıcı hesabınızla giriş yapın.");
  return session.account.id;
}

function activeInstitution(session: Session, expected?: unknown) {
  if (!session.ownerId) throw forbidden("Önce bir kurum seçin.");
  if (expected !== undefined && expected !== session.ownerId) throw conflict("Aktif kurum değişti. Sayfayı yenileyin.");
  return session.ownerId;
}

export function mayReviewShares(session: Session) {
  return session.active?.role === "OWNER" || session.staff?.role === "MENTOR";
}

function requireReviewer(session: Session, expected: unknown) {
  if (!mayReviewShares(session)) throw forbidden("Bu işlem kurum yöneticisine açık.");
  return activeInstitution(session, expected);
}

function scopeOf(value: unknown) {
  if (value !== "KURUM" && value !== "GENEL") throw invalid("Kurum veya Genel görünürlüğünü seçin.");
  return value;
}

function confirmPublication(confirmed: unknown) {
  if (confirmed !== true) throw invalid("Genel yayın için soru ve paylaşım izni kontrolünü onaylayın.");
}

export async function listPersonalQuestions(session: Session, page: number) {
  const where = { userId: accountId(session) };
  const [rows, total] = await Promise.all([
    prisma.personalQuestion.findMany({
      where, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: pageSize, skip: (page - 1) * pageSize,
      include: {
        institution: { select: { name: true } },
        sharedItem: { select: { ownerId: true, archivedAt: true, publication: { select: { questionId: true } } } },
      },
    }),
    prisma.personalQuestion.count({ where }),
  ]);
  return { rows, total, pageSize };
}

export async function editPersonalQuestion(session: Session, id: string | null, body: Record<string, unknown>) {
  const userId = accountId(session);
  const subject = String(body.subject ?? "").trim();
  const grade = String(body.grade ?? "").trim();
  if (!subject || subject.length > 60) throw invalid("1–60 karakterlik bir ders adı girin.");
  if (grade.length > 20) throw invalid("Seviye en fazla 20 karakter olabilir.");
  const written = cleanWritten(body as WrittenMeta, false);
  if (body.answer && !written.answer) throw invalid("Cevap, soru türü veya şıklarla uyuşmuyor.");
  const data = {
    subject, grade, type: written.type, content: JSON.stringify(written.content), answer: written.answer,
    explanation: String(body.explanation ?? "").trim().slice(0, TEXT_LIMITS.explanation),
  };
  if (!id) return prisma.personalQuestion.create({ data: { userId, ...data }, select: { id: true } });
  const result = await prisma.personalQuestion.updateMany({
    where: { id, userId, requestedScope: null, sharedItem: { is: null } }, data,
  });
  if (!result.count) throw conflict("Soruyu düzenlemek için paylaşımı veya bekleyen isteği geri çekin.");
  return { id };
}

export async function requestQuestionShare(session: Session, id: string, body: Record<string, unknown>) {
  const userId = accountId(session);
  const institutionId = activeInstitution(session, body.institutionId);
  const scope = scopeOf(body.scope);
  await prisma.$transaction(async (tx) => {
    const membership = await tx.institutionMembership.findUnique({ where: { userId_institutionId: { userId, institutionId } } });
    if (!membership) throw forbidden("Bu kuruma üyeliğiniz yok.");
    const q = await tx.personalQuestion.findFirst({
      where: { id, userId }, include: { sharedItem: { include: { publication: { select: { questionId: true } } } } },
    });
    if (!q) throw notFound("Kişisel soru bulunamadı.");
    if (q.requestedScope) throw conflict("Bu soru için zaten bir paylaşım isteği var.");
    if (q.sharedItem && (q.sharedItem.ownerId !== institutionId || scope === "KURUM" || q.sharedItem.publication)) {
      throw conflict("Yeni bir paylaşım için önce mevcut paylaşımı geri çekin.");
    }
    if (needsAnswer(q.type) && !q.answer) throw invalid("Paylaşım isteği göndermek için doğru cevabı girin.");
    await tx.personalQuestion.update({ where: { id }, data: { institutionId, requestedScope: scope, requestedAt: new Date() } });
  });
}

export async function withdrawPersonalQuestion(session: Session, id: string) {
  const userId = accountId(session);
  const cleanup = await prisma.$transaction(async (tx) => {
    const q = await tx.personalQuestion.findFirst({
      where: { id, userId }, include: { sharedItem: { include: { publication: { select: { imageKey: true } } } } },
    });
    if (!q) throw notFound("Kişisel soru bulunamadı.");
    if (q.sharedItem) {
      await tx.questionPublication.deleteMany({ where: { questionId: q.sharedItem.id } });
      await tx.questionItem.update({
        where: { id: q.sharedItem.id },
        data: { personalQuestionId: null, archivedAt: q.sharedItem.archivedAt ?? new Date(), withdrawnByAuthorAt: new Date() },
      });
    }
    await tx.personalQuestion.update({ where: { id }, data: { institutionId: null, requestedScope: null, requestedAt: null } });
    return q.sharedItem?.publication ? { ownerId: q.sharedItem.ownerId, imageKey: q.sharedItem.publication.imageKey } : null;
  });
  if (cleanup) await removeFiles(cleanup.ownerId, [cleanup.imageKey]);
}

export async function cancelQuestionShare(session: Session, id: string) {
  const userId = accountId(session);
  const result = await prisma.personalQuestion.updateMany({
    where: { id, userId, requestedScope: { in: [...SHARE_SCOPES] } },
    data: { requestedScope: null, requestedAt: null },
  });
  if (!result.count) throw notFound("Paylaşım isteği bulunamadı.");
}

export async function reviewQuestionShare(session: Session, id: string, body: Record<string, unknown>) {
  const ownerId = requireReviewer(session, body.institutionId);
  if (body.action !== "approve" && body.action !== "reject") throw invalid("Geçerli bir inceleme işlemi seçin.");
  await prisma.$transaction(async (tx) => {
    const q = await tx.personalQuestion.findFirst({
      where: { id, institutionId: ownerId, requestedScope: { in: [...SHARE_SCOPES] } },
      include: { sharedItem: true },
    });
    if (!q) throw notFound("Paylaşım isteği bulunamadı.");
    const clear = { requestedScope: null, requestedAt: null };
    if (body.action === "reject") {
      await tx.personalQuestion.update({ where: { id }, data: q.sharedItem ? clear : { ...clear, institutionId: null } });
      return;
    }
    const membership = await tx.institutionMembership.findUnique({ where: { userId_institutionId: { userId: q.userId, institutionId: ownerId } } });
    if (!membership) throw conflict("Soruyu gönderen kullanıcının kurum üyeliği sona ermiş.");
    const general = q.requestedScope === "GENEL";
    if (general) confirmPublication(body.confirmed);
    const content = parseContent(q.content);
    if (!content || (needsAnswer(q.type) && !q.answer)) throw invalid("Soru metnini ve cevabı kontrol edin.");
    if (q.sharedItem && (q.sharedItem.ownerId !== ownerId || q.sharedItem.archivedAt || q.sharedItem.needsReview)) {
      throw conflict("Kurum havuzundaki soru paylaşılmaya uygun durumda değil.");
    }
    const text = [content.stem, ...(content.options ?? [])].join("\n");
    const item = q.sharedItem ?? await tx.questionItem.create({
      data: {
        personalQuestionId: id, ownerId, subject: q.subject, grade: q.grade, type: q.type, content: q.content,
        answer: q.answer, explanation: q.explanation, text, searchText: searchKey(`${q.subject}\n${text}`), basis: "original",
      },
    });
    if (general) {
      await tx.questionPublication.create({
        data: { questionId: item.id, ownerId, subject: q.subject, grade: q.grade, type: q.type, content: q.content },
      });
    }
    await tx.personalQuestion.update({ where: { id }, data: clear });
  });
  // Kuruma alınan soruyu ders kataloğuna bağla (işlem içinde kataloğa yazılamaz: SQLite tek yazıcı); yalnız değişen sorular yazılır
  if (body.action === "approve") await tidyBank(ownerId);
}

export async function listShareRequests(session: Session, page: number) {
  const institutionId = requireReviewer(session, undefined);
  const where = { institutionId, requestedScope: { in: [...SHARE_SCOPES] } };
  const [rows, total] = await Promise.all([
    prisma.personalQuestion.findMany({
      where, include: { user: { select: { name: true } } }, orderBy: [{ requestedAt: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize,
    }),
    prisma.personalQuestion.count({ where }),
  ]);
  return { rows: rows.map(({ userId: _userId, ...row }) => (void _userId, { ...row, answer: answerLabel(row.type, row.answer) })), total, pageSize };
}

export function countShareRequests(institutionId: string) {
  return prisma.personalQuestion.count({ where: { institutionId, requestedScope: { in: [...SHARE_SCOPES] } } });
}

export async function listInstitutionQuestions(session: Session, page: number, subject: string, grade: string) {
  const ownerId = activeInstitution(session);
  const eligible = { ownerId, needsReview: false, archivedAt: null };
  const where = { ...eligible, ...(subject ? { subject } : {}), ...(grade ? { grade } : {}) };
  const [rows, total, filters] = await Promise.all([
    prisma.questionItem.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize,
      select: {
        id: true, subject: true, grade: true, type: true, content: true, imageKey: true, answer: true,
      },
    }),
    prisma.questionItem.count({ where }),
    prisma.questionItem.groupBy({ by: ["subject", "grade"], where: eligible }),
  ]);
  return {
    rows: rows.map(({ imageKey, answer, ...row }) => ({ ...row, hasImage: !!imageKey, answer: answerLabel(row.type, answer) })),
    filters, total, pageSize,
  };
}

export async function listGeneralQuestions(session: Session | null, page: number, subject: string, grade: string) {
  if (!session) throw unauthorized();
  const eligible = { question: { archivedAt: null, needsReview: false } };
  const where = { ...eligible, ...(subject ? { subject } : {}), ...(grade ? { grade } : {}) };
  const [rows, total, filters] = await Promise.all([
    prisma.questionPublication.findMany({ where, orderBy: [...publicOrder], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.questionPublication.count({ where }),
    prisma.questionPublication.groupBy({ by: ["subject", "grade"], where: eligible }),
  ]);
  const ids = [...new Set(rows.map((row) => row.ownerId))];
  const institutions = new Map((await prisma.institution.findMany({
    where: { id: { in: ids } }, select: { id: true, name: true },
  })).map((r) => [r.id, r.name]));
  return {
    rows: rows.map(({ ownerId, imageKey, ...r }) => ({ ...r, institutionName: institutions.get(ownerId), hasImage: !!imageKey })),
    total, filters, pageSize,
  };
}

export async function changeGeneralPublication(session: Session, id: string, body: Record<string, unknown>) {
  const ownerId = requireReviewer(session, body.institutionId);
  const q = await prisma.questionItem.findFirst({
    where: { id, ownerId },
    select: { content: true, type: true, subject: true, grade: true, archivedAt: true, needsReview: true, answer: true, imageKey: true, personalQuestionId: true, withdrawnByAuthorAt: true },
  });
  if (!q) throw notFound("Kurum sorusu bulunamadı.");
  if (body.action === "withdraw") {
    const previous = await prisma.$transaction(async (tx) => {
      const previous = await tx.questionPublication.findUnique({ where: { questionId: id } });
      await tx.questionPublication.deleteMany({ where: { questionId: id, ownerId } });
      return previous;
    });
    if (previous) await removeFiles(ownerId, [previous.imageKey]);
    return;
  }
  if (body.action !== "publish") throw invalid("Geçerli bir yayın işlemi seçin.");
  if (q.personalQuestionId) throw forbidden("Bu sorunun Genel yayını için sahibinin paylaşım isteği gerekir.");
  confirmPublication(body.confirmed);
  const content = parseContent(q.content);
  if (q.archivedAt || q.needsReview || q.withdrawnByAuthorAt) throw conflict("Soru genel yayından önce kurum havuzunda onaylanmalı.");
  if (needsAnswer(q.type) && !q.answer) throw invalid("Genel yayından önce doğru cevabı girin.");
  if (!content && !q.imageKey) throw invalid("Yayımlanacak soru içeriği bulunamadı.");
  if (q.type === "MC" && content && ((content.options?.length ?? 0) < 2 || !normalizeAnswer("MC", q.answer, content.options?.length))) {
    throw invalid("Doğru cevap şıklarla uyuşmuyor.");
  }
  let imageKey = "";
  if (q.imageKey) {
    const file = await getFile(ownerId, q.imageKey);
    const kind = file && sniff(file.data);
    if (!file || !kind || kind === "pdf") throw notFound("Soru görseli bulunamadı.");
    imageKey = await putFile(ownerId, kind, file.data);
  }
  let previous: string | undefined;
  try {
    previous = await prisma.$transaction(async (tx) => {
      const current = await tx.questionItem.findFirst({
        where: { id, ownerId, archivedAt: null, needsReview: false },
        select: { content: true, answer: true, imageKey: true, type: true, subject: true, grade: true },
      });
      if (!current || current.content !== q.content || current.imageKey !== q.imageKey || current.answer !== q.answer ||
          current.type !== q.type || current.subject !== q.subject || current.grade !== q.grade) {
        throw conflict("Soru değişti. Güncel sürümü yeniden kontrol edin.");
      }
      const prior = await tx.questionPublication.findUnique({ where: { questionId: id }, select: { imageKey: true } });
      const data = { ownerId, subject: q.subject, grade: q.grade, type: q.type, content: q.content, imageKey };
      await tx.questionPublication.upsert({ where: { questionId: id }, create: { questionId: id, ...data }, update: { ...data, publishedAt: new Date() } });
      return prior?.imageKey;
    });
  } catch (e) {
    if (imageKey) await removeFiles(ownerId, [imageKey]);
    throw e;
  }
  if (previous) await removeFiles(ownerId, [previous]);
}

export async function sharedQuestionImage(session: Session | null, id: string, general: boolean) {
  if (!session) throw unauthorized();
  const item = general
    ? await prisma.questionPublication.findFirst({
      where: { questionId: id, question: { archivedAt: null, needsReview: false } }, select: { ownerId: true, imageKey: true },
    })
    : session.ownerId
      ? await prisma.questionItem.findFirst({
        where: { id, ownerId: session.ownerId, archivedAt: null, needsReview: false }, select: { ownerId: true, imageKey: true },
      })
      : null;
  const file = item?.imageKey ? await getFile(item.ownerId, item.imageKey) : null;
  if (!file) throw notFound("Soru görseli bulunamadı.");
  return file;
}
