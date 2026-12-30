import { dirname, relative, resolve, sep } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

/*
 * Modüler monolit kuralları (bkz. ARCHITECTURE.md):
 * - Bir modülün internal/ klasörünü yalnızca o modül import edebilir.
 * - Veritabanına (@/shared/db) yalnızca modüllerin içi erişir; app/ ve shared/ erişemez.
 * - Modüller arası bağımlılık tek yönlüdür; izin verilmeyen yöne import yasaktır.
 */
const MODULES = {
  identity: [],
  catalog: ["identity"],
  enrollment: ["identity", "catalog"],
  "question-bank": ["identity", "catalog", "curriculum"],
  curriculum: ["identity", "catalog"],
  exams: ["identity", "catalog", "enrollment", "question-bank", "schedule", "curriculum"],
  homework: ["identity", "catalog", "enrollment", "schedule"],
  schedule: ["identity", "catalog", "enrollment"],
  planning: ["identity", "catalog", "enrollment", "exams", "homework", "schedule", "curriculum"],
  assessment: ["identity", "enrollment", "schedule", "planning"],
  "school-administration": ["catalog", "enrollment", "schedule", "homework", "planning", "assessment", "curriculum", "question-bank"],
  reporting: ["identity", "catalog", "enrollment", "exams", "homework", "schedule", "planning", "curriculum", "assessment"],
  transfer: ["identity", "catalog", "curriculum", "question-bank", "enrollment", "schedule", "planning", "assessment"],
  support: ["identity"],
};
const TABLES = {
  identity: ["user", "institutionGroup", "institution", "institutionMembership", "platformAdmin", "apiKey", "mcpOAuthClient", "mcpOAuthGrant", "invite", "accessLink"],
  catalog: ["subject", "level"],
  enrollment: ["academicYear", "academicTerm", "academicYearExclusion", "classroom", "studentPlacement", "classMember", "student", "studentPeriodCourse", "officialExamResult", "levelDecision", "schoolGrade", "schoolAbsence"],
  exams: ["exam", "examResult", "examPersonalization", "examParticipant", "examQuestionImage"],
  schedule: ["teacher", "course", "scheduleSlot", "lessonSession", "attendance"],
  homework: ["homework", "homeworkStatus"],
  planning: ["calendarEvent", "lessonPlan", "planItem", "extraTopic"],
  "question-bank": ["questionSource", "questionItem", "personalQuestion", "questionPublication"],
  curriculum: ["curriculumTopic"],
  reporting: ["setting", "parentDispatch", "termReportNote", "termReportComment", "absenceNotice"],
  assessment: ["rubric", "assessment", "assessmentScore"],
  support: ["supportTicket", "supportMessage"],
};
const tableOwner = new Map(Object.entries(TABLES).flatMap(([name, tables]) => tables.map((table) => [table, name])));
const writeMethods = new Set(["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]);
const databaseNames = new Set(["db", "prisma", "tx"]);
const inSource = (file) => relative(resolve(__dirname, "src"), file).split(sep).join("/");
const moduleName = (file) => /^modules\/([^/]+)/.exec(file)?.[1];
const property = (node) => node.computed ? node.property.value : node.property.name;

const boundaryRules = {
  files: ["src/**/*.{ts,tsx}"],
  plugins: {
    architecture: {
      rules: {
        "module-import": {
          create(context) {
            const file = inSource(context.filename);
            const from = moduleName(file);
            function check(source) {
              const value = source?.value;
              if (typeof value !== "string") return;
              const path = value.startsWith("@/") ? value.slice(2)
                : value.startsWith(".") ? inSource(resolve(dirname(context.filename), value)) : null;
              if (!path) return;
              const target = moduleName(path);
              if (target && target !== from) {
                if (path.startsWith(`modules/${target}/internal/`) || path === `modules/${target}/internal`) {
                  context.report({ node: source, message: `${target} modülünün internal/ klasörü dışarıya kapalı.` });
                } else if (from && !MODULES[from]?.includes(target)) {
                  context.report({ node: source, message: `${from} modülünün ${target} modülüne bağımlılığı tanımlı değil.` });
                }
              }
              // Birim türlerinin deneyim dosyaları (kurum türleri planı, 2.5): modüller ve shared kullanamaz; bir türün
              // dosyası başka bir türün dosyasını import edemez (ortak taban ortak.ts ve deneyim.ts'tedir)
              if (/^(modules|shared|mcp)\//.test(file) && path.startsWith("app/kurum/_turler")) {
                context.report({ node: source, message: "Birim türlerinin dosyalarını yalnızca sayfa katmanı kullanır; modüle değer parametre olarak geçer." });
              }
              const typeFile = /^app\/kurum\/_turler\/(ortaokul|orgun-lise|acik-lise|dahili|atanmamis)(\.ts)?$/;
              if (typeFile.test(file) && typeFile.test(path)) {
                context.report({ node: source, message: "Bir türün dosyası başka bir türün dosyasını import etmez; ortak taban ortak.ts'te açıkça yazılır." });
              }
              if (/^(app|mcp|shared)\//.test(file) && /^shared\/db(?:\.ts)?$/.test(path)) {
                context.report({ node: source, message: "Veritabanına yalnızca modüller erişir. İlgili modülün server.ts fonksiyonunu kullanın." });
              }
            }
            return {
              ImportDeclaration: (node) => check(node.source),
              ExportNamedDeclaration: (node) => check(node.source),
              ExportAllDeclaration: (node) => check(node.source),
              ImportExpression: (node) => check(node.source),
            };
          },
        },
        "table-owner": {
          create(context) {
            const file = inSource(context.filename);
            if (/\.test\.tsx?$/.test(file)) return {};
            const from = moduleName(file);
            return {
              CallExpression(node) {
                const write = node.callee;
                if (write.type !== "MemberExpression" || !writeMethods.has(property(write))) return;
                const target = write.object;
                if (target.type !== "MemberExpression" || target.object.type !== "Identifier" || !databaseNames.has(target.object.name)) return;
                const table = property(target);
                const owner = tableOwner.get(table);
                if (!owner || owner === from) return;
                // Veli bağlantısı ve notu bu dosyadan yazılır (ARCHITECTURE.md).
                if (file === "modules/reporting/internal/parentReport.ts" && table === "student" && property(write) === "update") return;
                context.report({ node: write, message: `${table} tablosuna ${owner} modülü yazar.` });
              },
            };
          },
        },
      },
    },
  },
  rules: {
    "architecture/module-import": "error",
    "architecture/table-owner": "error",
  },
};

/** Takvim günü her zaman shared/date üzerinden: `toISOString().slice(0, 10)` UTC günü verir (İstanbul'da gece 00:00–03:00 arası dün). */
const dateSyntax = {
  selector: "CallExpression[callee.property.name=/^(slice|substring|substr)$/][callee.object.callee.property.name='toISOString']",
  message: "toISOString() UTC günü verir; takvim günü için shared/date > ymd() kullanın.",
};
const dateRules = {
  files: ["src/**/*.{ts,tsx}"],
  ignores: ["src/shared/date.ts"],
  rules: { "no-restricted-syntax": ["error", dateSyntax] },
};

/**
 * Birim türleri birbirini etkilemesin (kurum türleri planı, 2.5): modüller tür adına bakmaz, yalnızca yetenek okur
 * (`identity > hasCapability`). Tür kodu yalnızca identity'de ve sayfa katmanındaki tür dosyalarında geçer.
 * Aynı dosyalarda tarih kuralı da geçerli kalsın diye ikisi birlikte yazılır (no-restricted-syntax tek ayardır).
 */
const typeRules = {
  files: ["src/modules/**/*.{ts,tsx}"],
  ignores: ["src/modules/identity/**"],
  rules: {
    "no-restricted-syntax": [
      "error",
      dateSyntax,
      {
        selector: "Literal[value=/^(MIDDLE_SCHOOL|HIGH_SCHOOL|OPEN_HIGH_SCHOOL|INTERNAL_COURSES)$/]",
        message: "Modüller birim türüne bakmaz; yetenek okuyun (identity > hasCapability) ya da değeri parametre olarak alın.",
      },
    ],
  },
};

/** Non-null assertion (`x!`) yok: tipi daraltan kontrol, erken dönüş ya da anlamlı hata kullanın. */
const strictnessRules = {
  files: ["src/**/*.{ts,tsx}"],
  rules: {
    "@typescript-eslint/no-non-null-assertion": "error",
  },
};

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  boundaryRules,
  dateRules,
  typeRules,
  strictnessRules,
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".next-*/**",
      ".agents/**",
      ".codex/**",
      ".claude/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      // Tanıtım videosu ayrı bir Remotion projesidir (kendi bağımlılıkları ve ayarları)
      "video/**",
    ],
  },
];

export default eslintConfig;
