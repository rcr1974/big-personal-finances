import { describe, expect, it } from "vitest";
import {
  HELP_CALCULATION_CATEGORIES,
  HELP_CALCULATION_IDS,
  HELP_SECTION_IDS,
  HelpCalculationEntrySchema,
  type HelpCalculationCategory,
  type HelpCalculationEntry,
} from "@/shared/contracts/help.contract";
import {
  HELP_CALCULATIONS,
  HELP_CALCULATIONS_BY_ID,
  getHelpCalculationsByCategory,
} from "../content/calculations";

const RAW_HTML_TAG_REGEX =
  /<\s*\/?\s*(?:script|style|iframe|div|span|p|br|a|img|table|tr|td|ul|ol|li|strong|em|h[1-6])\b/i;

function collectAllStrings(entry: HelpCalculationEntry): string[] {
  return [
    entry.title,
    entry.shortSummary,
    entry.precisionBadge,
    entry.whatItMeasures,
    entry.formula,
    ...entry.formulaLegend.flatMap((item) => [item.symbol, item.meaning]),
    ...entry.steps,
    entry.numericExample.title,
    ...entry.numericExample.rows.flatMap((row) => [row.label, row.value]),
    entry.numericExample.takeaway,
    ...entry.edgeCases,
    ...entry.keywords,
  ];
}

describe("help calculations catalog integrity", () => {
  it("covers all 19 HelpCalculationId entries with exact 1:1 parity and no duplicates", () => {
    expect(HELP_CALCULATIONS).toHaveLength(HELP_CALCULATION_IDS.length);

    const ids = HELP_CALCULATIONS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(HELP_CALCULATION_IDS.length);
    expect(new Set(ids)).toEqual(new Set(HELP_CALCULATION_IDS));

    for (const id of HELP_CALCULATION_IDS) {
      expect(HELP_CALCULATIONS_BY_ID[id]).toBeDefined();
      expect(HELP_CALCULATIONS_BY_ID[id].id).toBe(id);
    }
  });

  it("validates every calculation sheet against HelpCalculationEntrySchema and valid relatedSections", () => {
    const validSections = new Set<string>(HELP_SECTION_IDS);

    for (const entry of HELP_CALCULATIONS) {
      const parsed = HelpCalculationEntrySchema.safeParse(entry);
      expect(parsed.success, `Ficha inválida: ${entry.id}`).toBe(true);

      for (const sectionId of entry.relatedSections) {
        expect(validSections.has(sectionId)).toBe(true);
      }

      const uniqueRelated = new Set(entry.relatedSections);
      expect(uniqueRelated.size).toBe(entry.relatedSections.length);
    }
  });

  it("matches expected counts across the 4 calculation categories", () => {
    const expectedCounts: Record<HelpCalculationCategory, number> = {
      wealth_flow: 5,
      goals_buckets: 3,
      quantitative_market: 8,
      stress_retirement: 3,
    };

    for (const category of HELP_CALCULATION_CATEGORIES) {
      const byCategory = getHelpCalculationsByCategory(category);
      expect(byCategory).toHaveLength(expectedCounts[category]);
      for (const entry of byCategory) {
        expect(entry.category).toBe(category);
      }
    }
  });

  it("contains zero raw HTML tags or XSS vectors across all calculation strings", () => {
    for (const entry of HELP_CALCULATIONS) {
      for (const text of collectAllStrings(entry)) {
        expect(RAW_HTML_TAG_REGEX.test(text), `HTML detectado en ${entry.id}: ${text}`).toBe(false);
        expect(text.toLowerCase()).not.toContain("javascript:");
      }
    }
  });

  it("reflects verified domain thresholds and algorithms from src/domain/services/", () => {
    const correlationText = collectAllStrings(
      HELP_CALCULATIONS_BY_ID["correlation-matrix"],
    ).join(" ");
    expect(correlationText).toContain("12");
    expect(correlationText).toContain("24");

    const stressText = collectAllStrings(
      HELP_CALCULATIONS_BY_ID["stress-sensitivity-runway"],
    ).join(" ");
    expect(stressText).toContain("30");
    expect(stressText).toContain("24");
    expect(stressText).toContain("6");

    const rule2bText = collectAllStrings(
      HELP_CALCULATIONS_BY_ID["returns-compound-rule-2b"],
    ).join(" ");
    expect(rule2bText).toContain("2B");
    expect(rule2bText).toContain("12");

    const dietzText = collectAllStrings(
      HELP_CALCULATIONS_BY_ID["buckets-modified-dietz"],
    ).join(" ");
    expect(dietzText).toContain("BigInt");
    expect(dietzText).toContain("Modified Dietz");

    const retirementText = collectAllStrings(
      HELP_CALCULATIONS_BY_ID["retirement-projection-mc"],
    ).join(" ");
    expect(retirementText).toContain("19");
    expect(retirementText).toContain("1.500");
    expect(retirementText).toContain("Mulberry32");

    const xrayText = collectAllStrings(
      HELP_CALCULATIONS_BY_ID["xray-overlap"],
    ).join(" ");
    expect(xrayText).toContain("50");
    expect(xrayText).toContain("15");
  });
});
