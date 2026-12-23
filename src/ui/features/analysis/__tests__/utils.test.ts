import { describe, expect, it } from "vitest";
import {
  buildAnnualCsvTemplate,
  buildMonthlyCsvTemplate,
  formatFileSizeEs,
  formatMonthYearLabel,
  getAnnualOriginSubtitle,
  getMonthlyReturnOriginLabel,
  MONTH_SHORT_LABELS,
  MONTHS_DESC_ORDER,
} from "@/ui/features/analysis/utils";

describe("analysis/utils (Spec 13 mensual y CSV)", () => {
  it("expone etiquetas mensuales, orden Dic → Ene, formato de periodo medio y tamaño de archivo", () => {
    expect(MONTH_SHORT_LABELS).toEqual([
      "Ene",
      "Feb",
      "Mar",
      "Abr",
      "May",
      "Jun",
      "Jul",
      "Ago",
      "Sep",
      "Oct",
      "Nov",
      "Dic",
    ]);
    expect(MONTHS_DESC_ORDER).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(formatMonthYearLabel("2026-12")).toBe("Dic 2026");
    expect(formatMonthYearLabel("2025-01")).toBe("Ene 2025");
    expect(formatMonthYearLabel("2025")).toBe("2025");

    expect(formatFileSizeEs(512)).toBe("512 B");
    expect(formatFileSizeEs(18_842)).toBe("18,4 KB");
    expect(formatFileSizeEs(1_572_864)).toBe("1,5 MB");
  });

  it("resuelve subtítulos de origen anual y etiquetas de origen mensual", () => {
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "computed_monthly",
        explicitAnnualSource: null,
        monthsWithReturnCount: 12,
      }),
    ).toBe("Compuesto 12m");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "explicit",
        explicitAnnualSource: "manual",
        monthsWithReturnCount: 12,
      }),
    ).toBe("Explícito");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "explicit",
        explicitAnnualSource: "manual",
        monthsWithReturnCount: 0,
      }),
    ).toBe("Manual");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "explicit",
        explicitAnnualSource: "csv",
        monthsWithReturnCount: 0,
      }),
    ).toBe("CSV");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "missing",
        explicitAnnualSource: null,
        monthsWithReturnCount: 10,
      }),
    ).toBe("10/12 m");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "missing",
        explicitAnnualSource: null,
        monthsWithReturnCount: 0,
      }),
    ).toBe("Sin datos");

    expect(
      getMonthlyReturnOriginLabel({ returnOrigin: "stored", source: "csv" }),
    ).toBe("CSV");
    expect(
      getMonthlyReturnOriginLabel({
        returnOrigin: "derived_from_price",
        source: "csv",
      }),
    ).toBe("Derivado de precio (CSV)");
    expect(
      getMonthlyReturnOriginLabel({
        returnOrigin: "missing",
        source: null,
      }),
    ).toBe("Sin dato");
  });

  it("genera plantillas CSV válidas para Investing.com mensual y anual", () => {
    const monthly = buildMonthlyCsvTemplate();
    expect(monthly).toContain(
      'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
    );
    expect(monthly).toContain("Dic 2026");

    const annual = buildAnnualCsvTemplate();
    expect(annual).toContain("Año,% var.");
    expect(annual).toContain("2025");
  });
});
