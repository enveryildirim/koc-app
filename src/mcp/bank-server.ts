/**
 * Question bank MCP server (tools and prompts), shared by the two entry points:
 * - local stdio: src/mcp/server.ts (`npm run mcp`), owner from MCP_OWNER_EMAIL or the only account, images by local path or base64;
 * - remote HTTP: src/app/api/mcp/route.ts, unit and scope from the OAuth grant (chosen on the consent screen), images as base64 only.
 *   Scope: read-only connections get no writing tools or prompts; subject / grade limits hide every question, subject,
 *   grade and curriculum row outside them, and saving outside them is refused.
 *
 * Lets whichever agent the user is working in (Claude Code, Claude Desktop, Cursor…) put questions into the bank, however
 * the user wants them made (transcribed from their material, adapted, or newly written): the agent does the work;
 * this server supplies the institution's context, validates and saves (images are copied into the bank's storage).
 * Questions added here are stored with origin "AI" and stay "pending review" until a teacher approves them in the bank.
 *
 * Like src/app, this is a thin entry layer: it calls modules' server.ts functions and never touches the database directly.
 * Modules are imported inside createBankServer so the stdio entry can set cwd and env first.
 */
import path from "path";
import os from "os";
import { constants, existsSync, readFileSync } from "fs";
import { open } from "fs/promises";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { MCP_ID, MCP_NAME } from "@/shared/mcp";
import packageInfo from "../../package.json";
import { AppError, invalid } from "@/shared/errors";
import { importQuestionsPrompt, INSTRUCTIONS, maintainQuestionsPrompt, transcribeQuestionsPrompt, writeQuestionsPrompt } from "./guide";

/** Institution rules (layer 2–3), read on every call so edits apply without restarting. Relative to the repo root (cwd). */
const institutionRules = () => {
  const f = path.join(process.cwd(), "src/mcp/rules/institution.md");
  return existsSync(f) ? readFileSync(f, "utf8").trim() : "";
};

const IMAGE_MAX = 5 * 1024 * 1024;
const IMAGE_BATCH_MAX = 12 * 1024 * 1024;

/**
 * Image bytes from a local path or base64 (data: URL prefix allowed). Format and size are checked again by the bank;
 * here only what the bank can't know: the file exists, and we don't read something huge into memory.
 */
async function imageBytes(img: { path?: string; base64?: string } | undefined, label: string, localFiles: boolean) {
  if (!img) return null;
  const at = label ? `${label}: ` : "";
  if (img.path && !localFiles) throw invalid(`${at}image.path works only with the local server; send the image as base64.`);
  if (img.path) {
    const p = path.resolve(img.path.replace(/^~(?=$|\/)/, os.homedir()));
    const file = await open(p, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW).catch(() => null);
    if (!file) throw invalid(`${at}image file cannot be opened.`);
    try {
      const info = await file.stat();
      if (!info.isFile()) throw invalid(`${at}image must be a regular file.`);
      if (info.size > IMAGE_MAX) throw invalid(`${at}image is larger than 5 MB.`);
      const buffer = Buffer.allocUnsafe(info.size + 1);
      let length = 0;
      while (length < buffer.length) {
        const { bytesRead } = await file.read(buffer, length, buffer.length - length, length);
        if (!bytesRead) break;
        length += bytesRead;
      }
      if (length !== info.size) throw invalid(`${at}image changed while being read. Try again.`);
      return buffer.subarray(0, length);
    } finally {
      await file.close();
    }
  }
  if (img.base64) {
    if (img.base64.length > 4 * Math.ceil(IMAGE_MAX / 3) + 128) throw invalid(`${at}image is larger than 5 MB.`);
    const b = Buffer.from(img.base64.replace(/^data:[^;]+;base64,/, ""), "base64");
    if (!b.length) throw invalid(`${at}image base64 is empty or invalid.`);
    if (b.length > IMAGE_MAX) throw invalid(`${at}image is larger than 5 MB.`);
    return b;
  }
  throw invalid(`${at}image needs path or base64.`);
}

function toolError(error: unknown) {
  const message = error instanceof AppError ? error.message : "The operation couldn't finish. Try again.";
  if (!(error instanceof AppError)) console.error("MCP tool failed", error instanceof Error ? error.name : typeof error);
  return { content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true };
}

/** Tool result as JSON text; module errors (AppError) go back to the agent as readable messages so it can fix and retry. */
async function run(fn: () => Promise<unknown>) {
  try {
    const data = await fn();
    return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
  } catch (e) {
    return toolError(e);
  }
}


export type BankServerOptions = {
  /** Institution id, resolved on every call (re-seeding the database gives the account a new id) */
  ownerId: () => Promise<string>;
  /** App base URL for review links */
  appUrl: string;
  /** true: image.path reads the local disk (stdio only). Remote callers must send base64 */
  localFiles: boolean;
  /** Connection scope (remote: chosen on the consent screen). Omitted: full access (local server) */
  scope?: { access: "read" | "write"; subjectIds: string[] | null; levelIds: string[] | null };
  /** Who made the change, stored on questions the connection adds or fills: "approver · client" */
  by?: string;
};

export async function createBankServer(opts: BankServerOptions) {
  const { institutionName, institutionProfile } = await import("@/modules/identity/server");
  const { INSTITUTION_TYPE_LABELS } = await import("@/modules/identity");
  const qb = await import("@/modules/question-bank");
  const { agentUpdate, bankSummary, createWrittenItems, listItems, similarForDrafts, WORK_STATUSES, workQueue } = await import("@/modules/question-bank/server");
  const { curriculumOutcomes } = await import("@/modules/curriculum/server");
  const { mergeGrades, mergeSubjectNames, normGrade, subjectKey } = await import("@/modules/curriculum");
  const { levelKey } = await import("@/modules/catalog");
  const { catalogNames, listLevels, listSubjects } = await import("@/modules/catalog/server");
  const { COGNITIVE_LEVELS, COGNITIVE_HINTS } = await import("@/shared/cognitive");

  const ownerId = opts.ownerId;
  const scope = opts.scope ?? { access: "write" as const, subjectIds: null, levelIds: null };
  const canWrite = scope.access === "write";
  const limited = !!(scope.subjectIds || scope.levelIds);
  const bankScope = { subjectIds: scope.subjectIds, levelIds: scope.levelIds };
  const by = opts.by ?? "";

  /** Subject and grade keys the connection may see; null = no limit. Resolved per call (catalog names can change). */
  async function allowed(id: string) {
    const [subjects, levels] = await Promise.all([
      scope.subjectIds ? listSubjects(id) : Promise.resolve(null),
      scope.levelIds ? listLevels(id) : Promise.resolve(null),
    ]);
    const subjectIds = new Set(scope.subjectIds ?? []);
    const levelIds = new Set(scope.levelIds ?? []);
    return {
      subjects: subjects && new Set(subjects.filter((s) => subjectIds.has(s.id)).map((s) => subjectKey(s.name))),
      grades: levels && new Set(levels.filter((l) => levelIds.has(l.id)).map((l) => levelKey(l.name))),
    };
  }
  /** Review link for the connection's unit: the bank page offers to switch when the browser has another unit open. */
  const reviewUrl = (id: string) => `${opts.appUrl.replace(/\/$/, "")}/kurum/soru-havuzu?status=review&unit=${encodeURIComponent(id)}`;

  /** The unit this connection writes to, and the institution it belongs to; the agent tells the user which one it works in. */
  async function unitOf(id: string) {
    const [name, profile] = await Promise.all([institutionName(id), institutionProfile(id)]);
    return { name, institution: profile.group.name, type: INSTITUTION_TYPE_LABELS[profile.type] };
  }

  /**
   * Subjects and grades from the institution's catalog (plus any the bank uses; no built-in defaults): what agents may save under.
   * Limited to the connection's scope, curriculum rows included.
   */
  async function known(id: string) {
    const [summary, allOutcomes, catalog, scoped] = await Promise.all([bankSummary(id), curriculumOutcomes(id), catalogNames(id), allowed(id)]);
    const subjectOk = (s: string) => !scoped.subjects || scoped.subjects.has(subjectKey(s));
    const gradeOk = (g: string) => !scoped.grades || scoped.grades.has(levelKey(g));
    const subjects = mergeSubjectNames(catalog.subjects, summary.subjects).filter(subjectOk);
    const grades = mergeGrades(catalog.grades, summary.grades).filter(gradeOk);
    const outcomes = allOutcomes.filter((o) => subjectOk(o.subject) && gradeOk(o.grade));
    return { summary, outcomes, subjects, grades, subjectOk, gradeOk };
  }

  const server = new McpServer({
    name: MCP_ID,
    title: MCP_NAME,
    version: packageInfo.version,
    icons: [{ src: new URL("/ders-takip-mcp.svg", opts.appUrl).href, mimeType: "image/svg+xml", sizes: ["any"] }],
  }, {
    instructions: canWrite ? INSTRUCTIONS : `${INSTRUCTIONS}\n\nThis connection is read-only: it can read the bank and the curriculum but can't save or change questions. If the user wants that, they reconnect and allow writing on the consent screen.`,
    maxToolInputElements: 4_096,
  });

  server.registerTool(
    "get_bank_context",
    {
      title: "Question bank context",
      annotations: { readOnlyHint: true, openWorldHint: false },
      description:
        "Call this first; without arguments it lists subjects and grades to offer the user. Returns the unit this connection works in (one unit of an institution; questions are saved there), its subjects, grades, question types with exact answer formats, difficulty and cognitive levels, " +
        "and curriculum topics / learning outcomes. Pass subject (and grade) to get that curriculum's units, topics and outcomes. " +
        "Use subject and topic names exactly as returned so questions link to the curriculum. Follow institutionRules in the result. " +
        "Curriculum and bank content are in the institution's language; write questions in the language the user asks for.",
      inputSchema: {
        subject: z.string().optional().describe("Subject name, e.g. Matematik"),
        grade: z.string().optional().describe("Grade, e.g. 9, 10, LGS, TYT"),
      },
    },
    ({ subject, grade }) =>
      run(async () => {
        const id = await ownerId();
        const [{ summary, outcomes, subjects, grades, subjectOk }, unit] = await Promise.all([known(id), unitOf(id)]);
        const sets = new Map<string, { subject: string; grade: string; topics: number }>();
        // Only sets add_questions accepts (subject and grade known to the institution)
        const subjectKeys = new Set(subjects.map(subjectKey));
        const gradeKeys = new Set(grades.map(levelKey));
        for (const o of outcomes) {
          if (!subjectKeys.has(subjectKey(o.subject)) || !gradeKeys.has(levelKey(o.grade))) continue;
          const k = `${o.subject}|${o.grade}`;
          const s = sets.get(k) ?? { subject: o.subject, grade: o.grade, topics: 0 };
          s.topics++;
          sets.set(k, s);
        }
        const same = (a: string, b: string) => a.toLocaleLowerCase("tr-TR") === b.toLocaleLowerCase("tr-TR");
        const curriculum = subject
          ? outcomes
              .filter((o) => same(o.subject, subject) && (!grade || same(o.grade, normGrade(grade))))
              .map(({ grade, unit, topic, code, outcome }) => ({ grade, unit, topic, code, outcome }))
          : undefined;
        return {
          unit,
          connection: {
            canWrite,
            ...(limited ? { limitedTo: "the subjects and grades listed here; questions outside them are invisible to this connection" } : {}),
          },
          institutionRules: institutionRules(),
          subjects,
          grades,
          questionTypes: {
            MC: { label: qb.QUESTION_TYPES.MC.label, rules: `2–${qb.MAX_OPTIONS} options; answer is the letter of the correct option (A–E).` },
            TF: { label: qb.QUESTION_TYPES.TF.label, rules: 'stem is a statement; answer "D" (doğru / true) or "Y" (yanlış / false). No options.' },
            FILL: { label: qb.QUESTION_TYPES.FILL.label, rules: "mark each blank in the stem with ___ (three underscores); answer is an array with one entry per blank, in order. No options." },
            OPEN: { label: qb.QUESTION_TYPES.OPEN.label, rules: "answer is an optional model answer or grading note. No options." },
          },
          difficulty: qb.DIFFICULTY,
          cognitiveLevels: Object.fromEntries(COGNITIVE_LEVELS.map((l) => [l, COGNITIVE_HINTS[l]])),
          textLimits: qb.TEXT_LIMITS,
          maxQuestionsPerCall: qb.LIMITS.batch,
          curriculumSets: [...sets.values()],
          ...(curriculum ? { curriculum } : {}),
          bankTopics: subject && subjectOk(subject) ? Object.entries(summary.topics).find(([s]) => same(s, subject))?.[1] ?? [] : undefined,
          // Counts cover the whole unit; a limited connection doesn't see them
          ...(limited ? {} : { bankSize: summary.total, pendingReview: summary.pending }),
        };
      }),
  );

  server.registerTool(
    "search_questions",
    {
      title: "Search the question bank",
      annotations: { readOnlyHint: true, openWorldHint: false },
      description:
        "Two modes. (1) similarTo: give a draft question (and subject); returns bank questions that are the same question (kind 'same': likely duplicate) " +
        "or a sibling (kind 'sibling': same pattern, different numbers), including pending and archived ones. Use it before saving to catch duplicates even when the wording differs. " +
        "(2) query/subject/topic/type: keyword search in approved questions (newest first), to see what exists and match the institution's style.",
      inputSchema: {
        similarTo: z
          .object({
            stem: z.string().min(1),
            options: z.array(z.string()).optional(),
            type: z.enum(["MC", "TF", "FILL", "OPEN"]).optional(),
            answer: z.string().optional().describe("With type: questions with a different correct answer count as siblings, not duplicates"),
          })
          .optional()
          .describe("Draft question to compare against the bank (needs subject). Text-only: figures are not compared"),
        query: z.string().optional().describe("Words to search in subject, topic, question text and source note"),
        subject: z.string().optional(),
        topic: z.string().optional(),
        type: z.enum(["MC", "TF", "FILL", "OPEN"]).optional(),
        limit: z.number().int().min(1).max(50).default(20),
      },
    },
    ({ similarTo, query, subject, topic, type, limit }) =>
      run(async () => {
        if (similarTo) {
          if (!subject) throw invalid("similarTo needs subject.");
          const id = await ownerId();
          if (limited && !(await known(id)).subjectOk(subject)) throw invalid(`subject "${subject}" is outside this connection's scope.`);
          const [r] = await similarForDrafts(id, [{ subject, content: { stem: similarTo.stem, options: similarTo.options }, type: similarTo.type, answer: similarTo.answer }], { top: Math.min(limit, 10), scope: bankScope });
          return {
            similar: r.bank.map((q) => ({
              id: q.id,
              kind: q.kind,
              label: qb.SIMILAR_KINDS[q.kind].label,
              status: q.archived ? "archived" : q.pending ? "pending review" : "approved",
              type: q.type,
              topic: q.topic,
              grade: q.grade,
              stem: q.stem,
              options: q.options,
              answer: q.answer,
            })),
            note: r.bank.length
              ? "'same' is a likely duplicate: tell the user and don't save it unless they want to. 'sibling' is fine if the user wants variants; mention it."
              : "No similar question found (text comparison only; figures are not compared).",
          };
        }
        const { total, items } = await listItems(await ownerId(), { q: query, subject, topic, type, scope: bankScope });
        return {
          total,
          questions: items.slice(0, limit).map((q) => ({
            id: q.id,
            type: q.type,
            subject: q.subject,
            topic: q.topic,
            grade: q.grade,
            difficulty: q.difficulty,
            level: q.level,
            stem: q.content?.stem ?? "(image-only question)",
            options: q.content?.options,
            answer: q.answer,
            explanation: q.explanation || undefined,
          })),
        };
      }),
  );

  const question = z.object({
    type: z.enum(["MC", "TF", "FILL", "OPEN"]),
    stem: z.string().describe("Question text, in the language the user wants. FILL: mark blanks with ___. May be empty only if the image holds the question"),
    options: z.array(z.string()).optional().describe("MC only: option texts without letters"),
    answer: z.union([z.string(), z.array(z.string())]).optional().describe("MC: letter; TF: D or Y; FILL: one answer per blank; OPEN: model answer"),
    subject: z.string().min(1).describe("One of the subjects from get_bank_context. Ask the user if unknown"),
    topic: z.string().optional().describe("Use a curriculum topic name from get_bank_context"),
    grade: z.string().min(1).describe("One of the grades from get_bank_context. Ask the user if unknown"),
    confirmedNew: z.boolean().optional().describe("true only if the user confirmed saving under a subject or grade the bank doesn't know yet"),
    difficulty: z.number().int().min(1).max(3).optional().describe("1 easy, 2 medium, 3 hard"),
    level: z.enum(COGNITIVE_LEVELS).optional().describe("Cognitive level"),
    basis: z.enum(["transcribed", "adapted", "original"]).describe("transcribed: from the user's material as-is; adapted: based on a source, changed; original: written by you"),
    explanation: z.string().optional().describe("Worked solution, printed on the booklet's solutions page. Required unless basis is transcribed"),
    sourceNote: z.string().optional().describe("Source and location: file, page, mm:ss"),
    image: z
      .object({ path: z.string().optional().describe("Local file path (local server only)"), base64: z.string().optional().describe("Base64 data (data: URL allowed)") })
      .optional()
      .describe("Figure the question needs: PNG, JPG or WEBP, max 5 MB. Copied into the bank"),
    answerSource: z
      .enum(["key", "solved"])
      .optional()
      .describe("transcribed only: 'key' if the answer comes from the source's answer key, 'solved' if the source has no key and you solved it"),
    agentNote: z.string().optional().describe("Only real doubts (unclear text, suspected errors, assumptions); not routine facts like a missing answer key"),
  });

  /**
   * Forgiving about what agents commonly get "almost right": "A) …" prefixes on options (the booklet adds letters itself)
   * and grades written as "9. sınıf". Everything else is validated by the bank, and errors go back to the agent.
   */
  const tidy = (q: z.infer<typeof question>) => {
    const opts = q.options;
    const lettered = !!opts && opts.length > 0 && opts.every((o, i) => new RegExp(`^\\s*${qb.OPTION_LETTERS[i]}\\s*[).:-]\\s*`, "i").test(o));
    return {
      ...q,
      options: opts && lettered ? opts.map((o) => o.replace(/^\s*[A-Ea-e]\s*[).:-]\s*/, "")) : q.options,
      grade: q.grade ? normGrade(q.grade) : q.grade,
    };
  };

  // Read-only connections don't get writing tools
  if (canWrite) server.registerTool(
    "add_questions",
    {
      title: "Add questions to the bank",
      annotations: { destructiveHint: false, openWorldHint: false },
      description:
        "Saves questions to the bank (transcribed, adapted or original; with an optional image). They wait for a teacher's approval before appearing in the bank or in exams. " +
        "Follow the server instructions: record basis and sourceNote, self-check adapted and original questions (explanation required for them), put doubts in agentNote. " +
        "All-or-nothing per call: if one question is invalid nothing in the batch is saved and the error names it (e.g. '3. soru: ...'); fix it and resend the batch.",
      inputSchema: { questions: z.array(question).min(1).max(qb.LIMITS.batch) },
    },
    ({ questions }) =>
      run(async () => {
        const many = questions.length > 1;
        const id = await ownerId();
        // Subject and grade must be ones the institution uses, so questions don't scatter under "Mathematics" or "Grade 9"
        const k = await known(id);
        const subjectKeys = new Set(k.subjects.map(subjectKey));
        const gradeKeys = new Set(k.grades.map(levelKey));
        questions.forEach((q, i) => {
          const at = many ? `${i + 1}. soru: ` : "";
          if (q.confirmedNew && limited) throw invalid(`${at}this connection is limited to some subjects and grades, so it can't create new ones. Use one of the subjects and grades from get_bank_context.`);
          if (q.confirmedNew) return;
          if (!subjectKeys.has(subjectKey(q.subject)))
            throw invalid(`${at}unknown subject "${q.subject}". Use one of: ${k.subjects.join(", ")}. If the user wants a new subject, confirm with them and set confirmedNew: true.`);
          if (!gradeKeys.has(levelKey(q.grade)))
            throw invalid(`${at}unknown grade "${q.grade}". Use one of: ${k.grades.join(", ")}. If the user wants a new grade, confirm with them and set confirmedNew: true.`);
        });
        const images = [];
        let totalBytes = 0;
        for (const [i, q] of questions.entries()) {
          const image = await imageBytes(q.image, many ? `${i + 1}. soru` : "", opts.localFiles);
          totalBytes += image?.length ?? 0;
          if (totalBytes > IMAGE_BATCH_MAX) throw invalid("Images total more than 12 MB. Split the questions into smaller batches.");
          images.push(image);
        }
        const r = await createWrittenItems(
          id,
          questions.map((q) => ({ ...tidy({ ...q, image: undefined, confirmedNew: undefined, answerSource: undefined }), answerBy: q.answerSource === "key" ? "key" : q.answerSource === "solved" ? "agent" : undefined })),
          images,
          { origin: "AI", aiBy: by, scope: bankScope },
        );
        const byBasis = questions.reduce<Record<string, number>>((a, q) => ({ ...a, [q.basis]: (a[q.basis] ?? 0) + 1 }), {});
        return {
          ...r,
          byBasis,
          withImage: images.filter(Boolean).length,
          unit: (await unitOf(id)).name,
          reviewUrl: reviewUrl(id),
          next:
            "Report to the user: how many were saved (by basis) and in which unit, every doubt you put in agentNote, and reviewUrl. The questions are not approved yet. " +
            (r.similar.length
              ? "'similar' lists saved questions that match a bank question or another question in this batch: tell the user about each 'same' (likely duplicate; the teacher sees it flagged while reviewing) and mention 'sibling' ones."
              : "No duplicates were found."),
        };
      }),
  );

  const STATUS = Object.keys(WORK_STATUSES) as [keyof typeof WORK_STATUSES, ...(keyof typeof WORK_STATUSES)[]];

  server.registerTool(
    "list_questions",
    {
      title: "List bank questions that need work",
      annotations: { readOnlyHint: true, openWorldHint: false },
      description:
        "Work list for maintaining questions already in the bank (approved and pending review; archived excluded), newest first. " +
        "status picks what is missing: " +
        Object.entries(WORK_STATUSES).map(([k, v]) => `${k} (${v})`).join(", ") +
        ". Cut questions (cut: true) come with their image when they have no text, or when images is true. " +
        "If a cut question's image can't be loaded it comes with imageMissing: true; don't write its text, leave a note. " +
        "Questions you left a note on with update_questions are skipped unless includeNoted (status agent_note lists noted questions). Returns total (all matching) and up to limit questions; " +
        "fill the gaps with update_questions, then call again (use offset to step past questions you skipped).",
      inputSchema: {
        status: z.enum(STATUS).optional(),
        subject: z.string().optional().describe("Subject name from get_bank_context"),
        grade: z.string().optional().describe("Grade from get_bank_context"),
        topic: z.string().optional(),
        includeNoted: z.boolean().optional(),
        images: z.boolean().optional().describe("Also send the image of cut questions that already have text"),
        offset: z.number().int().min(0).default(0),
        limit: z.number().int().min(1).max(20).default(10),
      },
    },
    async (f) => {
      try {
        const id = await ownerId();
        // Subject and grade are matched to the institution's names loosely, like add_questions ("seviye 2" → "Seviye-2")
        let subject = f.subject?.trim() || undefined;
        let grade = f.grade?.trim() ? normGrade(f.grade) : undefined;
        if (subject || grade) {
          const k = await known(id);
          if (subject) {
            const wanted = subjectKey(subject);
            const match = k.subjects.find((s) => subjectKey(s) === wanted);
            if (!match) throw invalid(`unknown subject "${subject}". Use one of: ${k.subjects.join(", ")}.`);
            subject = match;
          }
          if (grade) {
            const wanted = levelKey(grade);
            const match = k.grades.find((g) => levelKey(g) === wanted);
            if (!match) throw invalid(`unknown grade "${f.grade}". Use one of: ${k.grades.join(", ")}.`);
            grade = match;
          }
        }
        const { total, items } = await workQueue(id, { ...f, subject, grade, scope: bankScope });
        const meta = {
          total,
          returned: items.length,
          offset: f.offset,
          next: !items.length
            ? "Nothing matches."
            : f.status === "agent_note"
              ? "These questions have notes. Read them; fill what you can with update_questions. Noted questions stay in this list."
              : "Fill only what is missing with update_questions (a batch at a time). Leave a note on any question you can't do with confidence (and on any with imageMissing); it then drops out of this list.",
          questions: items.map(({ image, ...q }) => ({ ...q, image: image ? "attached below" : undefined })),
        };
        return {
          content: [
            { type: "text" as const, text: JSON.stringify(meta, null, 2) },
            ...items.flatMap((q) => (q.image ? [{ type: "text" as const, text: `image of ${q.id}` }, { type: "image" as const, data: q.image.data, mimeType: q.image.mimeType }] : [])),
          ],
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  // Read-only connections don't get writing tools
  if (canWrite) server.registerTool(
    "update_questions",
    {
      title: "Fill missing fields of bank questions",
      annotations: { destructiveHint: true, openWorldHint: false },
      description:
        "Fills EMPTY fields of existing questions (from list_questions): answer, explanation, topic, learning outcome (by code or curriculum topic), cognitive level, and for cut questions the text read from the image. " +
        "A field that already has a value is never changed (returned in kept); if you think it is wrong, say so in note instead. " +
        "Text you wrote earlier for a cut question can be corrected; text a teacher wrote can't. " +
        "Filling answer, explanation, topic, outcome or level sends the question back to a teacher's review (an answer you give is marked as solved by the agent). " +
        "Text of cut questions and notes alone don't. All-or-nothing per call: an invalid entry stops the batch and the error names it (e.g. '3. soru: ...').",
      inputSchema: {
        questions: z
          .array(
            z.object({
              id: z.string(),
              answer: z
                .union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)])
                .optional()
                .describe("MC: letter; TF: D or Y; FILL: one answer per blank; OPEN: model answer. Leave it out if you don't know"),
              explanation: z.string().optional().describe("Worked solution"),
              topic: z.string().optional().describe("Curriculum topic name from get_bank_context (subject and grade of the question)"),
              level: z.enum(COGNITIVE_LEVELS).optional().describe("Cognitive level"),
              outcome: z.string().trim().min(1).optional().describe("Learning outcome from get_bank_context for the question's subject and grade: its code, or its topic name when the curriculum has no codes. Links questions with status no_outcome"),
              text: z
                .object({ stem: z.string().min(1), options: z.array(z.string()).optional() })
                .optional()
                .describe("Cut questions only: exactly what the image says; MC options without letters"),
              note: z.string().optional().describe("Doubts, what you couldn't do and why, or a suggested change to a filled field"),
            }),
          )
          .min(1)
          .max(qb.LIMITS.batch),
      },
    },
    ({ questions }) =>
      run(async () => {
        const id = await ownerId();
        const r = await agentUpdate(id, questions, { scope: bankScope, aiBy: by });
        return {
          ...r,
          reviewUrl: reviewUrl(id),
          next:
            (r.sentToReview ? `${r.sentToReview} question(s) now wait for a teacher's review. ` : "") +
            (r.results.some((x) => x.kept) ? "Fields in kept already had a value and were not changed. " : "") +
            "Report to the user what you filled, what you left with a note, and reviewUrl.",
        };
      }),
  );

  if (canWrite) server.registerPrompt(
    "transcribe_questions",
    {
      title: "Transcribe cut questions",
      description: "Write the text of questions that were cropped as images, so they can be searched and checked for duplicates.",
      argsSchema: {
        subject: z.string().optional().describe("Only this subject"),
        count: z.string().optional().describe("At most this many"),
        notes: z.string().optional(),
      },
    },
    (args) => ({ messages: [{ role: "user", content: { type: "text", text: transcribeQuestionsPrompt(args) } }] }),
  );

  if (canWrite) server.registerPrompt(
    "maintain_questions",
    {
      title: "Fill in missing answers, solutions, topics",
      description: "Go through bank questions that miss something (answer, solution, topic, learning outcome, cognitive level) and fill it in; the teacher reviews what was filled.",
      argsSchema: {
        status: z.enum(STATUS).describe(`What is missing: ${Object.keys(WORK_STATUSES).join(", ")}`),
        subject: z.string().optional().describe("Only this subject"),
        grade: z.string().optional().describe("Only this grade"),
        count: z.string().optional().describe("At most this many"),
        notes: z.string().optional(),
      },
    },
    (args) => ({ messages: [{ role: "user", content: { type: "text", text: maintainQuestionsPrompt(args, STATUS) } }] }),
  );

  if (canWrite) server.registerPrompt(
    "write_questions",
    {
      title: "Write questions",
      description: "Write new questions for the bank (optionally inspired by a source): context, duplicate search, writing, self-check, saving, report.",
      argsSchema: {
        subject: z.string().describe("Subject, e.g. Matematik"),
        grade: z.string().describe("Grade, e.g. 9, 10, LGS"),
        count: z.string().optional().describe("How many questions (default 5)"),
        type: z.string().optional().describe("MC, TF, FILL or OPEN (default MC)"),
        topic: z.string().optional().describe("Curriculum topic"),
        difficulty: z.string().optional().describe("easy, medium or hard"),
        level: z.string().optional().describe("Cognitive level: Bilgi, Kavrama, Uygulama, Analiz"),
        source: z.string().optional().describe("Optional source to draw on: file paths or a description"),
        notes: z.string().optional().describe("Anything else, e.g. the language of the questions"),
      },
    },
    (args) => ({ messages: [{ role: "user", content: { type: "text", text: writeQuestionsPrompt(args) } }] }),
  );

  if (canWrite) server.registerPrompt(
    "import_questions",
    {
      title: "Import questions from material",
      description: "Put the questions in a PDF, photo or other material into the bank as they are, with their answer key and figures.",
      argsSchema: {
        files: z.string().describe("File paths (PDF, images…), separated by commas"),
        subject: z.string().optional().describe("Subject, if not clear from the material"),
        grade: z.string().optional().describe("Grade, if not clear from the material"),
        notes: z.string().optional().describe("Anything else, e.g. which pages"),
      },
    },
    (args) => ({ messages: [{ role: "user", content: { type: "text", text: importQuestionsPrompt(args) } }] }),
  );

  return server;
}
