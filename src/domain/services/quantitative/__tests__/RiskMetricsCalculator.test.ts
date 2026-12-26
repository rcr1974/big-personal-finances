import { describe, expect, it } from "vitest";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { DrawdownCalculator } from "../DrawdownCalculator";
import type { ResolvedMonthlySeries } from "../MonthlyReturnSeriesResolver";
import { RiskMetricsCalculator } from "../RiskMetricsCalculator";

const INST_ID = "11111111-1111-4111-8111-111111111111";

function buildSeries(
  returnsBps: readonly number[],
  hasMonthlyGaps = false,
): ResolvedMonthlySeries {
  let ym = YearMonth.of(2024, 1);
  const points = returnsBps.map((returnBps) => {
    const pt = {
      yearMonth: ym.toString(),
      ym,
      returnBps,
      origin: "stored" as const,
    };
    ym = ym.next();
    return pt;
  });

  return {
    instrumentId: INST_ID,
    points,
    monthsCount: points.length,
    hasMonthlyGaps,
    byYearMonth: new Map(points.map((p) => [p.yearMonth, p.returnBps])),
  };
}

describe("RiskMetricsCalculator", () => {
  it("devuelve métricas nulas cuando la serie tiene menos de 12 meses", () => {
    const series = buildSeries([100, 200, -100, 300, 150, 50], true);
    const { summary } = DrawdownCalculator.analyze(series);

    const risk = RiskMetricsCalculator.calculate({
      series,
      drawdown: summary,
      riskFreeRateBps: 200,
    });

    expect(risk).toEqual({
      monthsCount: 6,
      hasSufficientMonthlyData: false,
      hasMonthlyGaps: true,
      cagrBps: null,
      volatilityBps: null,
      sharpeRatio: null,
      sortinoRatio: null,
      calmarRatio: null,
      drawdown: summary,
    });
  });

  it("maneja serie constante (varianza 0) con volatilidad 0 y Sharpe/Sortino/Calmar nulos", () => {
    const series = buildSeries(Array(12).fill(100));
    const { summary } = DrawdownCalculator.analyze(series);

    const risk = RiskMetricsCalculator.calculate({
      series,
      drawdown: summary,
      riskFreeRateBps: 200,
    });

    expect(risk.hasSufficientMonthlyData).toBe(true);
    expect(risk.cagrBps).toBe(1268);
    expect(risk.volatilityBps).toBe(0);
    expect(risk.sharpeRatio).toBeNull();
    expect(risk.sortinoRatio).toBeNull();
    expect(risk.calmarRatio).toBeNull();
  });

  it("calcula CAGR, volatilidad, Sharpe, Sortino (MAR = Rf) y Calmar exactos verificables a mano", () => {
    // 6 meses de +300 bps y 6 meses de -100 bps alternados (Rf = 0%)
    const returns = [300, -100, 300, -100, 300, -100, 300, -100, 300, -100, 300, -100];
    const series = buildSeries(returns);
    const { summary } = DrawdownCalculator.analyze(series);

    const risk = RiskMetricsCalculator.calculate({
      series,
      drawdown: summary,
      riskFreeRateBps: 0,
    });

    expect(risk.monthsCount).toBe(12);
    expect(risk.hasSufficientMonthlyData).toBe(true);
    expect(risk.cagrBps).toBe(1242);
    expect(risk.volatilityBps).toBe(724);
    expect(risk.sharpeRatio).toBe(1.66);
    expect(risk.sortinoRatio).toBe(4.9);
    // maxDrawdownBps de esta serie alternada es -100 bps -> Calmar = 1242 / 100 = 12.42
    expect(summary.maxDrawdownBps).toBe(-100);
    expect(risk.calmarRatio).toBe(12.42);
  });

  it("reduce Sharpe y Sortino de forma monótona al subir la tasa libre de riesgo Rf", () => {
    const returns = [300, -100, 300, -100, 300, -100, 300, -100, 300, -100, 300, -100];
    const series = buildSeries(returns);
    const { summary } = DrawdownCalculator.analyze(series);

    const riskRf0 = RiskMetricsCalculator.calculate({
      series,
      drawdown: summary,
      riskFreeRateBps: 0,
    });
    const riskRf300 = RiskMetricsCalculator.calculate({
      series,
      drawdown: summary,
      riskFreeRateBps: 300,
    });

    expect(riskRf300.sharpeRatio).not.toBeNull();
    expect(riskRf300.sortinoRatio).not.toBeNull();
    expect(riskRf300.sharpeRatio ?? 0).toBeLessThan(riskRf0.sharpeRatio ?? 0);
    expect(riskRf300.sortinoRatio ?? 0).toBeLessThan(riskRf0.sortinoRatio ?? 0);
  });

  it("devuelve cagrBps y calmarRatio nulos ante pérdida total de -100% (-10000 bps)", () => {
    const returns = [100, 100, 100, 100, 100, -10000, 0, 0, 0, 0, 0, 0];
    const series = buildSeries(returns);
    const { summary } = DrawdownCalculator.analyze(series);

    const risk = RiskMetricsCalculator.calculate({
      series,
      drawdown: summary,
      riskFreeRateBps: 200,
    });

    expect(risk.cagrBps).toBeNull();
    expect(risk.calmarRatio).toBeNull();
    expect(risk.volatilityBps).not.toBeNull();
    expect(risk.volatilityBps ?? 0).toBeGreaterThan(0);
  });
});
