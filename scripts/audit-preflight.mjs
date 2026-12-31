import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  printHelpSyncAllInventory,
  printHelpSyncDiffSection,
} from "./audit-preflight-help-sync.mjs";

const ROOT = process.cwd();
const PROD_YELLOW = 350;
const PROD_HARD = 500;
const TEST_YELLOW = 500;
const TEST_HARD = 650;
const TRIVIAL_DIFF_MAX = 30;

const PUBLIC_ROUTE_FILES = new Set([
  "src/infrastructure/http/routes/health.routes.ts",
  "src/infrastructure/http/routes/auth.routes.ts",
  "src/infrastructure/http/routes/shutdown.routes.ts",
]);

const PROTECTED_PATTERNS = [
  /^AGENTS\.md$/i,
  /^eslint\.config\.js$/,
  /^tsconfig\.json$/,
  /^scripts\/check-guardrails\.mjs$/,
  /^docs\/specs\/(?:0[0-9]|1[0-7])-.*\.md$/,
];

const IGNORED_LLM_PATTERNS = [
  /^docs\/sample-data\/.*\.backup\.json$/i,
  /^drizzle\/meta\/.*_snapshot\.json$/i,
  /^data\//,
  /^dist\//,
  /^coverage\//,
];

const CLI_CONSOLE_ALLOWED = new Set([
  "src/infrastructure/http/entry.ts",
  "src/infrastructure/persistence/drizzle/migrate.ts",
]);

const HIGH_RISK_MODIFIED_PATTERNS = [
  /^src\/infrastructure\/persistence\/drizzle\/schema.*\.ts$/,
  /^src\/infrastructure\/persistence\/drizzle\/unit-of-work\.ts$/,
  /^src\/infrastructure\/persistence\/drizzle\/repositories\//,
  /^src\/infrastructure\/http\/(?:server|error-handler)\.ts$/,
  /^src\/infrastructure\/http\/(?:routes|middleware)\//,
  /^src\/application\/use-cases\/backup\//,
];

const SAFE_GIT_REF_REGEX = /^[A-Za-z0-9._/~^:@-]+$/;

function assertSafeGitRef(value, label) {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.startsWith("-") ||
    !SAFE_GIT_REF_REGEX.test(value)
  ) {
    console.error(`Referencia Git inválida para ${label}: ${String(value)}`);
    process.exit(1);
  }
  return value;
}

function normalizeNumstatPath(rawPath) {
  if (!rawPath || !rawPath.includes("=>")) {
    return rawPath;
  }
  const openBrace = rawPath.indexOf("{");
  const closeBrace = rawPath.lastIndexOf("}");
  if (openBrace !== -1 && closeBrace > openBrace) {
    const prefix = rawPath.slice(0, openBrace);
    const inner = rawPath.slice(openBrace + 1, closeBrace);
    const suffix = rawPath.slice(closeBrace + 1);
    const arrowIndex = inner.lastIndexOf("=>");
    if (arrowIndex !== -1) {
      const targetPart = inner.slice(arrowIndex + 2).trim();
      return `${prefix}${targetPart}${suffix}`.replaceAll("//", "/");
    }
  }
  const arrowIndex = rawPath.lastIndexOf("=>");
  return rawPath.slice(arrowIndex + 2).trim();
}

function runGit(args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  }).trimEnd();
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function isCodeFile(rel) {
  return rel.startsWith("src/") && /\.(?:ts|tsx)$/.test(rel);
}

function isTestFile(rel) {
  return (
    rel.includes("/__tests__/") ||
    /\.(?:test|spec)\.(?:ts|tsx)$/.test(rel)
  );
}

function isShadcnPrimitive(rel) {
  return rel.startsWith("src/ui/components/ui/");
}

function isIgnoredForLlm(rel) {
  return IGNORED_LLM_PATTERNS.some((rx) => rx.test(rel));
}

function isHighRiskModified(rel) {
  return HIGH_RISK_MODIFIED_PATTERNS.some((rx) => rx.test(rel));
}

function countEffectiveLines(content) {
  const lines = content.split(/\r?\n/);
  let count = 0;
  let inBlockComment = false;

  for (const raw of lines) {
    let line = raw.trim();
    if (!line) continue;

    while (line.length > 0) {
      if (inBlockComment) {
        const endIdx = line.indexOf("*/");
        if (endIdx === -1) {
          line = "";
        } else {
          inBlockComment = false;
          line = line.slice(endIdx + 2).trim();
        }
      } else if (line.startsWith("//")) {
        line = "";
      } else if (line.startsWith("/*")) {
        inBlockComment = true;
        line = line.slice(2).trim();
      } else {
        count += 1;
        const blockStart = line.indexOf("/*");
        if (blockStart !== -1 && line.indexOf("*/", blockStart + 2) === -1) {
          inBlockComment = true;
        }
        break;
      }
    }
  }
  return count;
}

function classifyZone(rel, effLines) {
  if (isShadcnPrimitive(rel)) return "green";
  const isTest = isTestFile(rel);
  const yellow = isTest ? TEST_YELLOW : PROD_YELLOW;
  const hard = isTest ? TEST_HARD : PROD_HARD;
  if (effLines > hard) return "red";
  if (effLines > yellow) return "yellow";
  return "green";
}

function scanRedFlags(rel, content) {
  const flags = [];
  const isTest = isTestFile(rel);

  if (!isTest) {
    if (/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(content)) {
      flags.push("EMPTY_CATCH");
    }
    if (
      !CLI_CONSOLE_ALLOWED.has(rel) &&
      /\bconsole\.log\s*\(/.test(content)
    ) {
      flags.push("CONSOLE_LOG");
    }
    if (
      rel.startsWith("src/infrastructure/http/routes/") &&
      rel.endsWith(".routes.ts") &&
      !PUBLIC_ROUTE_FILES.has(rel)
    ) {
      if (!/c\.get\s*\(\s*["']userId["']\s*\)/.test(content)) {
        flags.push("ROUTE_NO_USER_ID");
      }
      if (
        /\.req\.json\s*\(/.test(content) &&
        !/\.(?:safeParse|parse)\s*\(/.test(content)
      ) {
        flags.push("ROUTE_JSON_WITHOUT_ZOD");
      }
      if (/\bcatch\s*\(/.test(content)) {
        flags.push("ROUTE_LOCAL_CATCH");
      }
    }
    if (
      rel.startsWith("src/infrastructure/persistence/drizzle/repositories/") &&
      !rel.endsWith("index.ts") &&
      /\.(?:select|update|delete)\s*\(/.test(content) &&
      !/\buserId\b/.test(content)
    ) {
      flags.push("REPO_QUERY_NO_USER_ID");
    }
  } else {
    if (/\b(?:it|test|describe)\.(?:only|skip)\s*\(/.test(content)) {
      flags.push("TEST_ONLY_OR_SKIP");
    }
    if (
      (rel.startsWith("src/infrastructure/persistence/") ||
        rel.startsWith("src/application/")) &&
      /\bvi\.mock\s*\(/.test(content)
    ) {
      flags.push("INTEGRATION_VI_MOCK");
    }
  }

  return flags;
}

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTsFiles(full, out);
    } else if (/\.(?:ts|tsx)$/.test(entry.name)) {
      out.push(toPosix(path.relative(ROOT, full)));
    }
  }
  return out;
}

function analyzeFile(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return null;
  const content = fs.readFileSync(full, "utf8");
  const effLines = countEffectiveLines(content);
  return {
    rel,
    isTest: isTestFile(rel),
    effLines,
    zone: classifyZone(rel, effLines),
    flags: scanRedFlags(rel, content),
  };
}

function getDiffEntries(modeArg) {
  const isRange = modeArg.type === "range";
  const safeTarget = assertSafeGitRef(
    modeArg.value,
    isRange ? "--range" : "--diff",
  );
  const diffTarget = [safeTarget];

  const statusOut = runGit(["diff", "--name-status", ...diffTarget, "--"]);
  const numstatOut = runGit(["diff", "--numstat", ...diffTarget, "--"]);

  const entries = new Map();
  for (const line of statusOut.split(/\r?\n/).filter(Boolean)) {
    const parts = line.split("\t");
    const status = parts[0][0];
    const rel = status === "R" || status === "C" ? parts[2] : parts[1];
    entries.set(rel, { rel, status, added: 0, deleted: 0 });
  }

  for (const line of numstatOut.split(/\r?\n/).filter(Boolean)) {
    const [a, d, rel] = line.split("\t");
    const key = normalizeNumstatPath(rel);
    if (key && entries.has(key)) {
      const item = entries.get(key);
      item.added = a === "-" ? 0 : Number(a);
      item.deleted = d === "-" ? 0 : Number(d);
    }
  }

  if (!isRange) {
    const untracked = runGit([
      "ls-files",
      "--others",
      "--exclude-standard",
    ]);
    for (const rel of untracked.split(/\r?\n/).filter(Boolean)) {
      if (!entries.has(rel)) {
        const full = path.join(ROOT, rel);
        const lines = fs.existsSync(full)
          ? fs.readFileSync(full, "utf8").split(/\r?\n/).length
          : 0;
        entries.set(rel, { rel, status: "A", added: lines, deleted: 0 });
      }
    }
  }

  return [...entries.values()];
}

function groupByArea(items) {
  const counts = new Map();
  for (const item of items) {
    const segs = item.rel.split("/");
    const key =
      segs[1] === "ui" && segs[2] === "features"
        ? `src/ui/features/${segs[3] ?? ""}`
        : segs.slice(0, 3).join("/");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function printDiffReport(modeArg) {
  const branch = runGit(["branch", "--show-current"]);
  const entries = getDiffEntries(modeArg);
  const protectedHits = entries
    .map((e) => e.rel)
    .filter((rel) => PROTECTED_PATTERNS.some((rx) => rx.test(rel)));
  const ignoredHits = entries.map((e) => e.rel).filter(isIgnoredForLlm);

  const srcEntries = entries.filter(
    (e) => e.status !== "D" && isCodeFile(e.rel),
  );
  const analyzed = srcEntries
    .map((e) => {
      const stats = analyzeFile(e.rel);
      return stats ? { ...e, ...stats, changed: e.added + e.deleted } : null;
    })
    .filter(Boolean);

  const prod = analyzed.filter((f) => !f.isTest);
  const tests = analyzed.filter((f) => f.isTest);
  const yellowOrRed = analyzed
    .filter((f) => f.zone !== "green")
    .sort((a, b) => b.effLines - a.effLines);
  const newFiles = analyzed.filter((f) => f.status === "A");
  const newYellow = newFiles.filter((f) => f.zone !== "green");
  const newYellowPct =
    newFiles.length > 0
      ? Math.round((newYellow.length / newFiles.length) * 100)
      : 0;

  const tier1 = [];
  const tier2 = [];
  const tier3 = [];
  for (const f of analyzed) {
    const isRedZone = f.zone === "red";
    const isSubstantialYellow =
      f.zone === "yellow" && f.changed > TRIVIAL_DIFF_MAX;
    if (
      f.status === "A" ||
      isRedZone ||
      isSubstantialYellow ||
      (!f.isTest && isHighRiskModified(f.rel))
    ) {
      tier1.push(f);
    } else if (f.changed > TRIVIAL_DIFF_MAX || f.zone === "yellow") {
      tier2.push(f);
    } else {
      tier3.push(f);
    }
  }

  const flagged = analyzed.filter((f) => f.flags.length > 0);
  const docTriggers = entries
    .map((e) => e.rel)
    .filter(
      (r) =>
        !isTestFile(r) &&
        (/^src\/infrastructure\/persistence\/drizzle\/schema.*\.ts$/.test(r) ||
          r.startsWith("src/shared/contracts/") ||
          r.startsWith("src/infrastructure/http/routes/") ||
          /^src\/ui\/components\/(?:domain\/)?[^/]+\.tsx$/.test(r) ||
          /^drizzle\/.*\.sql$/.test(r) ||
          /^scripts\/(?:generate|validate)-/.test(r)),
    );

  console.log(`# Audit Preflight (--${modeArg.type} ${modeArg.value})`);
  console.log(
    `Branch: ${branch} | Total touched: ${entries.length} | src/ prod: ${prod.length} | src/ test: ${tests.length}`,
  );
  if (protectedHits.length > 0) {
    console.log(`\n## [CRITICAL] Protected files touched:`);
    protectedHits.forEach((p) => console.log(`- ${p}`));
  }
  if (ignoredHits.length > 0) {
    console.log(`\n## Excluded from LLM reading (generated/huge):`);
    ignoredHits.forEach((p) => console.log(`- ${p}`));
  }

  const prodGreen = prod.filter((f) => f.zone === "green").length;
  const testGreen = tests.filter((f) => f.zone === "green").length;
  console.log(`\n## Semáforo Clean Code (líneas efectivas)`);
  console.log(
    `- Prod: ${prodGreen} Verde / ${prod.length - prodGreen} Amarilla-Roja | Test: ${testGreen} Verde / ${tests.length - testGreen} Amarilla-Roja`,
  );
  console.log(
    `- Nuevos en Zona Amarilla/Roja: ${newYellow.length}/${newFiles.length} (${newYellowPct}%${newYellowPct > 20 ? " -> EXCEDE 20% BLOQUEANTE" : ""})`,
  );
  if (yellowOrRed.length > 0) {
    for (const f of yellowOrRed) {
      console.log(
        `  - [${f.zone.toUpperCase()}] ${f.rel} (${f.effLines} L, ${f.status === "A" ? "nuevo" : `+${f.added}/-${f.deleted}`})`,
      );
    }
  }

  console.log(`\n## Red Flags Deterministas (${flagged.length})`);
  if (flagged.length === 0) {
    console.log("- Ninguna");
  } else {
    for (const f of flagged) {
      console.log(`- ${f.rel}: ${f.flags.join(", ")}`);
    }
  }

  console.log(`\n## Triage de Lectura (100% cambios cubiertos)`);
  console.log(`### Nivel 1 — Lectura completa (${tier1.length})`);
  for (const f of tier1) {
    const tag = f.status === "A" ? "NEW" : "MOD-RISK";
    console.log(`- [${tag}] ${f.rel} (${f.effLines} L)`);
  }
  console.log(`### Nivel 2 — Revisar con git diff -U5 (${tier2.length})`);
  for (const f of tier2) {
    console.log(`- ${f.rel} (+${f.added}/-${f.deleted}, total ${f.effLines} L)`);
  }
  console.log(
    `### Nivel 3 — Revisar con git diff -U1 agrupado (${tier3.length} archivos con <=${TRIVIAL_DIFF_MAX} L cambiadas)`,
  );
  for (const [area, cnt] of groupByArea(tier3)) {
    console.log(`- ${area}: ${cnt}`);
  }

  console.log(`\n## Doc-Sync Triggers (${docTriggers.length})`);
  if (docTriggers.length === 0) {
    console.log("- Ningún contrato, esquema, ruta o componente compartido tocado.");
  } else {
    docTriggers.forEach((p) => console.log(`- ${p}`));
  }

  printHelpSyncDiffSection(entries, isTestFile);
}

function extractSchemaTables() {
  const drizzleDir = path.join(ROOT, "src/infrastructure/persistence/drizzle");
  if (!fs.existsSync(drizzleDir)) return [];
  const tables = [];
  for (const entry of fs.readdirSync(drizzleDir)) {
    if (!/^schema.*\.ts$/.test(entry)) continue;
    const content = fs.readFileSync(path.join(drizzleDir, entry), "utf8");
    for (const m of content.matchAll(/sqliteTable\(\s*["']([^"']+)["']/g)) {
      tables.push(m[1]);
    }
  }
  return tables;
}

function printAllReport() {
  const files = walkTsFiles(path.join(ROOT, "src"));
  const analyzed = files.map(analyzeFile).filter(Boolean);
  const prod = analyzed.filter((f) => !f.isTest);
  const tests = analyzed.filter((f) => f.isTest);

  const layerMap = new Map();
  for (const f of analyzed) {
    const layer = f.rel.split("/")[1] ?? "other";
    const cur = layerMap.get(layer) ?? { prod: 0, prodL: 0, test: 0, testL: 0 };
    if (f.isTest) {
      cur.test += 1;
      cur.testL += f.effLines;
    } else {
      cur.prod += 1;
      cur.prodL += f.effLines;
    }
    layerMap.set(layer, cur);
  }

  const yellowProd = prod
    .filter((f) => f.zone !== "green")
    .sort((a, b) => b.effLines - a.effLines);
  const yellowTest = tests
    .filter((f) => f.zone !== "green")
    .sort((a, b) => b.effLines - a.effLines);
  const flagged = analyzed.filter((f) => f.flags.length > 0);
  const routes = prod
    .map((f) => f.rel)
    .filter((r) => r.startsWith("src/infrastructure/http/routes/"))
    .map((r) => path.basename(r, ".ts"));
  const sharedUi = prod
    .map((f) => f.rel)
    .filter((r) => /^src\/ui\/components\/(?:domain\/)?[^/]+\.tsx$/.test(r));
  const tables = extractSchemaTables();

  console.log(`# Full Project Audit Preflight (--all)`);
  console.log(
    `Total src/: ${analyzed.length} files (prod: ${prod.length}, test: ${tests.length})`,
  );
  console.log(`\n## Resumen por capa`);
  for (const [layer, s] of layerMap.entries()) {
    console.log(
      `- ${layer}: ${s.prod} prod (${s.prodL} L) | ${s.test} test (${s.testL} L)`,
    );
  }

  console.log(
    `\n## Hotspots Prod en Zona Amarilla/Roja (${yellowProd.length}/${prod.length})`,
  );
  for (const f of yellowProd.slice(0, 30)) {
    console.log(`- [${f.zone.toUpperCase()}] ${f.rel} (${f.effLines} L)`);
  }
  if (yellowProd.length > 30) {
    console.log(`- ... y ${yellowProd.length - 30} más`);
  }

  console.log(
    `\n## Hotspots Test en Zona Amarilla/Roja (${yellowTest.length}/${tests.length})`,
  );
  for (const f of yellowTest.slice(0, 20)) {
    console.log(`- [${f.zone.toUpperCase()}] ${f.rel} (${f.effLines} L)`);
  }
  if (yellowTest.length > 20) {
    console.log(`- ... y ${yellowTest.length - 20} más`);
  }

  console.log(`\n## Red Flags Deterministas Globales (${flagged.length})`);
  if (flagged.length === 0) {
    console.log("- Ninguna");
  } else {
    for (const f of flagged) {
      console.log(`- ${f.rel}: ${f.flags.join(", ")}`);
    }
  }

  console.log(`\n## Inventario Doc-Sync`);
  console.log(`- Tablas SQLite (${tables.length}): ${tables.join(", ")}`);
  console.log(`- Módulos de rutas (${routes.length}): ${routes.join(", ")}`);
  const componentsPrefix = "src/ui/components/";
  console.log(
    `- Componentes UI compartidos (${sharedUi.length}): ${sharedUi.map((p) => (p.startsWith(componentsPrefix) ? p.slice(componentsPrefix.length) : p)).join(", ")}`,
  );

  printHelpSyncAllInventory(ROOT);
}

const args = process.argv.slice(2);
if (args.includes("--all")) {
  printAllReport();
} else if (args.includes("--range")) {
  const idx = args.indexOf("--range");
  const range = args[idx + 1];
  if (!range) {
    console.error("Uso: node scripts/audit-preflight.mjs --range <revA..revB>");
    process.exit(1);
  }
  printDiffReport({ type: "range", value: assertSafeGitRef(range, "--range") });
} else {
  const idx = args.indexOf("--diff");
  const base = idx !== -1 && args[idx + 1] ? args[idx + 1] : "main";
  printDiffReport({ type: "diff", value: assertSafeGitRef(base, "--diff") });
}
