import { z } from "zod";
import { IsoDateSchema, YahooTickerSchema } from "./common.contract";
import { DividendEventSchema, SplitEventSchema } from "./dividends.contract";
import {
  MarketDataScopeSchema,
  XRayCoverageStatusSchema,
} from "./enums.contract";
import {
  AumMillionsSchema,
  DividendYieldBpsSchema,
} from "./watchlist-fields.contract";
import { XRaySectorWeightSchema } from "./xray.contract";

const BackupV6XRayHoldingSchema = z.object({
  symbol: z.string().trim().min(1).max(24).nullable(),
  name: z.string().trim().min(1).max(120),
  weightBps: z.number().int().min(1).max(10000),
});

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

export const BackupWatchlistV6FieldsShape = {
  category: z.string().max(100).nullable(),
  aumMillions: AumMillionsSchema.nullable(),
  aumCurrency: z.string().max(12).nullable(),
  dividendYieldBps: DividendYieldBpsSchema.nullable(),
};

export const BackupInstrumentXRaySnapshotSchema = z.object({
  id: z.string().uuid(),
  scope: MarketDataScopeSchema,
  analysisInstrumentId: z.string().uuid().nullable(),
  watchlistInstrumentId: z.string().uuid().nullable(),
  yahooTicker: YahooTickerSchema,
  coverageStatus: XRayCoverageStatusSchema,
  stockBps: NullableAllocationBpsSchema,
  bondBps: NullableAllocationBpsSchema,
  cashBps: NullableAllocationBpsSchema,
  otherBps: NullableAllocationBpsSchema,
  peHundredths: NullableValuationHundredthsSchema,
  pbHundredths: NullableValuationHundredthsSchema,
  peCategoryHundredths: NullableValuationHundredthsSchema,
  pbCategoryHundredths: NullableValuationHundredthsSchema,
  topHoldings: z.array(BackupV6XRayHoldingSchema).max(10),
  sectorWeights: z.array(XRaySectorWeightSchema).max(11),
  fetchedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type BackupInstrumentXRaySnapshotDto = z.infer<
  typeof BackupInstrumentXRaySnapshotSchema
>;

export const BackupInstrumentDividendSnapshotSchema = z.object({
  id: z.string().uuid(),
  scope: MarketDataScopeSchema,
  analysisInstrumentId: z.string().uuid().nullable(),
  watchlistInstrumentId: z.string().uuid().nullable(),
  yahooTicker: YahooTickerSchema,
  currency: z.string().max(12).nullable(),
  fromDate: IsoDateSchema,
  toDate: IsoDateSchema,
  dividends: z.array(DividendEventSchema).max(2_000),
  splits: z.array(SplitEventSchema).max(200),
  fetchedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type BackupInstrumentDividendSnapshotDto = z.infer<
  typeof BackupInstrumentDividendSnapshotSchema
>;
