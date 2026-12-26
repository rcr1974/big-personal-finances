import { describe, expect, it } from "vitest";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ResolvedMonthlySeries } from "../MonthlyReturnSeriesResolver";
import { RollingReturnsCalculator } from "../RollingReturnsCalculator";

const INST_ID = "11111111-1111-4111-8111-111111111111";

function buildSeriesFromEntries(
  startYear: number,
  startMonth: number,
  returnsBps: readonly (number | null)[],
): ResolvedMonthlySeries {
  let ym = YearMonth.of(startYear, startMonth);
  const points = [];
  for (const returnBps of returnsBps) {
    if (returnBps !== null) {
      points.push({
        yearMonth: ym.toString(),
        ym,
        returnBps,
        origin: "stored" as const,
      });
    }
    ym = ym.next();
  }

  return {
    instrumentId: INST_ID,
    points,
    monthsCount: points.length,
    hasMonthlyGaps: returnsBps.some((v) => v === null),
    byYearMonth: new Map(points.map((p) => [p.yearMonth, p.returnBps])),
  };
}

describe("RollingReturnsCalculator", () => {
  it("devuelve resumen vacío si hay menos meses que el tamaño de ventana (35 < 36)", () => {
    const series = buildSeriesFromEntries(2021, 1, Array(35).fill(100));

    const summary = RollingReturnsCalculator.calculate({
      series,
      windowMonths: 36,
    });

    expect(summary).toEqual({
      windowMonths: 36,
      windowsCount: 0,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: [],
    });
  });

  it("calcula exactamente 1 ventana válida de 36 meses con CAGR anualizado exacto", () => {
    const series = buildSeriesFromEntries(2021, 1, Array(36).fill(100));

    const summary = RollingReturnsCalculator.calculate({
      series,
      windowMonths: 36,
    });

    expect(summary.windowMonths).toBe(36);
    expect(summary.windowsCount).toBe(1);
    expect(summary.points).toEqual([{ endMonth: "2023-12", cagrBps: 1268 }]);
    expect(summary.worst).toEqual({ endMonth: "2023-12", cagrBps: 1268 });
    expect(summary.best).toEqual({ endMonth: "2023-12", cagrBps: 1268 });
    expect(summary.medianBps).toBe(1268);
    expect(summary.positiveWindowsRatio).toBe(1);
  });

  it("reinicia la secuencia ante huecos de calendario sin cruzar ventanas discontinuas", () => {
    // 35 meses + hueco + 35 meses = 70 meses totales pero 0 ventanas contiguas de 36
    const noFullBlock = buildSeriesFromEntries(2018, 1, [
      ...Array(35).fill(100),
      null,
      ...Array(35).fill(100),
    ]);
    const emptyRes = RollingReturnsCalculator.calculate({
      series: noFullBlock,
      windowMonths: 36,
    });
    expect(emptyRes.windowsCount).toBe(0);

    // 36 meses (-100 bps) + hueco + 36 meses (+100 bps) = exactamente 2 ventanas válidas
    const twoBlocks = buildSeriesFromEntries(2018, 1, [
      ...Array(36).fill(-100),
      null,
      ...Array(36).fill(100),
    ]);
    const res = RollingReturnsCalculator.calculate({
      series: twoBlocks,
      windowMonths: 36,
    });

    expect(res.windowsCount).toBe(2);
    expect(res.points).toEqual([
      { endMonth: "2020-12", cagrBps: -1136 },
      { endMonth: "2024-01", cagrBps: 1268 },
    ]);
    expect(res.worst).toEqual({ endMonth: "2020-12", cagrBps: -1136 });
    expect(res.best).toEqual({ endMonth: "2024-01", cagrBps: 1268 });
    // Mediana de [-1136, 1268] = Math.round(132 / 2) = 66
    expect(res.medianBps).toBe(66);
    expect(res.positiveWindowsRatio).toBe(0.5);
  });

  it("calcula ventanas de 60 meses (5 años) y estadísticas worst/median/best correctamente", () => {
    // 62 meses consecutivos -> 3 ventanas de 60 meses:
    // mes 1 = -500, mes 2 = 0, meses 3..60 = 100, mes 61 = 500, mes 62 = 500
    const returns = [-500, 0, ...Array(58).fill(100), 500, 500];
    const series = buildSeriesFromEntries(2020, 1, returns);

    const summary = RollingReturnsCalculator.calculate({
      series,
      windowMonths: 60,
    });

    expect(summary.windowMonths).toBe(60);
    expect(summary.windowsCount).toBe(3);
    expect(summary.points.map((p) => p.endMonth)).toEqual([
      "2024-12",
      "2025-01",
      "2025-02",
    ]);
    expect(summary.worst?.endMonth).toBe("2024-12");
    expect(summary.best?.endMonth).toBe("2025-02");
    expect(summary.medianBps).toBe(summary.points[1]?.cagrBps);
    expect(summary.positiveWindowsRatio).toBe(1);
  });
});
