import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs"]);

const ALLOWED_LOCAL_USER_FILES = new Set([
  "src/infrastructure/http/middleware/session-auth.ts",
  "src/infrastructure/persistence/drizzle/schema.ts",
]);

const RULES = [
  {
    id: "NO_ESLINT_DISABLE",
    message: "Prohibido usar eslint-disable en src/",
    regex: /\beslint-disable\b/,
    appliesTo: () => true,
  },
  {
    id: "NO_TS_SUPPRESSION",
    message: "Prohibido usar @ts-ignore o @ts-expect-error en src/",
    regex: /@ts-(?:ignore|expect-error)\b/,
    appliesTo: () => true,
  },
  {
    id: "NO_AS_ANY",
    message: "Prohibido usar 'as any' en src/",
    regex: /\bas\s+any\b/,
    appliesTo: () => true,
  },
  {
    id: "NO_PARSE_FLOAT_MONEY",
    message:
      "Prohibido usar parseFloat en lógica monetaria (usar aritmética entera en céntimos)",
    regex: /\bparseFloat\s*\(/,
    appliesTo: (relPath) =>
      relPath.startsWith("src/domain/") ||
      relPath === "src/shared/formatters/money.ts",
  },
  {
    id: "USE_CLOCK_PORT",
    message:
      "Prohibido usar Date.now() o new Date() en domain/ o application/ (usar puerto Clock)",
    regex: /\b(?:Date\.now|new\s+Date)\s*\(/,
    appliesTo: (relPath, isTest) =>
      !isTest &&
      (relPath.startsWith("src/domain/") ||
        relPath.startsWith("src/application/")),
  },
  {
    id: "NO_STACK_TRACE_LEAK",
    message:
      "Prohibido exponer err.stack o error.stack en respuestas HTTP (OWASP API8)",
    regex: /\b(?:err|error)\.stack\b/,
    appliesTo: (relPath, isTest) =>
      !isTest && relPath.startsWith("src/infrastructure/http/"),
  },
  {
    id: "NO_XSS_RAW_HTML",
    message:
      "Prohibido usar dangerouslySetInnerHTML o innerHTML en la UI (OWASP XSS)",
    regex: /\b(?:dangerouslySetInnerHTML|innerHTML)\b/,
    appliesTo: (relPath, isTest) => !isTest && relPath.startsWith("src/ui/"),
  },
  {
    id: "NO_SQL_RAW",
    message:
      "Prohibido usar sql.raw() en persistencia (OWASP SQL Injection: usar queries parametrizadas de Drizzle)",
    regex: /\bsql\.raw\s*\(/,
    appliesTo: (relPath, isTest) =>
      !isTest && relPath.startsWith("src/infrastructure/persistence/"),
  },
  {
    id: "NO_HARDCODED_LOCAL_USER",
    message:
      'Prohibido hardcodear "local-user" fuera de session-auth.ts/schema.ts (OWASP API1: leer userId desde c.get("userId"))',
    regex: /["'`]local-user["'`]/,
    appliesTo: (relPath, isTest) =>
      !isTest && !ALLOWED_LOCAL_USER_FILES.has(relPath),
  },
];

function collectFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      files.push(fullPath);
    }
  }

  return files;
}

function isTestFile(relPath) {
  return (
    relPath.includes("/__tests__/") ||
    relPath.endsWith(".test.ts") ||
    relPath.endsWith(".test.tsx") ||
    relPath.endsWith(".spec.ts")
  );
}

const violations = [];

for (const filePath of collectFiles(SRC_DIR)) {
  const relPath = path.relative(ROOT, filePath).split(path.sep).join("/");
  const isTest = isTestFile(relPath);
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of RULES) {
      if (rule.appliesTo(relPath, isTest) && rule.regex.test(line)) {
        violations.push({
          file: relPath,
          line: i + 1,
          rule: rule.id,
          message: rule.message,
          snippet: line.trim(),
        });
      }
    }
  }
}

if (violations.length > 0) {
  console.error(
    `\n[guardrails] Se encontraron ${violations.length} infracciones:\n`,
  );
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line}  [${v.rule}] ${v.message}`);
    console.error(`    > ${v.snippet}\n`);
  }
  process.exit(1);
}

console.log("[guardrails] OK — 0 patrones prohibidos detectados en src/.");