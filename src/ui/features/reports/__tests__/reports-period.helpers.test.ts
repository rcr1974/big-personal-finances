import { describe, expect, it } from "vitest";
import type { ReportsMetadataResponseDto } from "@/shared/contracts/reports.contract";
import {
  ALL_EXECUTIVE_REPORT_BLOCKS,
  buildAvailableMonthsList,
  buildExecutivePrintUrl,
  formatPeriodCoverageLabel,
  getAvailableQuartersForYear,
  parseExecutivePrintSearchParams,
  resolvePresetPeriod,
  validateCustomPeriod,
} from "@/ui/features/reports/reports-period.helpers";

const SAMPLE_METADATA: ReportsMetadataResponseDto = {
  currentMonth: "2026-08",
  latestClosedMonth: "2026-07",
  earliestMonth: "2024-03",
  availableYears: [2026, 2025, 2024],
  hasData: true,
};

describe("reports-period.helpers — presets, validación y query params", () => {
  it("resuelve 'last_closed_month' usando latestClosedMonth cuando existe cierre", () => {
    const resolved = resolvePresetPeriod({
      preset: "last_closed_month",
      metadata: SAMPLE_METADATA,
      selectedYear: 2026,
      selectedQuarter: 3,
    });

    expect(resolved).toEqual({
      fromMonth: "2026-07",
      toMonth: "2026-07",
      monthsCount: 1,
      usedCurrentMonthFallback: false,
    });
  });

  it("hace fallback a currentMonth en 'last_closed_month' si no hay ningún mes cerrado", () => {
    const noClosedMetadata: ReportsMetadataResponseDto = {
      ...SAMPLE_METADATA,
      latestClosedMonth: null,
    };

    const resolved = resolvePresetPeriod({
      preset: "last_closed_month",
      metadata: noClosedMetadata,
      selectedYear: 2026,
      selectedQuarter: 3,
    });

    expect(resolved).toEqual({
      fromMonth: "2026-08",
      toMonth: "2026-08",
      monthsCount: 1,
      usedCurrentMonthFallback: true,
    });
  });

  it("resuelve 'quarter' para trimestres pasados y acota al mes actual si el trimestre está en curso", () => {
    const pastQuarter = resolvePresetPeriod({
      preset: "quarter",
      metadata: SAMPLE_METADATA,
      selectedYear: 2025,
      selectedQuarter: 2,
    });
    expect(pastQuarter).toEqual({
      fromMonth: "2025-04",
      toMonth: "2025-06",
      monthsCount: 3,
      usedCurrentMonthFallback: false,
    });

    const inProgressQuarter = resolvePresetPeriod({
      preset: "quarter",
      metadata: SAMPLE_METADATA,
      selectedYear: 2026,
      selectedQuarter: 3,
    });
    expect(inProgressQuarter).toEqual({
      fromMonth: "2026-07",
      toMonth: "2026-08",
      monthsCount: 2,
      usedCurrentMonthFallback: false,
    });

    expect(getAvailableQuartersForYear(2025, "2026-08")).toEqual([1, 2, 3, 4]);
    expect(getAvailableQuartersForYear(2026, "2026-08")).toEqual([1, 2, 3]);
  });

  it("resuelve 'year' completo en años cerrados y acotado a currentMonth en el año actual", () => {
    const pastYear = resolvePresetPeriod({
      preset: "year",
      metadata: SAMPLE_METADATA,
      selectedYear: 2025,
      selectedQuarter: 1,
    });
    expect(pastYear).toEqual({
      fromMonth: "2025-01",
      toMonth: "2025-12",
      monthsCount: 12,
      usedCurrentMonthFallback: false,
    });

    const currentYear = resolvePresetPeriod({
      preset: "year",
      metadata: SAMPLE_METADATA,
      selectedYear: 2026,
      selectedQuarter: 1,
    });
    expect(currentYear).toEqual({
      fromMonth: "2026-01",
      toMonth: "2026-08",
      monthsCount: 8,
      usedCurrentMonthFallback: false,
    });
  });

  it("valida rango personalizado con Zod (fromMonth <= toMonth, toMonth <= currentMonth y máximo 240 meses)", () => {
    expect(validateCustomPeriod("2025-01", "2026-06", "2026-08")).toEqual({
      ok: true,
      fromMonth: "2025-01",
      toMonth: "2026-06",
      monthsCount: 18,
    });

    const inverted = validateCustomPeriod("2026-07", "2026-03", "2026-08");
    expect(inverted.ok).toBe(false);
    if (!inverted.ok) {
      expect(inverted.field).toBe("fromMonth");
      expect(inverted.error).toMatch(/posterior al mes final/i);
    }

    const future = validateCustomPeriod("2026-01", "2026-12", "2026-08");
    expect(future.ok).toBe(false);
    if (!future.ok) {
      expect(future.field).toBe("toMonth");
      expect(future.error).toMatch(/mes actual/i);
    }

    const tooLong = validateCustomPeriod("2000-01", "2026-01", "2026-08");
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.field).toBe("toMonth");
      expect(tooLong.error).toMatch(/240 meses/i);
    }
  });

  it("serializa y parsea query params de /reports/executive/print preservando orden y distinguiendo bloques vacíos", () => {
    const url = buildExecutivePrintUrl({
      fromMonth: "2026-01",
      toMonth: "2026-08",
      blocks: ["goals", "buckets"],
    });
    expect(url).toBe(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-08&blocks=buckets%2Cgoals",
    );

    const parsed = parseExecutivePrintSearchParams(url.split("?")[1] ?? "");
    expect(parsed).toEqual({
      fromMonth: "2026-01",
      toMonth: "2026-08",
      blocks: ["buckets", "goals"],
    });

    const emptyBlocksUrl = buildExecutivePrintUrl({
      fromMonth: "2026-01",
      toMonth: "2026-01",
      blocks: [],
    });
    expect(
      parseExecutivePrintSearchParams(emptyBlocksUrl.split("?")[1] ?? ""),
    ).toEqual({
      fromMonth: "2026-01",
      toMonth: "2026-01",
      blocks: [],
    });

    // Parámetro blocks ausente → todos los bloques opcionales activos por defecto
    expect(
      parseExecutivePrintSearchParams("fromMonth=2026-01&toMonth=2026-08"),
    ).toEqual({
      fromMonth: "2026-01",
      toMonth: "2026-08",
      blocks: ALL_EXECUTIVE_REPORT_BLOCKS,
    });

    // Rango inválido → null
    expect(
      parseExecutivePrintSearchParams("fromMonth=2026-09&toMonth=2026-01"),
    ).toBeNull();
  });

  it("construye lista descendente de meses de corte y formatea etiquetas de cobertura", () => {
    expect(buildAvailableMonthsList("2026-05", "2026-08")).toEqual([
      "2026-08",
      "2026-07",
      "2026-06",
      "2026-05",
    ]);
    expect(buildAvailableMonthsList(null, "2026-08")).toEqual(["2026-08"]);

    expect(formatPeriodCoverageLabel("2026-07", "2026-07", 1)).toBe(
      "Julio 2026 (1 mes)",
    );
    expect(formatPeriodCoverageLabel("2026-01", "2026-12", 12)).toBe(
      "Enero 2026 – Diciembre 2026 (12 meses)",
    );
  });
});
