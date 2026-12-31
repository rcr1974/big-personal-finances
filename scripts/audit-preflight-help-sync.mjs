import fs from "node:fs";
import path from "node:path";

const HELP_SYNC_TRIGGER_PATTERNS = [
  /^src\/ui\/features\/(?!help\/)/,
  /^src\/ui\/App\.tsx$/,
  /^src\/domain\/services\//,
  /^src\/shared\/contracts\/(?!help\.contract\.ts$)/,
];

function isHelpSyncTrigger(rel, isTestFile) {
  if (isTestFile(rel)) return false;
  return HELP_SYNC_TRIGGER_PATTERNS.some((rx) => rx.test(rel));
}

function isHelpContentFile(rel, isTestFile) {
  return !isTestFile(rel) && rel.startsWith("src/ui/features/help/content/");
}

function extractConstStringArray(content, constName) {
  const rx = new RegExp(
    `export\\s+const\\s+${constName}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as\\s+const`,
  );
  const match = content.match(rx);
  if (!match) return [];
  return [...match[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
}

function countFilesBySuffix(dirPath, suffix) {
  if (!fs.existsSync(dirPath)) return 0;
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(suffix)).length;
}

export function printHelpSyncDiffSection(entries, isTestFile) {
  const triggers = entries
    .map((e) => e.rel)
    .filter((rel) => isHelpSyncTrigger(rel, isTestFile));
  const helpContentTouched = entries
    .map((e) => e.rel)
    .filter((rel) => isHelpContentFile(rel, isTestFile));

  console.log(`\n## Help-Sync Triggers (${triggers.length})`);
  if (triggers.length === 0) {
    console.log(
      "- Ninguna pantalla, ruta, contrato ni calculadora de dominio modificada.",
    );
    return;
  }

  if (helpContentTouched.length > 0) {
    console.log(
      `- Estado: OK — Manual actualizado en esta rama (${helpContentTouched.length} archivo(s) en src/ui/features/help/content/).`,
    );
    for (const rel of helpContentTouched.slice(0, 10)) {
      console.log(`  - [manual] ${rel}`);
    }
    if (helpContentTouched.length > 10) {
      console.log(`  - ... y ${helpContentTouched.length - 10} más`);
    }
  } else {
    console.log(
      "- [ALERTA HELP-SYNC] Se modificaron pantallas, rutas, contratos o calculadoras de dominio sin actualizar src/ui/features/help/content/*:",
    );
  }

  for (const rel of triggers.slice(0, 25)) {
    console.log(`- ${rel}`);
  }
  if (triggers.length > 25) {
    console.log(`- ... y ${triggers.length - 25} más`);
  }
}

export function printHelpSyncAllInventory(rootDir) {
  const contractPath = path.join(
    rootDir,
    "src/shared/contracts/help.contract.ts",
  );
  const featuresDir = path.join(rootDir, "src/ui/features");
  const sectionsDir = path.join(
    rootDir,
    "src/ui/features/help/content/sections",
  );
  const calculationsDir = path.join(
    rootDir,
    "src/ui/features/help/content/calculations",
  );

  const contractContent = fs.existsSync(contractPath)
    ? fs.readFileSync(contractPath, "utf8")
    : "";
  const sectionIds = extractConstStringArray(
    contractContent,
    "HELP_SECTION_IDS",
  );
  const calcIds = extractConstStringArray(
    contractContent,
    "HELP_CALCULATION_IDS",
  );

  const featureDirs = fs.existsSync(featuresDir)
    ? fs
        .readdirSync(featuresDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name !== "help")
        .map((entry) => entry.name)
        .sort()
    : [];

  const sectionSet = new Set(sectionIds);
  const featureSet = new Set(featureDirs);
  const missingFeatures = featureDirs.filter((dir) => !sectionSet.has(dir));
  const orphanSections = sectionIds.filter((id) => !featureSet.has(id));
  const sectionFiles = countFilesBySuffix(sectionsDir, ".help.ts");
  const calcFiles = countFilesBySuffix(calculationsDir, ".calc.ts");

  console.log(`\n## Inventario Help-Sync`);
  console.log(
    `- Secciones del manual (${sectionIds.length} IDs, ${sectionFiles} módulos): ${sectionIds.join(", ")}`,
  );
  console.log(
    `- Fichas técnicas de cálculo (${calcIds.length} IDs, ${calcFiles} módulos): ${calcIds.join(", ")}`,
  );
  const parityStatus =
    missingFeatures.length === 0 && orphanSections.length === 0
      ? "paridad 1:1"
      : `FALTAN: [${missingFeatures.join(", ")}] | HUÉRFANAS: [${orphanSections.join(", ")}]`;
  console.log(
    `- Cobertura features -> manual: ${featureDirs.length - missingFeatures.length}/${featureDirs.length} (${parityStatus})`,
  );
}
