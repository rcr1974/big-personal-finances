import { describe, expect, it } from "vitest";
import type { MonthlyReturnLike } from "@/domain/services/instrument-analytics/rule-2b";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  QuantitativeComparisonAnalyticsResponseSchema,
  QuantitativeDetailAnalyticsResponseSchema,
  type QuantitativeInstrumentRefDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { QuantitativeAnalyticsFacade } from "../QuantitativeAnalyticsFacade";

const BENCH_ID = "11111111-1111-4111-8111-111111111111";
const FUND_ID = "22222222-2222-4222-8222-222222222222";
const ANNUAL_ONLY_ID = "33333333-3333-4333-8333-333333333333";
const ALT_BENCH_ID = "44444444-4444-4444-8444-444444444444";

const BENCH_REF: QuantitativeInstrumentRefDto = {
  id: BENCH_ID,
  name: "MSCI World EUR",
  isinOrTicker: "IE00B4L5Y983",
  yahooTicker: "IWDA.AS",
  type: "index",
  isBenchmark: true,
};

const FUND_REF: QuantitativeInstrumentRefDto = {
  id: FUND_ID,
  name: "Fondo Renta Variable Global",
  isinOrTicker: "IE00BK5BQT80",
  yahooTicker: "VWCE.DE",
  type: "etf",
  isBenchmark: false,
};

const ANNUAL_ONLY_REF: QuantitativeInstrumentRefDto = {
  id: ANNUAL_ONLY_ID,
  name: "Fondo Solo Anual",
  isinOrTicker: null,
  yahooTicker: null,
  type: "fund",
  isBenchmark: false,
};

const ALT_BENCH_REF: QuantitativeInstrumentRefDto = {
  id: ALT_BENCH_ID,
  name: "S&P 500 EUR",
  isinOrTicker: "IE00B5BMR087",
  yahooTicker: "CSPX.AS",
  type: "etf",
  isBenchmark: false,
};

function makeMonthlyRows(
  instrumentId: string,
  startYear: number,
  startMonth: number,
  returnsBps: readonly number[],
): MonthlyReturnLike[] {
  let ym = YearMonth.of(startYear, startMonth);
  return returnsBps.map((returnBps) => {
    const row: MonthlyReturnLike = {
      instrumentId,
      yearMonth: ym.toString(),
      closePrice: null,
      returnBps,
      source: "manual",
    };
    ym = ym.next();
    return row;
  });
}

describe("QuantitativeAnalyticsFacade", () => {
  it("orquesta buildComparisonAnalytics completo incluyendo crisis, correlación y degradación solo anual", () => {
    // 36 meses con un episodio de crisis (-1200 bps en mes 4) y recuperación en mes 6
    const benchReturns = [
      200, 150, 100, -1200, 500, 900,
      ...Array(30).fill(100),
    ];
    const fundReturns = benchReturns.map((r) => (r < 0 ? r + 200 : r + 30));

    const result = QuantitativeAnalyticsFacade.buildComparisonAnalytics({
      instruments: [FUND_REF, ANNUAL_ONLY_REF, BENCH_REF],
      monthlyReturns: [
        ...makeMonthlyRows(BENCH_ID, 2022, 1, benchReturns),
        ...makeMonthlyRows(FUND_ID, 2022, 1, fundReturns),
      ],
      riskFreeRateBps: 200,
    });

    const validated = QuantitativeComparisonAnalyticsResponseSchema.parse(result);

    // Benchmark siempre primero, luego orden alfabético español
    expect(validated.rows.map((r) => r.instrument.id)).toEqual([
      BENCH_ID,
      FUND_ID,
      ANNUAL_ONLY_ID,
    ]);
    expect(validated.benchmarkInstrumentId).toBe(BENCH_ID);
    expect(validated.benchmarkHasMonthlyData).toBe(true);
    expect(validated.fromMonth).toBe("2022-01");
    expect(validated.toMonth).toBe("2024-12");
    expect(validated.monthsTimeline).toHaveLength(36);
    expect(validated.crisisEpisodes).toHaveLength(1);
    expect(validated.regimeBands.some((b) => b.regime === "crisis")).toBe(true);

    // Identidad del benchmark frente a sí mismo
    const benchRow = validated.rows[0];
    expect(benchRow?.benchmark.beta).toBe(1);
    expect(benchRow?.benchmark.alphaBps).toBe(0);
    expect(benchRow?.benchmark.rSquaredBps).toBe(10000);
    expect(benchRow?.rolling3y.windowsCount).toBe(1);

    // Instrumento solo anual degradado
    const annualRow = validated.rows[2];
    expect(annualRow?.risk.hasSufficientMonthlyData).toBe(false);
    expect(annualRow?.risk.cagrBps).toBeNull();
    expect(annualRow?.benchmark.beta).toBeNull();
    expect(annualRow?.monthlySeries).toEqual([]);
    expect(annualRow?.rolling3y.windowsCount).toBe(0);

    // Matriz 3x3 = 9 celdas
    expect(validated.correlationMatrix.cells).toHaveLength(9);
  });

  it("mantiene métricas de riesgo individuales cuando el benchmark no tiene serie mensual suficiente", () => {
    const fundReturns = [200, -100, 250, -150, 300, -50, 100, 150, -200, 250, 100, 150];

    const result = QuantitativeAnalyticsFacade.buildComparisonAnalytics({
      instruments: [BENCH_REF, FUND_REF],
      monthlyReturns: makeMonthlyRows(FUND_ID, 2024, 1, fundReturns),
      riskFreeRateBps: 200,
    });

    expect(result.benchmarkInstrumentId).toBe(BENCH_ID);
    expect(result.benchmarkHasMonthlyData).toBe(false);
    expect(result.regimeBands).toEqual([]);
    expect(result.crisisEpisodes).toEqual([]);

    const fundRow = result.rows.find((r) => r.instrument.id === FUND_ID);
    expect(fundRow?.risk.hasSufficientMonthlyData).toBe(true);
    expect(fundRow?.risk.cagrBps).not.toBeNull();
    expect(fundRow?.risk.volatilityBps).not.toBeNull();
    expect(fundRow?.benchmark.beta).toBeNull();
    expect(fundRow?.benchmark.alphaBps).toBeNull();
  });

  it("respeta fromYear, toYear, benchmarkId explícito y riskFreeRateBps", () => {
    const altReturns = [200, -100, 300, -150, 100, 200, -50, 150, 250, -100, 100, 200];
    const fundReturns = altReturns.map((r) => r + 50);

    const result = QuantitativeAnalyticsFacade.buildComparisonAnalytics({
      instruments: [BENCH_REF, ALT_BENCH_REF, FUND_REF],
      monthlyReturns: [
        ...makeMonthlyRows(ALT_BENCH_ID, 2022, 1, [...altReturns, ...altReturns]),
        ...makeMonthlyRows(FUND_ID, 2022, 1, [...fundReturns, ...fundReturns]),
      ],
      benchmarkId: ALT_BENCH_ID,
      fromYear: 2023,
      toYear: 2023,
      riskFreeRateBps: 300,
    });

    expect(result.benchmarkInstrumentId).toBe(ALT_BENCH_ID);
    expect(result.benchmarkName).toBe("S&P 500 EUR");
    expect(result.riskFreeRateBps).toBe(300);
    expect(result.fromMonth).toBe("2023-01");
    expect(result.toMonth).toBe("2023-12");
    expect(result.monthsTimeline).toHaveLength(12);
  });

  it("construye buildDetailAnalytics con prioridad preferredBenchmarkId -> fallback isBenchmark y caso identidad", () => {
    const baseReturns = [200, -100, 300, -1200, 600, 800, 100, 150, -50, 200, 100, 150];
    const altReturns = baseReturns.map((r) => r + 20);

    // 1. preferredBenchmarkId con datos suficientes prevalece sobre isBenchmark
    const withPreferred = QuantitativeAnalyticsFacade.buildDetailAnalytics({
      instrument: FUND_REF,
      benchmarkOptions: [BENCH_REF, ALT_BENCH_REF, FUND_REF],
      preferredBenchmarkId: ALT_BENCH_ID,
      monthlyReturns: [
        ...makeMonthlyRows(BENCH_ID, 2024, 1, baseReturns),
        ...makeMonthlyRows(ALT_BENCH_ID, 2024, 1, altReturns),
        ...makeMonthlyRows(FUND_ID, 2024, 1, baseReturns),
      ],
      riskFreeRateBps: 200,
    });
    const parsedPreferred = QuantitativeDetailAnalyticsResponseSchema.parse(
      withPreferred,
    );
    expect(parsedPreferred.benchmarkInstrumentId).toBe(ALT_BENCH_ID);
    expect(parsedPreferred.crisisEpisodes).toHaveLength(1);
    expect(parsedPreferred.crisisEpisodes[0]?.instrumentResults).toHaveLength(1);

    // 2. Si preferredBenchmarkId carece de datos mensuales, hace fallback a isBenchmark
    const fallbackDetail = QuantitativeAnalyticsFacade.buildDetailAnalytics({
      instrument: FUND_REF,
      benchmarkOptions: [BENCH_REF, ANNUAL_ONLY_REF, FUND_REF],
      preferredBenchmarkId: ANNUAL_ONLY_ID,
      monthlyReturns: [
        ...makeMonthlyRows(BENCH_ID, 2024, 1, baseReturns),
        ...makeMonthlyRows(FUND_ID, 2024, 1, baseReturns),
      ],
      riskFreeRateBps: 200,
    });
    expect(fallbackDetail.benchmarkInstrumentId).toBe(BENCH_ID);
    expect(fallbackDetail.benchmarkHasMonthlyData).toBe(true);
    expect(fallbackDetail.benchmark.beta).toBe(1);
    expect(fallbackDetail.benchmark.alphaBps).toBe(0);
  });

  it("permite resolver benchmarkOptions independientes del subconjunto filtrado instruments en buildComparisonAnalytics", () => {
    const benchReturns = [
      200, 150, 100, -1200, 500, 900, 100, 120, -80, 150, 130, 110,
    ];
    const altReturns = benchReturns.map((r) => Math.round(r * 1.1));
    const fundReturns = benchReturns.map((r) => r + 20);

    const withDefaultBench = QuantitativeAnalyticsFacade.buildComparisonAnalytics({
      instruments: [FUND_REF],
      benchmarkOptions: [BENCH_REF, ALT_BENCH_REF, FUND_REF],
      monthlyReturns: [
        ...makeMonthlyRows(BENCH_ID, 2024, 1, benchReturns),
        ...makeMonthlyRows(ALT_BENCH_ID, 2024, 1, altReturns),
        ...makeMonthlyRows(FUND_ID, 2024, 1, fundReturns),
      ],
      riskFreeRateBps: 200,
    });

    const parsedDefault =
      QuantitativeComparisonAnalyticsResponseSchema.parse(withDefaultBench);
    expect(parsedDefault.rows.map((r) => r.instrument.id)).toEqual([FUND_ID]);
    expect(parsedDefault.correlationMatrix.instrumentIds).toEqual([FUND_ID]);
    expect(parsedDefault.benchmarkInstrumentId).toBe(BENCH_ID);
    expect(parsedDefault.benchmarkHasMonthlyData).toBe(true);
    expect(parsedDefault.benchmarkOptions.map((o) => o.id)).toContain(BENCH_ID);
    expect(parsedDefault.rows[0]?.benchmark.beta).toBe(1);
    expect(parsedDefault.crisisEpisodes).toHaveLength(1);

    const withExplicitBench =
      QuantitativeAnalyticsFacade.buildComparisonAnalytics({
        instruments: [FUND_REF],
        benchmarkOptions: [BENCH_REF, ALT_BENCH_REF, FUND_REF],
        benchmarkId: ALT_BENCH_ID,
        monthlyReturns: [
          ...makeMonthlyRows(BENCH_ID, 2024, 1, benchReturns),
          ...makeMonthlyRows(ALT_BENCH_ID, 2024, 1, altReturns),
          ...makeMonthlyRows(FUND_ID, 2024, 1, fundReturns),
        ],
        riskFreeRateBps: 200,
      });

    expect(withExplicitBench.rows.map((r) => r.instrument.id)).toEqual([
      FUND_ID,
    ]);
    expect(withExplicitBench.benchmarkInstrumentId).toBe(ALT_BENCH_ID);
    expect(withExplicitBench.benchmarkName).toBe("S&P 500 EUR");
    expect(withExplicitBench.benchmarkHasMonthlyData).toBe(true);
    expect(withExplicitBench.rows[0]?.benchmark.beta).not.toBeNull();
  });
});
