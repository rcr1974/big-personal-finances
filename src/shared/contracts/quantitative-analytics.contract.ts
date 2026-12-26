import { z } from "zod";
import { YearMonthSchema } from "./common.contract";
import {
  InstrumentTypeSchema,
  MarketRegimeSchema,
  WatchlistPortfolioFilterSchema,
} from "./enums.contract";
import { AnalysisYearSchema, ReturnBpsSchema } from "./instruments.contract";

export const DEFAULT_RISK_FREE_RATE_BPS = 200; // 2,00% anual
export const MIN_ANALYTICS_MONTHS = 12;
export const CRISIS_DRAWDOWN_THRESHOLD_BPS = -1000; // -10,00%

export const RiskFreeRateBpsSchema = z.coerce
  .number()
  .int("La tasa libre de riesgo debe ser un entero en bps")
  .min(0, "Mínimo 0,00%")
  .max(2000, "Máximo 20,00%");

export const QuantitativeAnalyticsQuerySchema = z
  .object({
    fromYear: z.coerce.number().int().pipe(AnalysisYearSchema).optional(),
    toYear: z.coerce.number().int().pipe(AnalysisYearSchema).optional(),
    benchmarkId: z
      .string()
      .uuid("Identificador de benchmark no válido")
      .optional(),
    riskFreeRateBps: RiskFreeRateBpsSchema.default(DEFAULT_RISK_FREE_RATE_BPS),
  })
  .refine(
    (data) =>
      data.fromYear === undefined ||
      data.toYear === undefined ||
      data.fromYear <= data.toYear,
    {
      message: "El año inicial no puede ser mayor que el final",
      path: ["fromYear"],
    },
  );

export type QuantitativeAnalyticsQuery = z.infer<
  typeof QuantitativeAnalyticsQuerySchema
>;

export const WatchlistQuantitativeAnalyticsQuerySchema =
  QuantitativeAnalyticsQuerySchema.and(
    z.object({
      type: InstrumentTypeSchema.optional(),
      tag: z.string().trim().min(1).max(40).optional(),
      portfolioFilter: WatchlistPortfolioFilterSchema.optional(),
    }),
  );

export type WatchlistQuantitativeAnalyticsQuery = z.infer<
  typeof WatchlistQuantitativeAnalyticsQuerySchema
>;

export const QuantitativeInstrumentRefSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  isinOrTicker: z.string().nullable(),
  yahooTicker: z.string().nullable(),
  type: InstrumentTypeSchema,
  isBenchmark: z.boolean(),
});

export type QuantitativeInstrumentRefDto = z.infer<
  typeof QuantitativeInstrumentRefSchema
>;

export const DrawdownSummarySchema = z.object({
  maxDrawdownBps: z.number().int().max(0).nullable(),
  peakMonth: YearMonthSchema.nullable(),
  troughMonth: YearMonthSchema.nullable(),
  recoveryMonth: YearMonthSchema.nullable(),
  monthsToRecovery: z.number().int().min(0).nullable(),
  totalDurationMonths: z.number().int().min(0).nullable(),
  monthsSinceTrough: z.number().int().min(0).nullable(),
  isRecovered: z.boolean().nullable(),
});

export type DrawdownSummaryDto = z.infer<typeof DrawdownSummarySchema>;

export const RiskMetricsSchema = z.object({
  monthsCount: z.number().int().min(0),
  hasSufficientMonthlyData: z.boolean(),
  hasMonthlyGaps: z.boolean(),
  cagrBps: ReturnBpsSchema.nullable(),
  volatilityBps: z.number().int().min(0).nullable(),
  sharpeRatio: z.number().nullable(),
  sortinoRatio: z.number().nullable(),
  calmarRatio: z.number().nullable(),
  drawdown: DrawdownSummarySchema,
});

export type RiskMetricsDto = z.infer<typeof RiskMetricsSchema>;

export const BenchmarkMetricsSchema = z.object({
  commonMonthsCount: z.number().int().min(0),
  beta: z.number().nullable(),
  alphaBps: ReturnBpsSchema.nullable(),
  rSquaredBps: z.number().int().min(0).max(10000).nullable(),
  upsideCaptureBps: z.number().int().nullable(),
  downsideCaptureBps: z.number().int().nullable(),
  upMonthsCount: z.number().int().min(0),
  downMonthsCount: z.number().int().min(0),
});

export type BenchmarkMetricsDto = z.infer<typeof BenchmarkMetricsSchema>;

export const RollingWindowExtremeSchema = z.object({
  endMonth: YearMonthSchema,
  cagrBps: ReturnBpsSchema,
});

export type RollingWindowExtremeDto = z.infer<
  typeof RollingWindowExtremeSchema
>;

export const RollingReturnPointSchema = z.object({
  endMonth: YearMonthSchema,
  cagrBps: ReturnBpsSchema,
});

export type RollingReturnPointDto = z.infer<typeof RollingReturnPointSchema>;

export const RollingReturnSummarySchema = z.object({
  windowMonths: z.union([z.literal(36), z.literal(60)]),
  windowsCount: z.number().int().min(0),
  worst: RollingWindowExtremeSchema.nullable(),
  medianBps: ReturnBpsSchema.nullable(),
  best: RollingWindowExtremeSchema.nullable(),
  positiveWindowsRatio: z.number().min(0).max(1).nullable(),
  points: z.array(RollingReturnPointSchema),
});

export type RollingReturnSummaryDto = z.infer<
  typeof RollingReturnSummarySchema
>;

export const MonthlySeriesPointSchema = z.object({
  yearMonth: YearMonthSchema,
  base100: z.number().nonnegative(),
  drawdownBps: z.number().int().max(0),
});

export type MonthlySeriesPointDto = z.infer<typeof MonthlySeriesPointSchema>;

export const RegimeBandSchema = z.object({
  regime: MarketRegimeSchema,
  fromMonth: YearMonthSchema,
  toMonth: YearMonthSchema,
});

export type RegimeBandDto = z.infer<typeof RegimeBandSchema>;

export const CrisisEpisodeInstrumentResultSchema = z.object({
  instrumentId: z.string().uuid(),
  drawdownBps: z.number().int().nullable(),
  diffVsBenchmarkBps: z.number().int().nullable(),
});

export type CrisisEpisodeInstrumentResultDto = z.infer<
  typeof CrisisEpisodeInstrumentResultSchema
>;

export const CrisisEpisodeSchema = z.object({
  id: z.string().min(1),
  peakMonth: YearMonthSchema,
  troughMonth: YearMonthSchema,
  recoveryMonth: YearMonthSchema.nullable(),
  isRecovered: z.boolean(),
  totalDurationMonths: z.number().int().min(1).nullable(),
  benchmarkDrawdownBps: z.number().int().max(0),
  instrumentResults: z.array(CrisisEpisodeInstrumentResultSchema),
});

export type CrisisEpisodeDto = z.infer<typeof CrisisEpisodeSchema>;

export const CorrelationCellSchema = z.object({
  rowInstrumentId: z.string().uuid(),
  colInstrumentId: z.string().uuid(),
  correlation: z.number().min(-1).max(1).nullable(),
  commonMonthsCount: z.number().int().min(0),
  isLowSample: z.boolean(),
});

export type CorrelationCellDto = z.infer<typeof CorrelationCellSchema>;

export const CorrelationMatrixSchema = z.object({
  instrumentIds: z.array(z.string().uuid()),
  cells: z.array(CorrelationCellSchema),
});

export type CorrelationMatrixDto = z.infer<typeof CorrelationMatrixSchema>;

export const InstrumentQuantitativeRowSchema = z.object({
  instrument: QuantitativeInstrumentRefSchema,
  risk: RiskMetricsSchema,
  benchmark: BenchmarkMetricsSchema,
  monthlySeries: z.array(MonthlySeriesPointSchema),
  rolling3y: RollingReturnSummarySchema,
  rolling5y: RollingReturnSummarySchema,
});

export type InstrumentQuantitativeRowDto = z.infer<
  typeof InstrumentQuantitativeRowSchema
>;

export const QuantitativeComparisonAnalyticsResponseSchema = z.object({
  benchmarkInstrumentId: z.string().uuid().nullable(),
  benchmarkName: z.string().nullable(),
  benchmarkHasMonthlyData: z.boolean(),
  benchmarkOptions: z.array(QuantitativeInstrumentRefSchema),
  riskFreeRateBps: z.number().int().min(0).max(2000),
  fromMonth: YearMonthSchema.nullable(),
  toMonth: YearMonthSchema.nullable(),
  monthsTimeline: z.array(YearMonthSchema),
  regimeBands: z.array(RegimeBandSchema),
  crisisEpisodes: z.array(CrisisEpisodeSchema),
  rows: z.array(InstrumentQuantitativeRowSchema),
  correlationMatrix: CorrelationMatrixSchema,
});

export type QuantitativeComparisonAnalyticsResponseDto = z.infer<
  typeof QuantitativeComparisonAnalyticsResponseSchema
>;

export const QuantitativeDetailAnalyticsResponseSchema = z.object({
  instrument: QuantitativeInstrumentRefSchema,
  benchmarkInstrumentId: z.string().uuid().nullable(),
  benchmarkName: z.string().nullable(),
  benchmarkHasMonthlyData: z.boolean(),
  benchmarkOptions: z.array(QuantitativeInstrumentRefSchema),
  riskFreeRateBps: z.number().int().min(0).max(2000),
  fromMonth: YearMonthSchema.nullable(),
  toMonth: YearMonthSchema.nullable(),
  monthsTimeline: z.array(YearMonthSchema),
  regimeBands: z.array(RegimeBandSchema),
  crisisEpisodes: z.array(CrisisEpisodeSchema),
  risk: RiskMetricsSchema,
  benchmark: BenchmarkMetricsSchema,
  instrumentSeries: z.array(MonthlySeriesPointSchema),
  benchmarkSeries: z.array(MonthlySeriesPointSchema),
  rolling3y: RollingReturnSummarySchema,
  rolling5y: RollingReturnSummarySchema,
});

export type QuantitativeDetailAnalyticsResponseDto = z.infer<
  typeof QuantitativeDetailAnalyticsResponseSchema
>;
