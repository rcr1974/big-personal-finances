import { describe, expect, it } from "vitest";
import {
  HELP_CALCULATION_IDS,
  HELP_SECTION_GROUPS,
  HELP_SECTION_IDS,
  HelpSectionEntrySchema,
  type HelpSectionEntry,
  type HelpSectionGroup,
} from "@/shared/contracts/help.contract";
import {
  HELP_CALCULATIONS,
  HELP_CALCULATIONS_BY_ID,
} from "../content/calculations";
import {
  HELP_SECTIONS,
  HELP_SECTIONS_BY_ID,
  getHelpSectionsByGroup,
} from "../content/sections";
import { searchHelpCatalog } from "../help-search.helpers";

const RAW_HTML_TAG_REGEX =
  /<\s*\/?\s*(?:script|style|iframe|div|span|p|br|a|img|table|tr|td|ul|ol|li|strong|em|h[1-6])\b/i;

const EXPECTED_APP_ROUTES: Readonly<Record<string, string>> = {
  dashboard: "/",
  "monthly-close": "/monthly-close",
  accounts: "/accounts",
  portfolio: "/portfolio",
  transactions: "/transactions",
  goals: "/goals",
  buckets: "/buckets",
  "stress-test": "/stress-test",
  retirement: "/retirement",
  analysis: "/analysis",
  watchlist: "/watchlist",
  reports: "/reports",
  settings: "/settings",
};

function collectAllStrings(entry: HelpSectionEntry): string[] {
  return [
    entry.title,
    entry.shortLabel,
    entry.appRoute,
    entry.summary,
    entry.whenToUse,
    ...entry.workflowSteps.flatMap((step) => [step.title, step.description]),
    ...entry.options.flatMap((option) => [
      option.title,
      ...(option.badge !== undefined ? [option.badge] : []),
      option.summary,
      ...option.details,
    ]),
    ...entry.fields.flatMap((field) => [
      field.name,
      field.description,
      ...(field.rule !== undefined ? [field.rule] : []),
    ]),
    ...(entry.kpisAndCharts ?? []).flatMap((item) => [
      item.name,
      item.description,
    ]),
    ...entry.tips.flatMap((tip) => [tip.title, tip.body]),
    ...entry.keywords,
  ];
}

describe("help sections catalog integrity", () => {
  it("covers all 13 HelpSectionId entries with exact 1:1 parity, canonical order and no duplicates", () => {
    expect(HELP_SECTIONS).toHaveLength(HELP_SECTION_IDS.length);

    const ids = HELP_SECTIONS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(HELP_SECTION_IDS.length);
    expect(ids).toEqual([...HELP_SECTION_IDS]);

    for (const id of HELP_SECTION_IDS) {
      expect(HELP_SECTIONS_BY_ID[id]).toBeDefined();
      expect(HELP_SECTIONS_BY_ID[id].id).toBe(id);
    }
  });

  it("matches expected counts across the 5 navigation groups", () => {
    const expectedCounts: Record<HelpSectionGroup, number> = {
      overview: 2,
      daily_wealth: 3,
      planning: 4,
      market: 2,
      outputs_system: 2,
    };

    for (const group of HELP_SECTION_GROUPS) {
      const grouped = getHelpSectionsByGroup(group);
      expect(grouped).toHaveLength(expectedCounts[group]);
      for (const entry of grouped) {
        expect(entry.group).toBe(group);
      }
    }
  });

  it("validates every section against HelpSectionEntrySchema with exact appRoutes and rich editorial content", () => {
    const seenRoutes = new Set<string>();

    for (const entry of HELP_SECTIONS) {
      const parsed = HelpSectionEntrySchema.safeParse(entry);
      expect(parsed.success, `Sección inválida: ${entry.id}`).toBe(true);

      expect(entry.appRoute).toBe(EXPECTED_APP_ROUTES[entry.id]);
      expect(seenRoutes.has(entry.appRoute)).toBe(false);
      seenRoutes.add(entry.appRoute);

      expect(entry.workflowSteps.length).toBeGreaterThanOrEqual(3);
      expect(entry.options.length).toBeGreaterThanOrEqual(2);
      expect(entry.fields.length).toBeGreaterThanOrEqual(4);
      expect(entry.tips.length).toBeGreaterThanOrEqual(2);
      expect(entry.keywords.length).toBeGreaterThanOrEqual(5);
    }
  });

  it("maintains bidirectional referential integrity with all 19 technical calculation sheets", () => {
    const referencedCalculations = new Set<string>();

    for (const section of HELP_SECTIONS) {
      const uniqueInSection = new Set(section.calculationIds);
      expect(
        uniqueInSection.size,
        `calculationIds duplicados en ${section.id}`,
      ).toBe(section.calculationIds.length);

      for (const calcId of section.calculationIds) {
        expect(
          HELP_CALCULATIONS_BY_ID[calcId],
          `Ficha inexistente ${calcId} referenciada en ${section.id}`,
        ).toBeDefined();
        referencedCalculations.add(calcId);
      }
    }

    expect(referencedCalculations).toEqual(new Set(HELP_CALCULATION_IDS));

    for (const calc of HELP_CALCULATIONS) {
      for (const relatedSectionId of calc.relatedSections) {
        const section = HELP_SECTIONS_BY_ID[relatedSectionId];
        expect(
          section.calculationIds,
          `La sección ${relatedSectionId} debe enlazar la ficha ${calc.id}`,
        ).toContain(calc.id);
      }
    }
  });

  it("contains zero raw HTML tags or XSS vectors across all section strings", () => {
    for (const entry of HELP_SECTIONS) {
      for (const text of collectAllStrings(entry)) {
        expect(
          RAW_HTML_TAG_REGEX.test(text),
          `HTML detectado en ${entry.id}: ${text}`,
        ).toBe(false);
        expect(text.toLowerCase()).not.toContain("javascript:");
      }
    }
  });

  it("integrates cleanly with searchHelpCatalog for accent-insensitive Spanish queries", () => {
    const queries: readonly {
      readonly query: string;
      readonly expectedSectionId: string;
    }[] = [
      { query: "cierre mensual", expectedSectionId: "monthly-close" },
      { query: "cuadrar saldo", expectedSectionId: "accounts" },
      { query: "zero-balance", expectedSectionId: "portfolio" },
      { query: "venta total", expectedSectionId: "transactions" },
      { query: "rebalanceo", expectedSectionId: "buckets" },
      { query: "monte carlo", expectedSectionId: "retirement" },
      { query: "solapamiento", expectedSectionId: "analysis" },
      { query: "copiar historico", expectedSectionId: "watchlist" },
      { query: "excel", expectedSectionId: "reports" },
      { query: "backup", expectedSectionId: "settings" },
    ];

    for (const { query, expectedSectionId } of queries) {
      const result = searchHelpCatalog({
        query,
        sections: HELP_SECTIONS,
        calculations: HELP_CALCULATIONS,
      });
      const matchedSectionIds = result.sections.map((hit) => hit.section.id);
      expect(
        matchedSectionIds,
        `La consulta "${query}" debería encontrar "${expectedSectionId}"`,
      ).toContain(expectedSectionId);
    }
  });
});
