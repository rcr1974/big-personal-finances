import { z } from "zod";
import {
  IsoDateSchema,
  OptionalYahooTickerInputSchema,
  YAHOO_TICKER_REGEX,
  YahooTickerSchema,
  YearMonthSchema,
} from "./common.contract";
import {
  MarketDataGranularitySchema,
  MarketDataPreviewRowStatusSchema,
  MarketDataScopeSchema,
  ReturnSourceSchema,
} from "./enums.contract";
import {
  AnalysisYearSchema,
  ClosePriceTextSchema,
  ReturnBpsSchema,
} from "./instruments.contract";

export {
  YAHOO_TICKER_REGEX,
  YahooTickerSchema,
  OptionalYahooTickerInputSchema,
};

export {
  YAHOO_SEARCH_FORBIDDEN_REGEX,
  YahooSearchQuerySchema,
  YahooSymbolCandidateSchema,
  SearchYahooSymbolsResponseSchema,
  type YahooSearchQueryInput,
  type ParsedYahooSearchQuery,
  type YahooSymbolCandidateDto,
  type SearchYahooSymbolsResponseDto,
} from "./market-data-search.contract";

export const YahooSymbolMetaSchema = z.object({
  symbol: z.string().min(1).max(32),
  shortName: z.string().max(120).nullable(),
  exchangeName: z.string().max(40).nullable(),
  currency: z.string().max(12).nullable(),
  isNonEurCurrency: z.boolean(),
});

export type YahooSymbolMetaDto = z.infer<typeof YahooSymbolMetaSchema>;

function countInclusiveMonths(fromMonth: string, toMonth: string): number {
  const fromYear = Number.parseInt(fromMonth.slice(0, 4), 10);
  const fromM = Number.parseInt(fromMonth.slice(5, 7), 10);
  const toYear = Number.parseInt(toMonth.slice(0, 4), 10);
  const toM = Number.parseInt(toMonth.slice(5, 7), 10);
  return (toYear - fromYear) * 12 + (toM - fromM) + 1;
}

export const PreviewYahooRangeInputSchema = z.discriminatedUnion("granularity", [
  z
    .object({
      scope: MarketDataScopeSchema,
      instrumentId: z.string().uuid("Identificador de instrumento no válido"),
      yahooTicker: YahooTickerSchema,
      granularity: z.literal("monthly"),
      fromMonth: YearMonthSchema,
      toMonth: YearMonthSchema,
    })
    .refine((data) => data.fromMonth <= data.toMonth, {
      message: "El mes inicial no puede ser posterior al mes final",
      path: ["fromMonth"],
    })
    .refine(
      (data) => countInclusiveMonths(data.fromMonth, data.toMonth) <= 600,
      {
        message: "El rango máximo por consulta mensual es de 600 meses (50 años)",
        path: ["toMonth"],
      },
    ),
  z
    .object({
      scope: MarketDataScopeSchema,
      instrumentId: z.string().uuid("Identificador de instrumento no válido"),
      yahooTicker: YahooTickerSchema,
      granularity: z.literal("annual"),
      fromYear: AnalysisYearSchema,
      toYear: AnalysisYearSchema,
    })
    .refine((data) => data.fromYear <= data.toYear, {
      message: "El año inicial no puede ser posterior al año final",
      path: ["fromYear"],
    })
    .refine((data) => data.toYear - data.fromYear + 1 <= 50, {
      message: "El rango máximo por consulta es de 50 años",
      path: ["toYear"],
    }),
]);

export type PreviewYahooRangeInput = z.input<typeof PreviewYahooRangeInputSchema>;
export type ParsedPreviewYahooRangeInput = z.output<
  typeof PreviewYahooRangeInputSchema
>;

export const YahooRangePreviewRowSchema = z.object({
  period: z.string().min(4),
  lastTradingDate: IsoDateSchema.nullable(),
  closePrice: ClosePriceTextSchema.nullable(),
  returnBps: ReturnBpsSchema.nullable(),
  isPartialPeriod: z.boolean(),
  status: MarketDataPreviewRowStatusSchema,
  hasConflict: z.boolean(),
  existingClosePrice: ClosePriceTextSchema.nullable(),
  existingReturnBps: ReturnBpsSchema.nullable(),
  existingSource: ReturnSourceSchema.nullable(),
  defaultSelected: z.boolean(),
  selectable: z.boolean(),
  message: z.string().nullable(),
});

export type YahooRangePreviewRowDto = z.infer<typeof YahooRangePreviewRowSchema>;

export const PreviewYahooRangeResponseSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid(),
  instrumentName: z.string().min(1),
  granularity: MarketDataGranularitySchema,
  meta: YahooSymbolMetaSchema,
  warnings: z.array(z.string()),
  totalCount: z.number().int().min(0),
  newCount: z.number().int().min(0),
  conflictCount: z.number().int().min(0),
  partialCount: z.number().int().min(0),
  rows: z.array(YahooRangePreviewRowSchema),
});

export type PreviewYahooRangeResponseDto = z.infer<
  typeof PreviewYahooRangeResponseSchema
>;

export const ApplyYahooRangeInputSchema = z.discriminatedUnion("granularity", [
  z.object({
    scope: MarketDataScopeSchema,
    instrumentId: z.string().uuid("Identificador de instrumento no válido"),
    yahooTicker: YahooTickerSchema,
    saveYahooTicker: z.boolean().default(true),
    granularity: z.literal("monthly"),
    replaceAll: z.boolean().default(false),
    entries: z
      .array(
        z
          .object({
            yearMonth: YearMonthSchema,
            closePrice: ClosePriceTextSchema.nullable(),
            returnBps: ReturnBpsSchema.nullable(),
          })
          .refine(
            (item) => item.closePrice !== null || item.returnBps !== null,
            "Cada mes debe incluir precio de cierre o variación (%)",
          ),
      )
      .min(1, "Selecciona al menos un registro para integrar")
      .max(600),
  }),
  z.object({
    scope: MarketDataScopeSchema,
    instrumentId: z.string().uuid("Identificador de instrumento no válido"),
    yahooTicker: YahooTickerSchema,
    saveYahooTicker: z.boolean().default(true),
    granularity: z.literal("annual"),
    replaceAll: z.boolean().default(false),
    entries: z
      .array(
        z.object({
          year: AnalysisYearSchema,
          returnBps: ReturnBpsSchema,
        }),
      )
      .min(1, "Selecciona al menos un año para integrar")
      .max(50),
  }),
]);

export type ApplyYahooRangeInput = z.input<typeof ApplyYahooRangeInputSchema>;
export type ParsedApplyYahooRangeInput = z.output<
  typeof ApplyYahooRangeInputSchema
>;

export const ApplyYahooRangeResponseSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid(),
  granularity: MarketDataGranularitySchema,
  importedCount: z.number().int().min(0),
  overwrittenCount: z.number().int().min(0),
  tickerSaved: z.boolean(),
});

export type ApplyYahooRangeResponseDto = z.infer<
  typeof ApplyYahooRangeResponseSchema
>;

export const PreviewYahooMonthlyBatchItemInputSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid("Identificador de instrumento no válido"),
  yahooTicker: YahooTickerSchema,
});

export const PreviewYahooMonthlyBatchInputSchema = z.object({
  yearMonth: YearMonthSchema,
  items: z
    .array(PreviewYahooMonthlyBatchItemInputSchema)
    .min(1, "Selecciona al menos un instrumento con ticker para consultar")
    .max(50, "Máximo 50 instrumentos por consulta en lote"),
});

export type PreviewYahooMonthlyBatchInput = z.input<
  typeof PreviewYahooMonthlyBatchInputSchema
>;
export type ParsedPreviewYahooMonthlyBatchInput = z.output<
  typeof PreviewYahooMonthlyBatchInputSchema
>;

export const YahooMonthlyBatchPreviewRowSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid(),
  instrumentName: z.string().min(1),
  instrumentIsin: z.string().nullable(),
  yahooTicker: z.string().min(1),
  tickerChanged: z.boolean(),
  yearMonth: YearMonthSchema,
  lastTradingDate: IsoDateSchema.nullable(),
  closePrice: ClosePriceTextSchema.nullable(),
  returnBps: ReturnBpsSchema.nullable(),
  currency: z.string().max(12).nullable(),
  isNonEurCurrency: z.boolean(),
  isPartialPeriod: z.boolean(),
  status: MarketDataPreviewRowStatusSchema,
  hasConflict: z.boolean(),
  existingClosePrice: ClosePriceTextSchema.nullable(),
  existingReturnBps: ReturnBpsSchema.nullable(),
  existingSource: ReturnSourceSchema.nullable(),
  defaultSelected: z.boolean(),
  selectable: z.boolean(),
  errorMessage: z.string().nullable(),
});

export type YahooMonthlyBatchPreviewRowDto = z.infer<
  typeof YahooMonthlyBatchPreviewRowSchema
>;

export const PreviewYahooMonthlyBatchResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  isPartialPeriod: z.boolean(),
  nonEurCount: z.number().int().min(0),
  newCount: z.number().int().min(0),
  conflictCount: z.number().int().min(0),
  errorCount: z.number().int().min(0),
  rows: z.array(YahooMonthlyBatchPreviewRowSchema),
});

export type PreviewYahooMonthlyBatchResponseDto = z.infer<
  typeof PreviewYahooMonthlyBatchResponseSchema
>;

export const ApplyYahooMonthlyBatchItemInputSchema = z
  .object({
    scope: MarketDataScopeSchema,
    instrumentId: z.string().uuid("Identificador de instrumento no válido"),
    yahooTicker: YahooTickerSchema,
    closePrice: ClosePriceTextSchema.nullable(),
    returnBps: ReturnBpsSchema.nullable(),
  })
  .refine(
    (item) => item.closePrice !== null || item.returnBps !== null,
    "Cada registro debe incluir precio de cierre o variación (%)",
  );

export const ApplyYahooMonthlyBatchInputSchema = z.object({
  yearMonth: YearMonthSchema,
  saveYahooTickers: z.boolean().default(true),
  items: z
    .array(ApplyYahooMonthlyBatchItemInputSchema)
    .min(1, "Selecciona al menos un instrumento para integrar")
    .max(50, "Máximo 50 instrumentos por operación"),
});

export type ApplyYahooMonthlyBatchInput = z.input<
  typeof ApplyYahooMonthlyBatchInputSchema
>;
export type ParsedApplyYahooMonthlyBatchInput = z.output<
  typeof ApplyYahooMonthlyBatchInputSchema
>;

export const ApplyYahooMonthlyBatchResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  analysisImportedCount: z.number().int().min(0),
  watchlistImportedCount: z.number().int().min(0),
  overwrittenCount: z.number().int().min(0),
  tickersSavedCount: z.number().int().min(0),
});

export type ApplyYahooMonthlyBatchResponseDto = z.infer<
  typeof ApplyYahooMonthlyBatchResponseSchema
>;
