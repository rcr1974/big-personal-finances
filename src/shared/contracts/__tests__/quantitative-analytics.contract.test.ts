import { describe, expect, it } from "vitest";
import { MarketRegimeSchema } from "../enums.contract";
import {
  CRISIS_DRAWDOWN_THRESHOLD_BPS,
  DEFAULT_RISK_FREE_RATE_BPS,
  MIN_ANALYTICS_MONTHS,
  MonthlySeriesPointSchema,
  QuantitativeAnalyticsQuerySchema,
  QuantitativeComparisonAnalyticsResponseSchema,
  QuantitativeDetailAnalyticsResponseSchema,
  RiskFreeRateBpsSchema,
  WatchlistQuantitativeAnalyticsQuerySchema,
} from "../quantitative-analytics.contract";

const VALID_UUID_A = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_B = "22222222-2222-4222-8222-222222222222";

describe("quantitative-analytics.contract", () => {
  it("expone las constantes de dominio esperadas y el enum MarketRegime", () => {
    expect(DEFAULT_RISK_FREE_RATE_BPS).toBe(200);
    expect(MIN_ANALYTICS_MONTHS).toBe(12);
    expect(CRISIS_DRAWDOWN_THRESHOLD_BPS).toBe(-1000);
    expect(MarketRegimeSchema.parse("growth")).toBe("growth");
    expect(MarketRegimeSchema.parse("crisis")).toBe("crisis");
    expect(MarketRegimeSchema.parse("recovery")).toBe("recovery");
    expect(MarketRegimeSchema.safeParse("crash").success).toBe(false);
  });

  it("valida RiskFreeRateBpsSchema en [0..2000] con coerción entera", () => {
    expect(RiskFreeRateBpsSchema.parse("0")).toBe(0);
    expect(RiskFreeRateBpsSchema.parse("200")).toBe(200);
    expect(RiskFreeRateBpsSchema.parse(2000)).toBe(2000);
    expect(RiskFreeRateBpsSchema.safeParse(-1).success).toBe(false);
    expect(RiskFreeRateBpsSchema.safeParse(2001).success).toBe(false);
    expect(RiskFreeRateBpsSchema.safeParse(200.5).success).toBe(false);
  });

  it("aplica valores por defecto y valida fromYear <= toYear en QuantitativeAnalyticsQuerySchema", () => {
    const parsedDefault = QuantitativeAnalyticsQuerySchema.parse({});
    expect(parsedDefault).toEqual({
      fromYear: undefined,
      toYear: undefined,
      benchmarkId: undefined,
      riskFreeRateBps: 200,
    });

    const parsedValid = QuantitativeAnalyticsQuerySchema.parse({
      fromYear: "2020",
      toYear: "2025",
      benchmarkId: VALID_UUID_A,
      riskFreeRateBps: "300",
    });
    expect(parsedValid).toEqual({
      fromYear: 2020,
      toYear: 2025,
      benchmarkId: VALID_UUID_A,
      riskFreeRateBps: 300,
    });

    const invalidRange = QuantitativeAnalyticsQuerySchema.safeParse({
      fromYear: 2025,
      toYear: 2020,
    });
    expect(invalidRange.success).toBe(false);

    const invalidBenchmark = QuantitativeAnalyticsQuerySchema.safeParse({
      benchmarkId: "not-a-uuid",
    });
    expect(invalidBenchmark.success).toBe(false);
  });

  it("valida WatchlistQuantitativeAnalyticsQuerySchema con filtros adicionales", () => {
    const parsed = WatchlistQuantitativeAnalyticsQuerySchema.parse({
      fromYear: "2021",
      toYear: "2025",
      type: "etf",
      tag: "  global  ",
      portfolioFilter: "in_portfolio",
    });

    expect(parsed.fromYear).toBe(2021);
    expect(parsed.toYear).toBe(2025);
    expect(parsed.type).toBe("etf");
    expect(parsed.tag).toBe("global");
    expect(parsed.portfolioFilter).toBe("in_portfolio");
    expect(parsed.riskFreeRateBps).toBe(200);
  });

  it("acepta base100 = 0 en MonthlySeriesPointSchema ante pérdida total -100%", () => {
    const wipeout = MonthlySeriesPointSchema.safeParse({
      yearMonth: "2024-03",
      base100: 0,
      drawdownBps: -10000,
    });
    expect(wipeout.success).toBe(true);

    const negativeBase = MonthlySeriesPointSchema.safeParse({
      yearMonth: "2024-03",
      base100: -1,
      drawdownBps: -10000,
    });
    expect(negativeBase.success).toBe(false);
  });

  it("valida DTOs completos de comparación y detalle cuantitativo", () => {
    const instrument = {
      id: VALID_UUID_A,
      name: "MSCI World EUR",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "index" as const,
      isBenchmark: true,
    };

    const emptyDrawdown = {
      maxDrawdownBps: null,
      peakMonth: null,
      troughMonth: null,
      recoveryMonth: null,
      monthsToRecovery: null,
      totalDurationMonths: null,
      monthsSinceTrough: null,
      isRecovered: null,
    };

    const risk = {
      monthsCount: 0,
      hasSufficientMonthlyData: false,
      hasMonthlyGaps: false,
      cagrBps: null,
      volatilityBps: null,
      sharpeRatio: null,
      sortinoRatio: null,
      calmarRatio: null,
      drawdown: emptyDrawdown,
    };

    const benchmark = {
      commonMonthsCount: 0,
      beta: null,
      alphaBps: null,
      rSquaredBps: null,
      upsideCaptureBps: null,
      downsideCaptureBps: null,
      upMonthsCount: 0,
      downMonthsCount: 0,
    };

    const emptyRolling3y = {
      windowMonths: 36 as const,
      windowsCount: 0,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: [],
    };

    const emptyRolling5y = {
      windowMonths: 60 as const,
      windowsCount: 0,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: [],
    };

    const comparison = QuantitativeComparisonAnalyticsResponseSchema.parse({
      benchmarkInstrumentId: VALID_UUID_A,
      benchmarkName: "MSCI World EUR",
      benchmarkHasMonthlyData: false,
      benchmarkOptions: [instrument],
      riskFreeRateBps: 200,
      fromMonth: null,
      toMonth: null,
      monthsTimeline: [],
      regimeBands: [],
      crisisEpisodes: [],
      rows: [
        {
          instrument,
          risk,
          benchmark,
          monthlySeries: [],
          rolling3y: emptyRolling3y,
          rolling5y: emptyRolling5y,
        },
      ],
      correlationMatrix: {
        instrumentIds: [VALID_UUID_A, VALID_UUID_B],
        cells: [
          {
            rowInstrumentId: VALID_UUID_A,
            colInstrumentId: VALID_UUID_A,
            correlation: null,
            commonMonthsCount: 0,
            isLowSample: true,
          },
        ],
      },
    });
    expect(comparison.rows).toHaveLength(1);

    const detail = QuantitativeDetailAnalyticsResponseSchema.parse({
      instrument,
      benchmarkInstrumentId: VALID_UUID_A,
      benchmarkName: "MSCI World EUR",
      benchmarkHasMonthlyData: false,
      benchmarkOptions: [instrument],
      riskFreeRateBps: 200,
      fromMonth: null,
      toMonth: null,
      monthsTimeline: [],
      regimeBands: [],
      crisisEpisodes: [],
      risk,
      benchmark,
      instrumentSeries: [],
      benchmarkSeries: [],
      rolling3y: emptyRolling3y,
      rolling5y: emptyRolling5y,
    });
    expect(detail.instrument.id).toBe(VALID_UUID_A);
  });
});
