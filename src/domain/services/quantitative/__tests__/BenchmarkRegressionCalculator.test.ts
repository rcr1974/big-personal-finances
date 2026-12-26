import { describe, expect, it } from "vitest";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ResolvedMonthlySeries } from "../MonthlyReturnSeriesResolver";
import { BenchmarkRegressionCalculator } from "../BenchmarkRegressionCalculator";

const BENCH_ID = "11111111-1111-4111-8111-111111111111";
const FUND_ID = "22222222-2222-4222-8222-222222222222";

function buildSeries(
  instrumentId: string,
  startYear: number,
  startMonth: number,
  returnsBps: readonly number[],
): ResolvedMonthlySeries {
  let ym = YearMonth.of(startYear, startMonth);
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
    instrumentId,
    points,
    monthsCount: points.length,
    hasMonthlyGaps: false,
    byYearMonth: new Map(points.map((p) => [p.yearMonth, p.returnBps])),
  };
}

describe("BenchmarkRegressionCalculator", () => {
  it("devuelve todo nulo cuando no hay benchmark o hay menos de 12 meses comunes", () => {
    const fund = buildSeries(FUND_ID, 2024, 1, Array(12).fill(100));
    const benchShifted = buildSeries(BENCH_ID, 2024, 6, Array(12).fill(100));

    const withoutBench = BenchmarkRegressionCalculator.calculate({
      instrumentSeries: fund,
      benchmarkSeries: null,
      riskFreeRateBps: 200,
    });
    expect(withoutBench).toEqual({
      commonMonthsCount: 0,
      beta: null,
      alphaBps: null,
      rSquaredBps: null,
      upsideCaptureBps: null,
      downsideCaptureBps: null,
      upMonthsCount: 0,
      downMonthsCount: 0,
    });

    const partialOverlap = BenchmarkRegressionCalculator.calculate({
      instrumentSeries: fund,
      benchmarkSeries: benchShifted,
      riskFreeRateBps: 200,
    });
    expect(partialOverlap.commonMonthsCount).toBe(7);
    expect(partialOverlap.beta).toBeNull();
    expect(partialOverlap.alphaBps).toBeNull();
    expect(partialOverlap.rSquaredBps).toBeNull();
    expect(partialOverlap.upsideCaptureBps).toBeNull();
    expect(partialOverlap.downsideCaptureBps).toBeNull();
  });

  it("produce identidad exacta frente a sí mismo (Beta=1, Alpha=0, R²=10000, Capturas=10000)", () => {
    const returns = [200, -100, 300, -200, 150, 50, -150, 400, -50, 250, -100, 300];
    const bench = buildSeries(BENCH_ID, 2024, 1, returns);

    const metrics = BenchmarkRegressionCalculator.calculate({
      instrumentSeries: bench,
      benchmarkSeries: bench,
      riskFreeRateBps: 200,
    });

    expect(metrics).toEqual({
      commonMonthsCount: 12,
      beta: 1,
      alphaBps: 0,
      rSquaredBps: 10000,
      upsideCaptureBps: 10000,
      downsideCaptureBps: 10000,
      upMonthsCount: 7,
      downMonthsCount: 5,
    });
  });

  it("calcula Beta=2 y Captura geométrica Morningstar exacta en una serie apalancada 2x", () => {
    const benchReturns = [200, -100, 200, -100, 200, -100, 200, -100, 200, -100, 200, -100];
    const leveredReturns = benchReturns.map((r) => r * 2);

    const bench = buildSeries(BENCH_ID, 2024, 1, benchReturns);
    const levered = buildSeries(FUND_ID, 2024, 1, leveredReturns);

    const metrics = BenchmarkRegressionCalculator.calculate({
      instrumentSeries: levered,
      benchmarkSeries: bench,
      riskFreeRateBps: 0,
    });

    expect(metrics.beta).toBe(2);
    expect(metrics.alphaBps).toBe(0);
    expect(metrics.rSquaredBps).toBe(10000);
    expect(metrics.upsideCaptureBps).toBe(22406);
    expect(metrics.downsideCaptureBps).toBe(18948);
    expect(metrics.upMonthsCount).toBe(6);
    expect(metrics.downMonthsCount).toBe(6);
  });

  it("calcula Alpha anualizado de Jensen exacto (+50 bps/mes -> +617 bps/año) y captura bajista negativa defensiva", () => {
    const benchReturns = [200, -200, 200, -200, 200, -200, 200, -200, 200, -200, 200, -200];
    const alphaFundReturns = benchReturns.map((r) => r + 50);
    const defensiveReturns = benchReturns.map((r) => (r < 0 ? 100 : 50));

    const bench = buildSeries(BENCH_ID, 2024, 1, benchReturns);
    const alphaFund = buildSeries(FUND_ID, 2024, 1, alphaFundReturns);
    const defensiveFund = buildSeries(FUND_ID, 2024, 1, defensiveReturns);

    const alphaMetrics = BenchmarkRegressionCalculator.calculate({
      instrumentSeries: alphaFund,
      benchmarkSeries: bench,
      riskFreeRateBps: 200,
    });
    expect(alphaMetrics.beta).toBe(1);
    expect(alphaMetrics.alphaBps).toBe(617);

    const defensiveMetrics = BenchmarkRegressionCalculator.calculate({
      instrumentSeries: defensiveFund,
      benchmarkSeries: bench,
      riskFreeRateBps: 0,
    });
    expect(defensiveMetrics.downsideCaptureBps).not.toBeNull();
    expect(defensiveMetrics.downsideCaptureBps ?? 0).toBeLessThan(0);
  });

  it("calcula Beta=0 y R²=0 para series ortogonales y maneja benchmark de varianza cero", () => {
    const benchOrtho = buildSeries(BENCH_ID, 2024, 1, [
      200, 200, -200, -200, 200, 200, -200, -200, 200, 200, -200, -200,
    ]);
    const fundOrtho = buildSeries(FUND_ID, 2024, 1, [
      100, -100, 100, -100, 100, -100, 100, -100, 100, -100, 100, -100,
    ]);

    const ortho = BenchmarkRegressionCalculator.calculate({
      instrumentSeries: fundOrtho,
      benchmarkSeries: benchOrtho,
      riskFreeRateBps: 0,
    });
    expect(ortho.beta).toBe(0);
    expect(ortho.rSquaredBps).toBe(0);

    const flatBench = buildSeries(BENCH_ID, 2024, 1, Array(12).fill(100));
    const flatResult = BenchmarkRegressionCalculator.calculate({
      instrumentSeries: fundOrtho,
      benchmarkSeries: flatBench,
      riskFreeRateBps: 0,
    });
    expect(flatResult.beta).toBeNull();
    expect(flatResult.alphaBps).toBeNull();
    expect(flatResult.rSquaredBps).toBeNull();
    expect(flatResult.downsideCaptureBps).toBeNull();
    expect(flatResult.upMonthsCount).toBe(12);
    expect(flatResult.upsideCaptureBps).not.toBeNull();
  });
});
