import { z } from "zod";
import { YahooTickerSchema } from "./common.contract";
import {
  MarketDataScopeSchema,
  XRayBlockSourceSchema,
  XRayCompositionOriginSchema,
  XRayCoverageStatusSchema,
  XRayHoldingSourceSchema,
  XRayOverlapModeSchema,
  XRayPairOverlapLevelSchema,
  XRaySectorSchema,
  XRaySnapshotScopeSchema,
} from "./enums.contract";
import { NonNegativeCentsSchema } from "./vehicles.contract";

export const MAX_XRAY_HOLDINGS = 50;
export const MAX_XRAY_OVERLAP_COMBINED_HOLDINGS = 50;
export const MAX_XRAY_PASTE_LINES = 100;

const NullableAllocationBpsSchema = z
  .number()
  .int()
  .min(0)
  .max(10000)
  .nullable();

const NullableValuationHundredthsSchema = z
  .number()
  .int()
  .min(0)
  .nullable();

export const XRayHoldingSchema = z.object({
  symbol: z.string().trim().min(1).max(24).nullable(),
  name: z.string().trim().min(1).max(120),
  weightBps: z.number().int().min(1).max(10000),
  source: XRayHoldingSourceSchema.default("yahoo"),
  yahooWeightBps: z.number().int().min(1).max(10000).nullable().default(null),
});

export type XRayHoldingInput = z.input<typeof XRayHoldingSchema>;
export type XRayHolding = z.output<typeof XRayHoldingSchema>;

export const XRaySectorWeightSchema = z.object({
  sector: XRaySectorSchema,
  weightBps: z.number().int().min(1).max(10000),
});

export type XRaySectorWeight = z.infer<typeof XRaySectorWeightSchema>;

export const XRayAssetAllocationSchema = z.object({
  stockBps: NullableAllocationBpsSchema,
  bondBps: NullableAllocationBpsSchema,
  cashBps: NullableAllocationBpsSchema,
  otherBps: NullableAllocationBpsSchema,
});

export type XRayAssetAllocationDto = z.infer<typeof XRayAssetAllocationSchema>;

export const XRayValuationMetricsSchema = z.object({
  peHundredths: NullableValuationHundredthsSchema,
  pbHundredths: NullableValuationHundredthsSchema,
  peCategoryHundredths: NullableValuationHundredthsSchema,
  pbCategoryHundredths: NullableValuationHundredthsSchema,
});

export type XRayValuationMetricsDto = z.infer<
  typeof XRayValuationMetricsSchema
>;

export const InstrumentXRaySnapshotDtoSchema = z.object({
  id: z.string().uuid(),
  scope: XRaySnapshotScopeSchema,
  instrumentId: z.string().uuid(),
  targetId: z.string().uuid(),
  yahooTicker: z.string().min(1).max(24).nullable(),
  coverageStatus: XRayCoverageStatusSchema,
  assetAllocation: XRayAssetAllocationSchema,
  assetAllocationSource: XRayBlockSourceSchema,
  valuation: XRayValuationMetricsSchema,
  topHoldings: z.array(XRayHoldingSchema).max(MAX_XRAY_HOLDINGS),
  sectorWeights: z.array(XRaySectorWeightSchema).max(11),
  sectorWeightsSource: XRayBlockSourceSchema,
  compositionOrigin: XRayCompositionOriginSchema,
  totalHoldingsWeightBps: z.number().int().min(0),
  hasWeightOverflow: z.boolean(),
  fetchedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});

export type InstrumentXRaySnapshotDto = z.infer<
  typeof InstrumentXRaySnapshotDtoSchema
>;

export const GetInstrumentXRayResponseSchema = z.object({
  scope: XRaySnapshotScopeSchema,
  instrumentId: z.string().uuid(),
  instrumentName: z.string().min(1),
  yahooTicker: z.string().max(24).nullable(),
  snapshot: InstrumentXRaySnapshotDtoSchema.nullable(),
});

export type GetInstrumentXRayResponseDto = z.infer<
  typeof GetInstrumentXRayResponseSchema
>;

export const SaveManualXRayHoldingInputSchema = z.object({
  symbol: z
    .string()
    .trim()
    .max(24)
    .nullable()
    .optional()
    .transform((value) => {
      if (value === undefined || value === null || value.length === 0) {
        return null;
      }
      return value.toUpperCase();
    }),
  name: z.string().trim().min(1).max(120),
  weightBps: z.number().int().min(1).max(10000),
  source: XRayHoldingSourceSchema.default("manual"),
  yahooWeightBps: z
    .number()
    .int()
    .min(1)
    .max(10000)
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

export type SaveManualXRayHoldingInput = z.input<
  typeof SaveManualXRayHoldingInputSchema
>;
export type ParsedSaveManualXRayHoldingInput = z.output<
  typeof SaveManualXRayHoldingInputSchema
>;

export const SaveManualXRayCompositionInputSchema = z.object({
  topHoldings: z
    .array(SaveManualXRayHoldingInputSchema)
    .max(MAX_XRAY_HOLDINGS),
  assetAllocation: XRayAssetAllocationSchema.nullable().optional(),
  assetAllocationSource: XRayBlockSourceSchema.optional(),
  sectorWeights: z.array(XRaySectorWeightSchema).max(11).optional(),
  sectorWeightsSource: XRayBlockSourceSchema.optional(),
  valuation: XRayValuationMetricsSchema.nullable().optional(),
  fetchedAt: z.string().datetime().nullable().optional(),
});

export type SaveManualXRayCompositionInput = z.input<
  typeof SaveManualXRayCompositionInputSchema
>;
export type ParsedSaveManualXRayCompositionInput = z.output<
  typeof SaveManualXRayCompositionInputSchema
>;

export const PreviewYahooXRayInputSchema = z.object({
  yahooTicker: YahooTickerSchema,
});

export type PreviewYahooXRayInput = z.input<typeof PreviewYahooXRayInputSchema>;

export const PreviewYahooXRayResponseSchema = z.object({
  yahooTicker: z.string().min(1).max(24),
  shortName: z.string().nullable(),
  coverageStatus: XRayCoverageStatusSchema,
  assetAllocation: XRayAssetAllocationSchema,
  valuation: XRayValuationMetricsSchema,
  topHoldings: z.array(XRayHoldingSchema).max(MAX_XRAY_HOLDINGS),
  sectorWeights: z.array(XRaySectorWeightSchema).max(11),
  fetchedAt: z.string().datetime(),
});

export type PreviewYahooXRayResponseDto = z.infer<
  typeof PreviewYahooXRayResponseSchema
>;

export const KnownXRayHoldingDtoSchema = z.object({
  symbol: z.string().min(1).max(24).nullable(),
  name: z.string().min(1).max(120),
  instrumentsCount: z.number().int().min(1),
});

export type KnownXRayHoldingDto = z.infer<typeof KnownXRayHoldingDtoSchema>;

export const ListKnownXRayHoldingsResponseSchema = z.object({
  items: z.array(KnownXRayHoldingDtoSchema),
});

export type ListKnownXRayHoldingsResponseDto = z.infer<
  typeof ListKnownXRayHoldingsResponseSchema
>;

export const RefreshInstrumentXRayInputSchema = z.object({
  scope: XRaySnapshotScopeSchema,
  instrumentId: z.string().uuid("Identificador de instrumento no válido"),
  yahooTicker: YahooTickerSchema,
  saveYahooTicker: z.boolean().default(true),
  resetManual: z.boolean().default(false),
});

export type RefreshInstrumentXRayInput = z.input<
  typeof RefreshInstrumentXRayInputSchema
>;
export type ParsedRefreshInstrumentXRayInput = z.output<
  typeof RefreshInstrumentXRayInputSchema
>;

export const RefreshInstrumentXRayBatchItemInputSchema = z.object({
  instrumentId: z.string().uuid("Identificador de instrumento no válido"),
  yahooTicker: YahooTickerSchema,
});

export const RefreshInstrumentXRayBatchInputSchema = z.object({
  scope: MarketDataScopeSchema,
  items: z
    .array(RefreshInstrumentXRayBatchItemInputSchema)
    .min(1, "Selecciona al menos un instrumento para actualizar X-Ray")
    .max(25, "Máximo 25 instrumentos por lote X-Ray"),
  saveYahooTickers: z.boolean().default(false),
});

export type RefreshInstrumentXRayBatchInput = z.input<
  typeof RefreshInstrumentXRayBatchInputSchema
>;
export type ParsedRefreshInstrumentXRayBatchInput = z.output<
  typeof RefreshInstrumentXRayBatchInputSchema
>;

export const RefreshInstrumentXRayBatchResultItemSchema = z.object({
  instrumentId: z.string().uuid(),
  yahooTicker: z.string().min(1).max(24),
  status: z.enum(["refreshed", "unavailable", "error"]),
  coverageStatus: XRayCoverageStatusSchema.nullable(),
  errorMessage: z.string().nullable(),
});

export const RefreshInstrumentXRayBatchResponseSchema = z.object({
  scope: MarketDataScopeSchema,
  refreshedCount: z.number().int().min(0),
  unavailableCount: z.number().int().min(0),
  errorCount: z.number().int().min(0),
  results: z.array(RefreshInstrumentXRayBatchResultItemSchema),
});

export type RefreshInstrumentXRayBatchResponseDto = z.infer<
  typeof RefreshInstrumentXRayBatchResponseSchema
>;

export const XRayOverlapExclusionReasonSchema = z.enum([
  "no_snapshot",
  "no_xray_data",
  "zero_portfolio_value",
  "not_linked_vehicle",
]);

export type XRayOverlapExclusionReason = z.infer<
  typeof XRayOverlapExclusionReasonSchema
>;

const MAX_XRAY_OVERLAP_INSTRUMENT_IDS = 50;

const UuidListQueryParamSchema = z
  .union([
    z.string().max(4096),
    z.array(z.string().max(64)).max(MAX_XRAY_OVERLAP_INSTRUMENT_IDS),
  ])
  .optional()
  .transform((raw) => {
    if (raw === undefined) {
      return undefined;
    }
    const items = (Array.isArray(raw) ? raw : raw.split(","))
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    return items.length > 0 ? items : undefined;
  })
  .pipe(
    z
      .array(z.string().uuid("Identificador de instrumento no válido"))
      .max(
        MAX_XRAY_OVERLAP_INSTRUMENT_IDS,
        `Máximo ${MAX_XRAY_OVERLAP_INSTRUMENT_IDS} instrumentos por consulta`,
      )
      .optional(),
  );

export const XRayOverlapQuerySchema = z.object({
  mode: XRayOverlapModeSchema.optional(),
  instrumentIds: UuidListQueryParamSchema,
});

export type XRayOverlapQuery = z.output<typeof XRayOverlapQuerySchema>;

export const XRayOverlapCoveredInstrumentSchema = z.object({
  instrumentId: z.string().uuid(),
  vehicleId: z.string().uuid().nullable(),
  instrumentName: z.string().min(1),
  yahooTicker: z.string().max(24).nullable(),
  coverageStatus: XRayCoverageStatusSchema,
  compositionOrigin: XRayCompositionOriginSchema,
  holdingsCount: z.number().int().min(0),
  hasWeightOverflow: z.boolean(),
  weightBps: z.number().int().min(0).max(10000),
  portfolioValueCents: NonNegativeCentsSchema.nullable(),
  fetchedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});

export const XRayOverlapExcludedInstrumentSchema = z.object({
  instrumentId: z.string().uuid(),
  vehicleId: z.string().uuid().nullable(),
  instrumentName: z.string().min(1),
  yahooTicker: z.string().max(24).nullable(),
  reason: XRayOverlapExclusionReasonSchema,
  portfolioValueCents: NonNegativeCentsSchema.nullable(),
});

export const XRayOverlapHoldingBreakdownSchema = z.object({
  instrumentId: z.string().uuid(),
  instrumentName: z.string().min(1),
  yahooTicker: z.string().max(24).nullable(),
  instrumentWeightBps: z.number().int().min(1).max(10000),
  source: XRayHoldingSourceSchema,
});

export const XRayOverlapHoldingRowSchema = z.object({
  canonicalKey: z.string().min(1),
  symbol: z.string().max(24).nullable(),
  name: z.string().min(1).max(120),
  instrumentsCount: z.number().int().min(1),
  combinedWeightBps: z.number().int().min(0).max(10000),
  breakdown: z.array(XRayOverlapHoldingBreakdownSchema),
});

export const XRayPairOverlapRowSchema = z.object({
  instrumentAId: z.string().uuid(),
  instrumentAName: z.string().min(1),
  instrumentBId: z.string().uuid(),
  instrumentBName: z.string().min(1),
  commonHoldingsCount: z.number().int().min(0),
  minOverlapBps: z.number().int().min(0).max(10000),
  level: XRayPairOverlapLevelSchema,
});

export const XRayOverlapResponseSchema = z.object({
  scope: MarketDataScopeSchema,
  mode: XRayOverlapModeSchema,
  coverageBps: z.number().int().min(0).max(10000),
  totalPortfolioValueCents: NonNegativeCentsSchema.nullable(),
  coveredPortfolioValueCents: NonNegativeCentsSchema.nullable(),
  coveredInstruments: z.array(XRayOverlapCoveredInstrumentSchema),
  excludedInstruments: z.array(XRayOverlapExcludedInstrumentSchema),
  overlappingCompaniesCount: z.number().int().min(0),
  top5CombinedWeightBps: z.number().int().min(0).max(10000),
  totalHoldingsCount: z.number().int().min(0),
  holdings: z
    .array(XRayOverlapHoldingRowSchema)
    .max(MAX_XRAY_OVERLAP_COMBINED_HOLDINGS),
  aggregatedSectors: z.array(XRaySectorWeightSchema),
  pairOverlaps: z.array(XRayPairOverlapRowSchema),
});

export type XRayOverlapResponseDto = z.infer<typeof XRayOverlapResponseSchema>;
