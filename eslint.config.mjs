import { dirname } from "path";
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
  sample: ["identity", "catalog", "enrollment", "schedule", "planning", "curriculum", "homework", "exams", "assessment"],
};
const DB_IN_APP = "error";

const internalOf = (m) => ({
  group: [`@/modules/${m}/internal`, `@/modules/${m}/internal/*`],
  message: `${m} modülünün internal/ klasörü dışarıya kapalı; @/modules/${m} veya @/modules/${m}/server kullanın.`,
});
const moduleImport = (m) => ({
  group: [`@/modules/${m}`, `@/modules/${m}/*`],
  message: `Bu modülün ${m} modülüne bağımlılığı tanımlı değil (eslint.config.mjs > MODULES).`,
});
const dbImport = {
  group: ["@/shared/db"],
  message: "Veritabanına yalnızca modüller erişir; ilgili modülün server.ts fonksiyonunu kullanın.",
};

const boundaryRules = [
  {
    files: ["src/app/**", "src/mcp/**", "src/shared/**", "src/middleware.ts"],
    ignores: ["src/shared/db.ts"],
    rules: {
      "no-restricted-imports": [DB_IN_APP, { patterns: [dbImport, ...Object.keys(MODULES).map(internalOf)] }],
    },
  },
  ...Object.entries(MODULES).map(([m, deps]) => {
    const others = Object.keys(MODULES).filter((x) => x !== m);
    return {
      files: [`src/modules/${m}/**`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              ...others.map(internalOf),
              ...others.filter((x) => !deps.includes(x)).map(moduleImport),
            ],
          },
        ],
      },
    };
  }),
];

/** Takvim günü her zaman shared/date üzerinden: `toISOString().slice(0, 10)` UTC günü verir (İstanbul'da gece 00:00–03:00 arası dün). */
const dateRules = {
  files: ["src/**/*.{ts,tsx}"],
  ignores: ["src/shared/date.ts"],
  rules: {
    "no-restricted-syntax": [
      "error",
      {
        selector: "CallExpression[callee.property.name=/^(slice|substring|substr)$/][callee.object.callee.property.name='toISOString']",
        message: "toISOString() UTC günü verir; takvim günü için shared/date > ymd() kullanın.",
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
  ...boundaryRules,
  dateRules,
  strictnessRules,
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      // Tanıtım videosu ayrı bir Remotion projesidir (kendi bağımlılıkları ve ayarları)
      "video/**",
    ],
  },
];

export default eslintConfig;
