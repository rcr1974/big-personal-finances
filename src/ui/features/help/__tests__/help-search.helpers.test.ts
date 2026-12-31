import { describe, expect, it } from "vitest";
import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { HELP_CALCULATIONS } from "../content/calculations";
import {
  normalizeHelpSearchText,
  searchHelpCatalog,
  tokenizeHelpSearchQuery,
} from "../help-search.helpers";

const SAMPLE_SECTIONS: readonly HelpSectionEntry[] = [
  {
    id: "analysis",
    group: "market",
    title: "Análisis",
    shortLabel: "Análisis",
    appRoute: "/analysis",
    summary: "Comparativa de fondos, correlación mensual y solapamiento X-Ray.",
    whenToUse: "Cuando quieras evaluar riesgo, benchmark y diversificación.",
    workflowSteps: [
      {
        title: "Cargar serie histórica",
        description: "Importa precios desde CSV o Yahoo Finance.",
      },
    ],
    options: [
      {
        title: "Solapamiento X-Ray",
        badge: "Pestaña",
        summary: "Detecta posiciones repetidas ponderadas por Cartera.",
        details: ["Muestra el Top 50 combinado y los pares con alerta alta."],
      },
    ],
    fields: [
      {
        name: "Tasa libre de riesgo (Rf)",
        requirement: "Filtro",
        description: "Referencia anual usada en Sharpe, Sortino y Alpha.",
        rule: "Por defecto 2,00 %.",
      },
    ],
    kpisAndCharts: [
      {
        name: "Matriz de correlación",
        description: "Mapa de calor par a par de −1 a +1.",
      },
    ],
    calculationIds: ["correlation-matrix", "xray-overlap"],
    tips: [
      {
        variant: "info",
        title: "Sin efecto patrimonial",
        body: "Análisis opera aislado de tus cuentas y valoraciones.",
      },
    ],
    keywords: ["benchmark", "correlación", "x-ray", "solapamiento"],
  },
  {
    id: "settings",
    group: "outputs_system",
    title: "Ajustes y Datos",
    shortLabel: "Ajustes",
    appRoute: "/settings",
    summary: "Preferencias, catálogos dinámicos, copia de seguridad JSON y reset.",
    whenToUse: "Para configurar el umbral de anomalías o exportar un backup.",
    workflowSteps: [
      {
        title: "Exportar backup",
        description: "Descarga un JSON portable con todo tu historial.",
      },
    ],
    options: [
      {
        title: "Backup JSON portable",
        badge: "Bloque",
        summary: "Exportación e importación atómica con vista previa.",
        details: ["Compatible con versiones v1 a v11."],
      },
    ],
    fields: [
      {
        name: "Umbral de anomalías (%)",
        requirement: "Obligatorio",
        description: "Porcentaje de variación que dispara avisos en Cierre Mensual.",
        rule: "Entero entre 5 % y 100 % (por defecto 25 %).",
      },
    ],
    calculationIds: ["monthly-close-anomalies"],
    tips: [
      {
        variant: "warning",
        title: "Confirmación literal",
        body: "El borrado total requiere escribir BORRAR.",
      },
    ],
    keywords: ["backup", "json", "anomalías", "catálogo", "reset"],
  },
  {
    id: "retirement",
    group: "planning",
    title: "Plan de jubilación",
    shortLabel: "Jubilación",
    appRoute: "/retirement",
    summary: "Proyección a largo plazo en euros constantes y Monte Carlo.",
    whenToUse: "Para comprobar si tu patrimonio cubre tus gastos hasta el horizonte.",
    workflowSteps: [
      {
        title: "Ajustar parámetros base",
        description: "Revisa edad, ahorro mensual y pensión neta.",
      },
    ],
    options: [
      {
        title: "Conversor 14 a 12 pagas",
        badge: "Drawer",
        summary: "Convierte pensión bruta de 14 pagas a neta mensual en 12.",
        details: ["Aplica el IRPF estimado seleccionado."],
      },
    ],
    fields: [
      {
        name: "Retención fiscal estimada",
        requirement: "Opcional",
        description: "Impuesto sobre la plusvalía acumulada al rescatar.",
        rule: "Por defecto 19,00 %.",
      },
    ],
    calculationIds: ["retirement-projection-mc"],
    tips: [
      {
        variant: "info",
        title: "Euros constantes",
        body: "Todas las cifras están expresadas en poder adquisitivo de hoy.",
      },
    ],
    keywords: ["jubilación", "pensión", "monte carlo", "retiro"],
  },
];

describe("help-search.helpers", () => {
  it("normalizes diacritics, casing and separators using NFD", () => {
    expect(normalizeHelpSearchText("  Correlación  MENSUAL ")).toBe(
      "correlacion mensual",
    );
    expect(normalizeHelpSearchText("X-Ray / Solapamiento")).toBe(
      "x ray solapamiento",
    );
    expect(tokenizeHelpSearchQuery("  Regla   2B  ")).toEqual(["regla", "2b"]);
  });

  it("returns empty results for blank queries", () => {
    const result = searchHelpCatalog({
      query: "   ",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });

    expect(result).toEqual({
      query: "",
      totalMatches: 0,
      calculations: [],
      sections: [],
    });
  });

  it("finds calculations accent-insensitively and handles hyphenated terms like xray", () => {
    const corr = searchHelpCatalog({
      query: "correlacion",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(corr.calculations[0]?.calculation.id).toBe("correlation-matrix");
    expect(corr.sections.some((hit) => hit.section.id === "analysis")).toBe(true);

    const xrayCompact = searchHelpCatalog({
      query: "xray",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(xrayCompact.calculations[0]?.calculation.id).toBe("xray-overlap");

    const xrayHyphen = searchHelpCatalog({
      query: "x-ray",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(xrayHyphen.calculations[0]?.calculation.id).toBe("xray-overlap");

    const dietz = searchHelpCatalog({
      query: "dietz",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(dietz.calculations[0]?.calculation.id).toBe("buckets-modified-dietz");

    const overlap = searchHelpCatalog({
      query: "solapamiento",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(overlap.calculations[0]?.calculation.id).toBe("xray-overlap");
  });

  it("matches section fields, options and keywords and reports matchContext", () => {
    const fieldHit = searchHelpCatalog({
      query: "umbral anomalias",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(fieldHit.sections[0]?.section.id).toBe("settings");
    expect(fieldHit.sections[0]?.matchContext).toContain("Umbral de anomalías");

    const optionHit = searchHelpCatalog({
      query: "14 pagas",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(optionHit.sections[0]?.section.id).toBe("retirement");
    expect(optionHit.sections[0]?.matchContext).toContain("Conversor 14 a 12");
  });

  it("enforces AND semantics across multi-word queries and respects max limits", () => {
    const narrowed = searchHelpCatalog({
      query: "mulberry32 1500",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(narrowed.calculations.map((hit) => hit.calculation.id)).toEqual([
      "retirement-projection-mc",
    ]);

    const noMatch = searchHelpCatalog({
      query: "correlacion bitcoin",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
    });
    expect(noMatch.totalMatches).toBe(0);

    const capped = searchHelpCatalog({
      query: "a",
      sections: SAMPLE_SECTIONS,
      calculations: HELP_CALCULATIONS,
      maxCalculations: 2,
      maxSections: 1,
    });
    expect(capped.calculations).toHaveLength(2);
    expect(capped.sections).toHaveLength(1);
    expect(capped.totalMatches).toBeGreaterThan(3);
  });
});
