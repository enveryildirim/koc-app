import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { forbidden, invalid, notFound, unauthorized } from "@/shared/errors";
import { getFile, putFile, removeFiles, sniff, type FileKind } from "@/shared/storage";
import { field, parse, z } from "@/shared/validation";
import { adminOrThrow, getSession } from "@/modules/identity/server";
import {
  cleanPage, SUPPORT_LIMITS, TICKET_CATEGORIES, type AdminFilter, type SupportMessageView, type TicketCategory, type TicketDetail,
  type TicketStatus, type TicketSummary,
} from "../index";

/**
 * Destek talepleri. İki taraf:
 * - Kurum tarafı (requester): hesabı olan ve bir kurumda etkin olan kullanıcı. Kurum yöneticisi kurumun bütün taleplerini, üye yalnızca
 *   kendi açtıklarını görür. Kişisel giriş linkiyle gelen öğretmen / etüt mesulü talep açamaz (hesabı yoktur).
 * - Platform yöneticisi (admin): bütün kurumların talepleri.
 * Ekran görüntüleri talebin kurumunun deposuna yazılır; yalnızca talebi görebilen indirebilir.
 */

type Requester = { userId: string; institutionId: string; owner: boolean };

async function requesterOrThrow(): Promise<Requester> {
  const s = await getSession();
  if (!s) throw unauthorized();
  if (!s.account || !s.active) throw forbidden("Destek talebi bir kuruma bağlı hesapla açılır.");
  return { userId: s.account.id, institutionId: s.active.id, owner: s.active.role === "OWNER" };
}

/** Sayfalar için: kurum tarafı kullanıcı mı (değilse null; giriş yönlendirmesini sayfa yapar). */
export async function supportRequester() {
  const s = await getSession();
  return s?.account && s.active ? { userId: s.account.id, institutionId: s.active.id, owner: s.active.role === "OWNER" } : null;
}

const visibleTo = (r: Requester): Prisma.SupportTicketWhereInput => ({ institutionId: r.institutionId, ...(r.owner ? {} : { userId: r.userId }) });

/* ------------------------------ Görseller ------------------------------ */

const keysOf = (json: string): string[] => {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
};

function checkImages(images: Uint8Array[]) {
  if (images.length > SUPPORT_LIMITS.images) throw invalid(`Bir mesaja en fazla ${SUPPORT_LIMITS.images} görsel eklenebilir.`);
  for (const b of images) {
    const k = sniff(b);
    if (!k || k === "pdf") throw invalid("Ekran görüntüsü PNG, JPG ya da WEBP olmalı.");
    if (b.length > SUPPORT_LIMITS.imageMB * 1024 * 1024) throw invalid(`Bir görsel en fazla ${SUPPORT_LIMITS.imageMB} MB olabilir.`);
  }
}

async function storeImages(institutionId: string, images: Uint8Array[]) {
  const keys: string[] = [];
  try {
    for (const b of images) keys.push(await putFile(institutionId, sniff(b) as FileKind, b));
  } catch (e) {
    await removeFiles(institutionId, keys);
    throw e;
  }
  return keys;
}

/* ------------------------------ Okuma ------------------------------ */

const SUMMARY = {
  id: true, subject: true, category: true, status: true, lastMessageAt: true, adminReadAt: true, requesterReadAt: true,
  institution: { select: { name: true } },
  user: { select: { name: true } },
  messages: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true, fromAdmin: true } },
} as const satisfies Prisma.SupportTicketSelect;

type SummaryRow = Prisma.SupportTicketGetPayload<{ select: typeof SUMMARY }>;

/** Okunmamış: karşı taraf son mesajı yazmış ve bu taraf talebi o mesajdan sonra açmamış. */
function summary(r: SummaryRow, side: "admin" | "requester"): TicketSummary {
  const last = r.messages[0];
  const readAt = side === "admin" ? r.adminReadAt : r.requesterReadAt;
  const fromOther = !!last && last.fromAdmin === (side === "requester");
  return {
    id: r.id, subject: r.subject, category: r.category as TicketCategory, status: r.status as TicketStatus,
    lastMessageAt: r.lastMessageAt.toISOString(), unread: fromOther && (!readAt || readAt < r.lastMessageAt),
    preview: (last?.body ?? "").split("\n").find((l) => l.trim())?.trim().slice(0, 140) ?? "",
    institution: r.institution.name, requester: r.user?.name ?? "Silinmiş hesap",
  };
}

/** Kurum tarafının talepleri (son yazışma önce). */
export async function myTickets() {
  const r = await requesterOrThrow();
  const rows = await prisma.supportTicket.findMany({ where: visibleTo(r), orderBy: { lastMessageAt: "desc" }, select: SUMMARY, take: 200 });
  return rows.map((row) => summary(row, "requester"));
}

const ADMIN_WHERE: Record<AdminFilter, Prisma.SupportTicketWhereInput> = {
  open: { status: "OPEN" }, answered: { status: "ANSWERED" }, closed: { status: "CLOSED" }, all: {},
};

/** Platform yöneticisinin listesi: süzgece göre, son yazışma önce. Sayılar süzgeç sekmeleri içindir. */
export async function ticketsForAdmin(filter: AdminFilter) {
  await adminOrThrow();
  const [rows, counts] = await Promise.all([
    prisma.supportTicket.findMany({ where: ADMIN_WHERE[filter], orderBy: { lastMessageAt: "desc" }, select: SUMMARY, take: 300 }),
    prisma.supportTicket.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const n = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  return {
    tickets: rows.map((row) => summary(row, "admin")),
    counts: { open: n("OPEN"), answered: n("ANSWERED"), closed: n("CLOSED"), all: n("OPEN") + n("ANSWERED") + n("CLOSED") },
  };
}

async function detail(where: Prisma.SupportTicketWhereInput, side: "admin" | "requester"): Promise<TicketDetail | null> {
  const t = await prisma.supportTicket.findFirst({
    where,
    select: {
      ...SUMMARY, page: true, createdAt: true, user: { select: { name: true, email: true } },
      messages: { orderBy: { createdAt: "asc" }, select: { id: true, body: true, fromAdmin: true, images: true, createdAt: true, author: { select: { name: true } } } },
    },
  });
  if (!t) return null;
  // Açınca okundu sayılır (özet, okundu işaretinden önceki hâliyle hesaplanır)
  await prisma.supportTicket.update({ where: { id: t.id }, data: side === "admin" ? { adminReadAt: new Date() } : { requesterReadAt: new Date() } });
  const messages: SupportMessageView[] = t.messages.map((m) => ({
    id: m.id, body: m.body, fromAdmin: m.fromAdmin, createdAt: m.createdAt.toISOString(), images: keysOf(m.images),
    author: m.fromAdmin && side === "requester" ? "Destek ekibi" : (m.author?.name ?? (m.fromAdmin ? "Platform yöneticisi" : "Silinmiş hesap")),
  }));
  return {
    ...summary({ ...t, messages: t.messages.slice(-1) }, side), page: t.page, createdAt: t.createdAt.toISOString(),
    requesterEmail: t.user?.email ?? "", messages,
  };
}

/** Kurum tarafı: talebin yazışması (görebildiği talep değilse null). Açınca okundu sayılır. */
export async function myTicket(id: string) {
  return detail({ id, ...visibleTo(await requesterOrThrow()) }, "requester");
}

/** Platform yöneticisi: talebin yazışması. Açınca okundu sayılır. */
export async function ticketForAdmin(id: string) {
  await adminOrThrow();
  return detail({ id }, "admin");
}

/** Kurum tarafı menüsündeki sayı: okunmamış yanıtı olan talepler. Kurum tarafı değilse 0. */
export async function unreadForRequester() {
  const r = await supportRequester();
  if (!r) return 0;
  const rows = await prisma.supportTicket.findMany({ where: { ...visibleTo(r), status: { not: "OPEN" } }, select: SUMMARY });
  return rows.filter((row) => summary(row, "requester").unread).length;
}

/** Platform yöneticisinin menüsündeki sayı: yanıt bekleyen talepler. */
export async function openTicketCount() {
  return prisma.supportTicket.count({ where: { status: "OPEN" } });
}

/* ------------------------------ Yazma ------------------------------ */

const body = z.string("Mesajınızı yazın.").transform((s) => s.replace(/\r\n?/g, "\n").trim())
  .pipe(z.string().min(1, "Mesajınızı yazın.").max(SUPPORT_LIMITS.body, `Mesaj en fazla ${SUPPORT_LIMITS.body} karakter olabilir.`));

const TicketInput = z.object({
  subject: field.text(SUPPORT_LIMITS.subject, "Konuyu yazın."),
  category: z.enum(Object.keys(TICKET_CATEGORIES) as [TicketCategory, ...TicketCategory[]], "Talep türünü seçin."),
  body,
  page: z.unknown().optional().transform(cleanPage),
});

const ReplyInput = z.object({ body, close: z.preprocess((v) => v === true || v === "1" || v === "true", z.boolean()) });
const StatusInput = z.object({ status: z.enum(["OPEN", "CLOSED"], "Geçersiz durum.") });

/** Yeni talep ve ilk mesajı. Girdi: { subject, category, body, page }; images: ekran görüntüleri. */
export async function createTicket(input: unknown, images: Uint8Array[]) {
  const r = await requesterOrThrow();
  const t = parse(TicketInput, input);
  checkImages(images);
  const keys = await storeImages(r.institutionId, images);
  try {
    const ticket = await prisma.supportTicket.create({
      data: {
        institutionId: r.institutionId, userId: r.userId, subject: t.subject, category: t.category, page: t.page,
        requesterReadAt: new Date(), messages: { create: { authorId: r.userId, body: t.body, images: JSON.stringify(keys) } },
      },
      select: { id: true },
    });
    return ticket;
  } catch (e) {
    await removeFiles(r.institutionId, keys);
    throw e;
  }
}

async function addMessage(ticket: { id: string; institutionId: string }, authorId: string, fromAdmin: boolean, input: unknown, images: Uint8Array[]) {
  const { body: text, close } = parse(ReplyInput, input);
  checkImages(images);
  const keys = await storeImages(ticket.institutionId, images);
  const now = new Date();
  // Yazan taraf yanıtı bekleyen taraf olur; "gönder ve kapat" talebi kapatır
  const status: TicketStatus = close ? "CLOSED" : fromAdmin ? "ANSWERED" : "OPEN";
  try {
    await prisma.$transaction([
      prisma.supportMessage.create({ data: { ticketId: ticket.id, authorId, fromAdmin, body: text, images: JSON.stringify(keys) } }),
      prisma.supportTicket.update({ where: { id: ticket.id }, data: { status, lastMessageAt: now, ...(fromAdmin ? { adminReadAt: now } : { requesterReadAt: now }) } }),
    ]);
  } catch (e) {
    await removeFiles(ticket.institutionId, keys);
    throw e;
  }
  return { status };
}

/** Kurum tarafı yanıtı. Kapalı talebe yazmak talebi yeniden açar. Girdi: { body, close? }. */
export async function replyAsRequester(id: string, input: unknown, images: Uint8Array[]) {
  const r = await requesterOrThrow();
  const t = await prisma.supportTicket.findFirst({ where: { id, ...visibleTo(r) }, select: { id: true, institutionId: true } });
  if (!t) throw notFound("Talep bulunamadı.");
  return addMessage(t, r.userId, false, input, images);
}

/** Platform yöneticisinin yanıtı. Girdi: { body, close? }. */
export async function replyAsAdmin(id: string, input: unknown, images: Uint8Array[]) {
  const admin = await adminOrThrow();
  const t = await prisma.supportTicket.findUnique({ where: { id }, select: { id: true, institutionId: true } });
  if (!t) throw notFound("Talep bulunamadı.");
  return addMessage(t, admin.id, true, input, images);
}

/**
 * Talebi kapatır ya da yeniden açar (iki taraf da). Yeniden açılan talep yönetici yanıtını bekler.
 * Girdi: { status: "CLOSED" | "OPEN" }.
 */
export async function setTicketStatus(id: string, input: unknown, side: "admin" | "requester") {
  const { status } = parse(StatusInput, input);
  const where: Prisma.SupportTicketWhereInput = side === "admin" ? (await adminOrThrow(), { id }) : { id, ...visibleTo(await requesterOrThrow()) };
  const result = await prisma.supportTicket.updateMany({ where, data: { status } });
  if (!result.count) throw notFound("Talep bulunamadı.");
  return { status };
}

/** Talepteki ekran görüntüsü: yalnızca talebi görebilen (kurum tarafı ya da platform yöneticisi) ve anahtar talebe aitse. */
export async function ticketImage(id: string, key: string) {
  const s = await getSession();
  if (!s) throw unauthorized();
  const where: Prisma.SupportTicketWhereInput = s.admin ? { id } : s.account && s.active
    ? { id, ...visibleTo({ userId: s.account.id, institutionId: s.active.id, owner: s.active.role === "OWNER" }) }
    : { id: "" };
  const t = await prisma.supportTicket.findFirst({ where, select: { institutionId: true, messages: { select: { images: true } } } });
  if (!t || !t.messages.some((m) => keysOf(m.images).includes(key))) throw notFound("Görsel bulunamadı.");
  const f = await getFile(t.institutionId, key);
  if (!f) throw notFound("Görsel bulunamadı.");
  return f;
}
