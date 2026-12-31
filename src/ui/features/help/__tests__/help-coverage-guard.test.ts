import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  HELP_CALCULATION_IDS,
  HELP_SECTION_IDS,
  type HelpSectionId,
} from "@/shared/contracts/help.contract";
import {
  HELP_CALCULATIONS,
  HELP_CALCULATIONS_BY_ID,
} from "@/ui/features/help/content/calculations";
import {
  HELP_SECTIONS,
  HELP_SECTIONS_BY_ID,
} from "@/ui/features/help/content/sections";

const REPO_ROOT = process.cwd();
const FEATURES_DIR = path.join(REPO_ROOT, "src", "ui", "features");
const HELP_SECTION_ID_SET = new Set<string>(HELP_SECTION_IDS);

function toPosix(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

function listFeatureDirectories(): string[] {
  return fs
    .readdirSync(FEATURES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "help")
    .map((entry) => entry.name)
    .sort();
}

function collectPageFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__") {
        collectPageFiles(fullPath, out);
      }
      continue;
    }
    if (
      entry.name.endsWith("Page.tsx") &&
      entry.name !== "HelpPage.tsx" &&
      !entry.name.endsWith("PrintPage.tsx")
    ) {
      out.push(fullPath);
    }
  }
  return out;
}

function resolveFeatureImport(
  fromFile: string,
  specifier: string,
  featureDir: string,
): string | null {
  let candidateBase: string | null = null;

  if (specifier.startsWith("@/ui/features/")) {
    const relFromRoot = specifier.replace("@/", "src/");
    candidateBase = path.join(REPO_ROOT, relFromRoot);
  } else if (specifier.startsWith(".")) {
    candidateBase = path.resolve(path.dirname(fromFile), specifier);
  }

  if (candidateBase === null) {
    return null;
  }

  const normalizedFeatureDir = path.resolve(featureDir) + path.sep;
  const resolvedCandidates = [
    `${candidateBase}.tsx`,
    `${candidateBase}.ts`,
    path.join(candidateBase, "index.tsx"),
    path.join(candidateBase, "index.ts"),
  ];

  for (const candidate of resolvedCandidates) {
    const resolved = path.resolve(candidate);
    if (
      resolved.startsWith(normalizedFeatureDir) &&
      !resolved.endsWith("Page.tsx") &&
      fs.existsSync(resolved)
    ) {
      return resolved;
    }
  }

  return null;
}

function collectPageFeatureGraph(pageFile: string): string[] {
  const relFromFeatures = path.relative(FEATURES_DIR, pageFile);
  const featureName = relFromFeatures.split(path.sep)[0] ?? "";
  const featureDir = path.join(FEATURES_DIR, featureName);

  const visited = new Set<string>();
  const queue: string[] = [path.resolve(pageFile)];
  const importRegex = /from\s+["']([^"']+)["']/g;

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined || visited.has(current)) {
      continue;
    }
    visited.add(current);

    const content = fs.readFileSync(current, "utf8");
    for (const match of content.matchAll(importRegex)) {
      const specifier = match[1];
      if (specifier === undefined) {
        continue;
      }
      const nextFile = resolveFeatureImport(current, specifier, featureDir);
      if (nextFile !== null && !visited.has(nextFile)) {
        queue.push(nextFile);
      }
    }
  }

  return [...visited];
}

function hasValidSectionHelpLink(filePath: string): boolean {
  const content = fs.readFileSync(filePath, "utf8");
  const importsComponent =
    /import\s+\{[^}]*\bSectionHelpLink\b[^}]*\}\s+from\s+["']@\/ui\/components\/SectionHelpLink["']/.test(
      content,
    );
  if (!importsComponent) {
    return false;
  }

  const jsxMatches = [
    ...content.matchAll(
      /<SectionHelpLink\b[^>]*\bsectionId=["']([a-z0-9-]+)["'][^>]*\/?>/g,
    ),
  ];
  if (jsxMatches.length === 0) {
    return false;
  }

  const allSectionIdsValid = jsxMatches.every((match) => {
    const id = match[1];
    return id !== undefined && HELP_SECTION_ID_SET.has(id);
  });

  return allSectionIdsValid && /<h1\b/.test(content);
}

describe("Help-Sync coverage guard", () => {
  it("mantiene paridad 1:1 entre carpetas de src/ui/features/* y HELP_SECTION_IDS / HELP_SECTIONS", () => {
    const featureDirs = listFeatureDirectories();
    const contractIds = [...HELP_SECTION_IDS].sort();
    const catalogIds = HELP_SECTIONS.map((section) => section.id).sort();

    expect(featureDirs).toEqual(contractIds);
    expect(catalogIds).toEqual(contractIds);

    for (const sectionId of HELP_SECTION_IDS) {
      expect(HELP_SECTIONS_BY_ID[sectionId as HelpSectionId]).toBeDefined();
    }
  });

  it("exige SectionHelpLink junto al <h1> en toda página *Page.tsx no imprimible", () => {
    const pageFiles = collectPageFiles(FEATURES_DIR).sort();
    expect(pageFiles.length).toBeGreaterThanOrEqual(16);

    const missingPages: string[] = [];

    for (const pageFile of pageFiles) {
      const featureFiles = collectPageFeatureGraph(pageFile);
      const covered = featureFiles.some((filePath) =>
        hasValidSectionHelpLink(filePath),
      );
      if (!covered) {
        missingPages.push(toPosix(path.relative(REPO_ROOT, pageFile)));
      }
    }

    expect(missingPages).toEqual([]);
  });

  it("mantiene integridad completa de las 19 fichas técnicas de cálculo y referencias cruzadas", () => {
    const contractCalcIds = [...HELP_CALCULATION_IDS].sort();
    const catalogCalcIds = HELP_CALCULATIONS.map((calc) => calc.id).sort();

    expect(catalogCalcIds).toEqual(contractCalcIds);

    for (const calc of HELP_CALCULATIONS) {
      expect(HELP_CALCULATIONS_BY_ID[calc.id]).toBeDefined();
      for (const relatedSection of calc.relatedSections) {
        expect(HELP_SECTIONS_BY_ID[relatedSection]).toBeDefined();
      }
    }

    for (const section of HELP_SECTIONS) {
      for (const calcId of section.calculationIds) {
        expect(HELP_CALCULATIONS_BY_ID[calcId]).toBeDefined();
      }
    }
  });
});
