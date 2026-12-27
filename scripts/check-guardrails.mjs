import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs"]);

const ALLOWED_LOCAL_USER_FILES = new Set([
  "src/infrastructure/http/middleware/session-auth.ts",
  "src/infrastructure/persistence/drizzle/schema.ts",
]);

const IGNORED_SCAN_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "data",
  "test-results",
  "playwright-report",
]);

const ALLOWED_SENSITIVE_FILES = new Set([
  "docs/sample-data/synthetic-5y.backup.json",
]);

const SENSITIVE_FILE_REGEX =
  /(?:\.(?:db|db-wal|db-shm|sqlite|sqlite3|backup\.json)$)|(?:^finanzas-backup-.*\.json$)/i;

const NETWORK_POSTINSTALL_REGEX =
  /\b(?:playwright|curl|wget)\b|https?:\/\//i;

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
      "Prohibido exponer .stack en respuestas HTTP o capa de transporte (OWASP API8)",
    regex: /\.\bstack\b/,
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

function checkUnexpectedSensitiveFiles(dir, outViolations) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_SCAN_DIRS.has(entry.name)) {
        checkUnexpectedSensitiveFiles(
          path.join(dir, entry.name),
          outViolations,
        );
      }
      continue;
    }
    if (!SENSITIVE_FILE_REGEX.test(entry.name)) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(ROOT, fullPath).split(path.sep).join("/");
    if (!ALLOWED_SENSITIVE_FILES.has(relPath)) {
      outViolations.push({
        file: relPath,
        line: 1,
        rule: "NO_SENSITIVE_DATA_OUTSIDE_DATA",
        message:
          "Archivo SQLite o copia de seguridad detectado fuera de data/ (riesgo de fuga a Git)",
        snippet: relPath,
      });
    }
  }
}

function checkPackagePostinstall(outViolations) {
  const pkgPath = path.join(ROOT, "package.json");
  if (!fs.existsSync(pkgPath)) return;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const postinstall = pkg?.scripts?.postinstall;
  if (
    typeof postinstall === "string" &&
    NETWORK_POSTINSTALL_REGEX.test(postinstall)
  ) {
    outViolations.push({
      file: "package.json",
      line: 1,
      rule: "NO_NETWORK_POSTINSTALL",
      message:
        "Prohibido ejecutar descargas de red o binarios de navegador en scripts.postinstall (supply-chain)",
      snippet: `"postinstall": "${postinstall}"`,
    });
  }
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

checkUnexpectedSensitiveFiles(ROOT, violations);
checkPackagePostinstall(violations);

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