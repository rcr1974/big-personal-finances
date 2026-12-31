import { describe, expect, it } from "vitest";
import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import { buildRollingChartData } from "@/ui/components/domain/historical/quantitative/rolling-returns.helpers";

function makeQuantitativeRow(
  instrumentId: string,
  rolling3yPoints: ReadonlyArray<{
    readonly endMonth: string;
    readonly cagrBps: number;
  }>,
): InstrumentQuantitativeRowDto {
  return {
    instrument: {
      id: instrumentId,
      name: `Instrumento ${instrumentId}`,
      isinOrTicker: null,
      yahooTicker: null,
      type: "fund",
      isBenchmark: false,
    },
    risk: {
      monthsCount: rolling3yPoints.length,
      hasSufficientMonthlyData: false,
      hasMonthlyGaps: false,
      cagrBps: null,
      volatilityBps: null,
      sharpeRatio: null,
      sortinoRatio: null,
      calmarRatio: null,
      drawdown: {
        maxDrawdownBps: null,
        peakMonth: null,
        troughMonth: null,
        recoveryMonth: null,
        monthsToRecovery: null,
        totalDurationMonths: null,
        monthsSinceTrough: null,
        isRecovered: null,
      },
    },
    benchmark: {
      commonMonthsCount: 0,
      beta: null,
      alphaBps: null,
      rSquaredBps: null,
      upsideCaptureBps: null,
      downsideCaptureBps: null,
      upMonthsCount: 0,
      downMonthsCount: 0,
    },
    monthlySeries: [],
    rolling3y: {
      windowMonths: 36,
      windowsCount: rolling3yPoints.length,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: rolling3yPoints.map((pt) => ({
        endMonth: pt.endMonth,
        cagrBps: pt.cagrBps,
      })),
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

describe("buildRollingChartData (CQL-02 seguridad de propiedades)", () => {
  it("ordena meses ascendentemente y completa null en huecos de cada instrumento", () => {
    const rows = [
      makeQuantitativeRow("inst-a", [
        { endMonth: "2025-02", cagrBps: 900 },
        { endMonth: "2025-01", cagrBps: 850 },
      ]),
      makeQuantitativeRow("inst-b", [{ endMonth: "2025-02", cagrBps: 720 }]),
    ];

    expect(buildRollingChartData(rows, 36)).toEqual([
      { endMonth: "2025-01", "inst-a": 850, "inst-b": null },
      { endMonth: "2025-02", "inst-a": 900, "inst-b": 720 },
    ]);
  });

  it("construye los puntos vía Map + Object.fromEntries sin mutar prototipo ni sobrescribir endMonth", () => {
    const rows = [
      makeQuantitativeRow("__proto__", [{ endMonth: "2025-03", cagrBps: 500 }]),
      makeQuantitativeRow("endMonth", [{ endMonth: "2025-03", cagrBps: 999 }]),
    ];

    const result = buildRollingChartData(rows, 36);
    const point = result[0];
    expect(point).toBeDefined();
    expect(Object.getPrototypeOf(point)).toBe(Object.prototype);
    expect(Object.prototype.hasOwnProperty.call(point, "__proto__")).toBe(true);
    expect(point?.endMonth).toBe("2025-03");
  });
});
