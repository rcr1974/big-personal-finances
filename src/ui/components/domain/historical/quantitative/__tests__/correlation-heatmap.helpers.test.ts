import { describe, expect, it } from "vitest";
import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import {
  buildCorrelationCellAriaLabel,
  buildCorrelationTooltipCopy,
  formatCorrelationValue,
  getCorrelationCellVisual,
  MAX_CORRELATION_INSTRUMENTS,
  resolveDefaultCorrelationInstrumentIds,
} from "@/ui/components/domain/historical/quantitative/correlation-heatmap.helpers";

function makeMinimalRow(
  id: string,
  name: string,
  hasSufficientMonthlyData = true,
): InstrumentQuantitativeRowDto {
  return {
    instrument: {
      id,
      name,
      isinOrTicker: null,
      yahooTicker: null,
      type: "fund",
      isBenchmark: false,
    },
    risk: {
      monthsCount: hasSufficientMonthlyData ? 60 : 6,
      hasSufficientMonthlyData,
      hasMonthlyGaps: false,
      cagrBps: 800,
      volatilityBps: 1200,
      sharpeRatio: 0.5,
      sortinoRatio: 0.7,
      calmarRatio: 0.4,
      drawdown: {
        maxDrawdownBps: -1500,
        peakMonth: "2021-12",
        troughMonth: "2022-09",
        recoveryMonth: "2023-10",
        monthsToRecovery: 13,
        totalDurationMonths: 22,
        monthsSinceTrough: 13,
        isRecovered: true,
      },
    },
    benchmark: {
      commonMonthsCount: 60,
      beta: 1,
      alphaBps: 0,
      rSquaredBps: 9000,
      upsideCaptureBps: 10000,
      downsideCaptureBps: 10000,
      upMonthsCount: 36,
      downMonthsCount: 24,
    },
    monthlySeries: [],
    rolling3y: {
      windowMonths: 36,
      windowsCount: 0,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: [],
    },
    rolling5y: {
      windowMonths: 60,
      windowsCount: 0,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: [],
    },
  };
}

describe("correlation-heatmap.helpers", () => {
  it("formatea valores de correlación en es-ES con y sin signo y devuelve N/D ante null", () => {
    expect(formatCorrelationValue(1)).toBe("1,00");
    expect(formatCorrelationValue(0.18)).toBe("0,18");
    expect(formatCorrelationValue(0.18, true)).toBe("+0,18");
    expect(formatCorrelationValue(-0.12)).toBe("-0,12");
    expect(formatCorrelationValue(-0)).toBe("0,00");
    expect(formatCorrelationValue(null)).toBe("N/D");
  });

  it("asigna clases cromáticas sobrias y contrastadas en todo el rango -1..+1", () => {
    expect(getCorrelationCellVisual(1, true).cellClassName).toContain(
      "bg-surface-subtle",
    );
    expect(getCorrelationCellVisual(null, false).cellClassName).toContain(
      "text-ink-muted",
    );
    expect(getCorrelationCellVisual(0.92, false).cellClassName).toContain(
      "bg-brand",
    );
    expect(getCorrelationCellVisual(0.92, false).cellClassName).toContain(
      "text-white",
    );
    expect(getCorrelationCellVisual(0.68, false).cellClassName).toContain(
      "bg-brand-soft",
    );
    expect(getCorrelationCellVisual(0.14, false).cellClassName).toContain(
      "text-ink-primary",
    );
    expect(getCorrelationCellVisual(-0.25, false).cellClassName).toContain(
      "bg-negative-soft",
    );
    expect(getCorrelationCellVisual(-0.65, false).cellClassName).toContain(
      "bg-negative",
    );
    expect(getCorrelationCellVisual(-0.65, false).cellClassName).toContain(
      "text-white",
    );
  });

  it("ordena benchmark primero y el resto alfabéticamente con tope máximo de 12 instrumentos", () => {
    const rows = Array.from({ length: 15 }, (_, idx) =>
      makeMinimalRow(`id-${idx}`, `Fondo ${String(15 - idx).padStart(2, "0")}`),
    );
    const benchmarkId = "id-10";

    const selected = resolveDefaultCorrelationInstrumentIds(rows, benchmarkId);
    expect(selected).toHaveLength(MAX_CORRELATION_INSTRUMENTS);
    expect(selected[0]).toBe(benchmarkId);
    expect(selected[1]).toBe("id-14");
  });

  it("genera copy de tooltip y aria-label con meses comunes y aviso cuando < 24 m", () => {
    const lowSampleTooltip = buildCorrelationTooltipCopy({
      rowName: "MSCI World EUR",
      colName: "Oro Físico ETC",
      correlation: -0.15,
      commonMonthsCount: 18,
      isLowSample: true,
    });
    expect(lowSampleTooltip.title).toBe("MSCI World EUR vs. Oro Físico ETC");
    expect(lowSampleTooltip.detail).toContain("-0,15");
    expect(lowSampleTooltip.detail).toContain("18 meses comunes");
    expect(lowSampleTooltip.warning).toMatch(/< 24 meses/i);

    const missingTooltip = buildCorrelationTooltipCopy({
      rowName: "MSCI World EUR",
      colName: "Fondo Nuevo",
      correlation: null,
      commonMonthsCount: 6,
      isLowSample: true,
    });
    expect(missingTooltip.detail).toContain("N/D");
    expect(missingTooltip.detail).toContain("6 meses comunes");
    expect(missingTooltip.warning).toBeNull();

    const ariaLabel = buildCorrelationCellAriaLabel({
      rowName: "MSCI World EUR",
      colName: "Oro Físico ETC",
      correlation: -0.15,
      commonMonthsCount: 18,
      isLowSample: true,
    });
    expect(ariaLabel).toContain("MSCI World EUR frente a Oro Físico ETC");
    expect(ariaLabel).toContain("-0,15");
    expect(ariaLabel).toContain("muestra reducida");
  });
});
