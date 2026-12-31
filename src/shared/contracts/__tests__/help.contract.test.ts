import { describe, expect, it } from "vitest";
import {
  HELP_CALCULATION_CATEGORIES,
  HELP_CALCULATION_CATEGORY_LABELS,
  HELP_CALCULATION_IDS,
  HELP_SECTION_GROUPS,
  HELP_SECTION_GROUP_LABELS,
  HELP_SECTION_IDS,
  HelpCalculationCategorySchema,
  HelpCalculationEntrySchema,
  HelpCalculationIdSchema,
  HelpSectionEntrySchema,
  HelpSectionGroupSchema,
  HelpSectionIdSchema,
} from "../help.contract";

function buildValidSection() {
  return {
    id: "analysis" as const,
    group: "market" as const,
    title: "Análisis",
    shortLabel: "Análisis",
    appRoute: "/analysis",
    summary: "Comparativa de rentabilidades y analítica cuantitativa.",
    whenToUse: "Cuando quieras comparar fondos, índices y correlaciones.",
    workflowSteps: [
      {
        title: "Seleccionar horizonte",
        description: "Elige el rango de años y el índice de referencia.",
      },
    ],
    options: [
      {
        title: "Correlación y Rolling",
        badge: "Pestaña",
        summary: "Matriz de correlación mensual y ventanas móviles 3A/5A.",
        details: ["Mínimo 12 meses comunes para calcular cada celda."],
      },
    ],
    fields: [
      {
        name: "Tasa libre de riesgo (Rf)",
        requirement: "Filtro" as const,
        description: "Tipo anual sin riesgo usado en Sharpe, Sortino y Alpha.",
        rule: "Entre 0,00 % y 20,00 %; por defecto 2,00 %.",
      },
    ],
    kpisAndCharts: [
      {
        name: "Matriz de correlación mensual",
        description: "Mapa de calor de -1,00 a +1,00.",
      },
    ],
    calculationIds: ["correlation-matrix" as const],
    tips: [
      {
        variant: "info" as const,
        title: "Aislamiento patrimonial",
        body: "Los datos de Análisis no alteran el patrimonio neto.",
      },
    ],
    keywords: ["correlación", "rolling", "benchmark"],
  };
}

function buildValidCalculation() {
  return {
    id: "correlation-matrix" as const,
    category: "quantitative_market" as const,
    title: "Matriz de correlación mensual de Pearson (-1 a +1)",
    shortSummary: "Mide si dos activos se mueven al unísono mes a mes.",
    precisionBadge: "Muestral (N−1) · Mín. 12 m",
    whatItMeasures:
      "Evalúa la relación lineal entre los retornos mensuales de dos activos.",
    formula: "r(A, B) = Cov_muestral(A, B) / √(Var_muestral(A) · Var_muestral(B))",
    formulaLegend: [
      { symbol: "r(A, B)", meaning: "Coeficiente de correlación de Pearson." },
    ],
    steps: [
      "Alinea los meses comunes exactos de ambos instrumentos.",
      "Calcula la covarianza y varianzas muestrales con denominador N−1.",
    ],
    numericExample: {
      title: "Comparación de RV global frente a RF europea",
      rows: [
        { label: "Meses comunes", value: "36 meses" },
        { label: "Correlación resultante", value: "+0,18", emphasis: "brand" as const },
      ],
      takeaway: "Una correlación baja mejora la diversificación real.",
    },
    edgeCases: ["Con menos de 12 meses comunes devuelve N/D."],
    relatedSections: ["analysis" as const, "watchlist" as const],
    keywords: ["pearson", "correlación", "diversificación"],
  };
}

describe("help.contract", () => {
  it("exposes closed enums matching the 5 groups, 13 sections, 4 categories and 19 calculations", () => {
    expect(HELP_SECTION_GROUPS).toHaveLength(5);
    expect(HELP_SECTION_IDS).toHaveLength(13);
    expect(HELP_CALCULATION_CATEGORIES).toHaveLength(4);
    expect(HELP_CALCULATION_IDS).toHaveLength(19);

    for (const group of HELP_SECTION_GROUPS) {
      expect(HelpSectionGroupSchema.parse(group)).toBe(group);
      expect(HELP_SECTION_GROUP_LABELS[group].length).toBeGreaterThan(0);
    }

    for (const sectionId of HELP_SECTION_IDS) {
      expect(HelpSectionIdSchema.parse(sectionId)).toBe(sectionId);
    }

    for (const category of HELP_CALCULATION_CATEGORIES) {
      expect(HelpCalculationCategorySchema.parse(category)).toBe(category);
      expect(HELP_CALCULATION_CATEGORY_LABELS[category].length).toBeGreaterThan(
        0,
      );
    }

    for (const calcId of HELP_CALCULATION_IDS) {
      expect(HelpCalculationIdSchema.parse(calcId)).toBe(calcId);
    }
  });

  it("rejects unknown enum values", () => {
    expect(HelpSectionGroupSchema.safeParse("unknown").success).toBe(false);
    expect(HelpSectionIdSchema.safeParse("crypto").success).toBe(false);
    expect(HelpCalculationCategorySchema.safeParse("taxes").success).toBe(false);
    expect(HelpCalculationIdSchema.safeParse("irpf-2026").success).toBe(false);
  });

  it("validates a well-formed HelpSectionEntry and rejects malformed ones", () => {
    const valid = buildValidSection();
    expect(HelpSectionEntrySchema.safeParse(valid).success).toBe(true);

    expect(
      HelpSectionEntrySchema.safeParse({
        ...valid,
        appRoute: "analysis",
      }).success,
    ).toBe(false);

    expect(
      HelpSectionEntrySchema.safeParse({
        ...valid,
        workflowSteps: [],
      }).success,
    ).toBe(false);

    expect(
      HelpSectionEntrySchema.safeParse({
        ...valid,
        fields: [
          {
            name: "Campo",
            requirement: "Inventado",
            description: "Descripción",
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("validates a well-formed HelpCalculationEntry and rejects malformed ones", () => {
    const valid = buildValidCalculation();
    expect(HelpCalculationEntrySchema.safeParse(valid).success).toBe(true);

    expect(
      HelpCalculationEntrySchema.safeParse({
        ...valid,
        formulaLegend: [],
      }).success,
    ).toBe(false);

    expect(
      HelpCalculationEntrySchema.safeParse({
        ...valid,
        numericExample: {
          ...valid.numericExample,
          rows: [],
        },
      }).success,
    ).toBe(false);

    expect(
      HelpCalculationEntrySchema.safeParse({
        ...valid,
        relatedSections: [],
      }).success,
    ).toBe(false);
  });
});
