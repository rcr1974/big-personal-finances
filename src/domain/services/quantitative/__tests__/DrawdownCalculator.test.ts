import { describe, expect, it } from "vitest";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ResolvedMonthlySeries } from "../MonthlyReturnSeriesResolver";
import { DrawdownCalculator } from "../DrawdownCalculator";

const INST_ID = "11111111-1111-4111-8111-111111111111";

function buildSeries(
  startYear: number,
  startMonth: number,
  returnsBps: readonly number[],
): ResolvedMonthlySeries {
  let ym = YearMonth.of(startYear, startMonth);
  const points = returnsBps.map((returnBps) => {
    const point = {
      yearMonth: ym.toString(),
      ym,
      returnBps,
      origin: "stored" as const,
    };
    ym = ym.next();
    return point;
  });

  return {
    instrumentId: INST_ID,
    points,
    monthsCount: points.length,
    hasMonthlyGaps: false,
    byYearMonth: new Map(points.map((p) => [p.yearMonth, p.returnBps])),
  };
}

describe("DrawdownCalculator", () => {
  it("devuelve resumen nulo con menos de 12 meses pero calcula la curva Base 100", () => {
    const series = buildSeries(2024, 1, [1000, -1000, 500]);

    const result = DrawdownCalculator.analyze(series);

    expect(result.monthlySeries).toEqual([
      { yearMonth: "2024-01", base100: 110, drawdownBps: 0 },
      { yearMonth: "2024-02", base100: 99, drawdownBps: -1000 },
      { yearMonth: "2024-03", base100: 103.95, drawdownBps: -550 },
    ]);
    expect(result.summary).toEqual({
      maxDrawdownBps: null,
      peakMonth: null,
      troughMonth: null,
      recoveryMonth: null,
      monthsToRecovery: null,
      totalDurationMonths: null,
      monthsSinceTrough: null,
      isRecovered: null,
    });
  });

  it("identifica serie sin caídas (MDD = 0) con campos de episodio nulos e isRecovered = true", () => {
    const series = buildSeries(2024, 1, Array(12).fill(100));

    const result = DrawdownCalculator.analyze(series);

    expect(result.summary).toEqual({
      maxDrawdownBps: 0,
      peakMonth: null,
      troughMonth: null,
      recoveryMonth: null,
      monthsToRecovery: null,
      totalDurationMonths: null,
      monthsSinceTrough: null,
      isRecovered: true,
    });
  });

  it("calcula peakMonth, troughMonth, recoveryMonth y duraciones exactas en caída recuperada", () => {
    const returns = [
      1000, // 2024-01: 110.00 (pico)
      0, // 2024-02: 110.00 (último pico antes del suelo)
      -1000, // 2024-03: 99.00 (-1000 bps)
      -1000, // 2024-04: 89.10 (-1900 bps, suelo)
      1000, // 2024-05: 98.01 (-1090 bps)
      1224, // 2024-06: 110.01 (0 bps, recuperación)
      100,
      100,
      100,
      100,
      100,
      100,
    ];
    const series = buildSeries(2024, 1, returns);

    const result = DrawdownCalculator.analyze(series);

    expect(result.monthlySeries[3]).toEqual({
      yearMonth: "2024-04",
      base100: 89.1,
      drawdownBps: -1900,
    });
    expect(result.summary).toEqual({
      maxDrawdownBps: -1900,
      peakMonth: "2024-02",
      troughMonth: "2024-04",
      recoveryMonth: "2024-06",
      monthsToRecovery: 2,
      totalDurationMonths: 4,
      monthsSinceTrough: null,
      isRecovered: true,
    });
  });

  it("reporta isRecovered = false y monthsSinceTrough cuando no se recupera al final del rango", () => {
    const returns = [
      500, // 2024-01: 105.00 (pico)
      -2000, // 2024-02: 84.00 (-2000 bps, suelo)
      100, // 2024-03
      100, // 2024-04
      100, // 2024-05
      100, // 2024-06
      100, // 2024-07
      100, // 2024-08
      100, // 2024-09
      100, // 2024-10
      100, // 2024-11
      100, // 2024-12 (10 meses desde 2024-02, sin superar 105)
    ];
    const series = buildSeries(2024, 1, returns);

    const result = DrawdownCalculator.analyze(series);

    expect(result.summary).toEqual({
      maxDrawdownBps: -2000,
      peakMonth: "2024-01",
      troughMonth: "2024-02",
      recoveryMonth: null,
      monthsToRecovery: null,
      totalDurationMonths: null,
      monthsSinceTrough: 10,
      isRecovered: false,
    });
  });

  it("asigna el primer mes como peakMonth si la serie cae desde el mes 1 respecto a base 100", () => {
    const returns = [
      -1500, // 2024-01: 85.00 (-1500 bps)
      500, // 2024-02: 89.25
      1250, // 2024-03: 100.41 (recupera base 100)
      100,
      100,
      100,
      100,
      100,
      100,
      100,
      100,
      100,
    ];
    const series = buildSeries(2024, 1, returns);

    const result = DrawdownCalculator.analyze(series);

    expect(result.summary).toEqual({
      maxDrawdownBps: -1500,
      peakMonth: "2024-01",
      troughMonth: "2024-01",
      recoveryMonth: "2024-03",
      monthsToRecovery: 2,
      totalDurationMonths: 2,
      monthsSinceTrough: null,
      isRecovered: true,
    });
  });

  it("maneja serie vacía sin lanzar errores", () => {
    const series = buildSeries(2024, 1, []);
    const result = DrawdownCalculator.analyze(series);

    expect(result.monthlySeries).toEqual([]);
    expect(result.trajectory).toEqual([]);
    expect(result.summary.maxDrawdownBps).toBeNull();
  });

  it("mantiene resultados finitos sin NaN ni Infinity ante 160 meses de retornos máximos +1.000.000 bps", () => {
    const extremeReturns = [...Array<number>(160).fill(1_000_000), -5_000];
    const series = buildSeries(2010, 1, extremeReturns);

    const result = DrawdownCalculator.analyze(series);

    expect(result.monthlySeries).toHaveLength(161);
    for (const point of result.monthlySeries) {
      expect(Number.isFinite(point.base100)).toBe(true);
      expect(Number.isFinite(point.drawdownBps)).toBe(true);
      expect(point.drawdownBps).toBeLessThanOrEqual(0);
    }
    expect(result.monthlySeries[160]?.drawdownBps).toBe(-5_000);
    expect(result.summary.maxDrawdownBps).toBe(-5_000);
  });
});
