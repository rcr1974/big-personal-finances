import { z } from "zod";
import { IsoDateSchema, YahooTickerSchema } from "./common.contract";
import { MarketDataScopeSchema } from "./enums.contract";
import {
  AnalysisYearSchema,
  ClosePriceTextSchema,
  ReturnBpsSchema,
} from "./instruments.contract";

export const DividendEventSchema = z.object({
  date: IsoDateSchema,
  amount: ClosePriceTextSchema,
});

export type DividendEvent = z.infer<typeof DividendEventSchema>;

export const SplitEventSchema = z.object({
  date: IsoDateSchema,
  numerator: z.number().finite().min(0.0001).max(1_000_000),
  denominator: z.number().finite().min(0.0001).max(1_000_000),
  splitRatio: z.string().trim().min(1).max(32),
});

export type SplitEvent = z.infer<typeof SplitEventSchema>;

export const AnnualDividendRowSchema = z.object({
  year: AnalysisYearSchema,
  isCurrentPartialYear: z.boolean(),
  paymentsCount: z.number().int().min(1),
  totalAmountText: ClosePriceTextSchema,
  yoyChangeBps: ReturnBpsSchema.nullable(),
  payments: z.array(DividendEventSchema),
});

export type AnnualDividendRowDto = z.infer<typeof AnnualDividendRowSchema>;

export const DividendLastFullYearSummarySchema = z.object({
  year: AnalysisYearSchema,
  totalAmountText: ClosePriceTextSchema,
  paymentsCount: z.number().int().min(1),
  yoyChangeBps: ReturnBpsSchema.nullable(),
});

export const DividendSummaryKpisSchema = z.object({
  lastFullYear: DividendLastFullYearSummarySchema.nullable(),
  cagr5yBps: ReturnBpsSchema.nullable(),
  cagrFromYear: AnalysisYearSchema.nullable(),
  cagrToYear: AnalysisYearSchema.nullable(),
  totalPaymentsCount: z.number().int().min(0),
  splitsCount: z.number().int().min(0),
  firstEventYear: AnalysisYearSchema.nullable(),
});

export type DividendSummaryKpisDto = z.infer<typeof DividendSummaryKpisSchema>;

export const GetInstrumentDividendsResponseSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid(),
  instrumentName: z.string().min(1),
  yahooTicker: z.string().max(24).nullable(),
  hasSnapshot: z.boolean(),
  fetchedAt: z.string().datetime().nullable(),
  fromDate: IsoDateSchema.nullable(),
  toDate: IsoDateSchema.nullable(),
  currency: z.string().max(12).nullable(),
  isNonEurCurrency: z.boolean(),
  summary: DividendSummaryKpisSchema,
  annualRows: z.array(AnnualDividendRowSchema),
  splits: z.array(SplitEventSchema),
});

export type GetInstrumentDividendsResponseDto = z.infer<
  typeof GetInstrumentDividendsResponseSchema
>;

export const RefreshInstrumentDividendsInputSchema = z
  .object({
    scope: MarketDataScopeSchema,
    instrumentId: z.string().uuid("Identificador de instrumento no válido"),
    yahooTicker: YahooTickerSchema,
    saveYahooTicker: z.boolean().default(true),
    fromDate: IsoDateSchema.optional(),
    toDate: IsoDateSchema.optional(),
  })
  .refine(
    (data) =>
      data.fromDate === undefined ||
      data.toDate === undefined ||
      data.fromDate <= data.toDate,
    {
      message: "La fecha inicial no puede ser posterior a la fecha final",
      path: ["fromDate"],
    },
  );

export type RefreshInstrumentDividendsInput = z.input<
  typeof RefreshInstrumentDividendsInputSchema
>;
export type ParsedRefreshInstrumentDividendsInput = z.output<
  typeof RefreshInstrumentDividendsInputSchema
>;
