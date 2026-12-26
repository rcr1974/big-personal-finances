import { z } from "zod";
import {
  BackupInstrumentDividendSnapshotSchema,
  BackupInstrumentXRaySnapshotSchema,
  BackupWatchlistV6FieldsShape,
  type BackupInstrumentDividendSnapshotDto,
  type BackupInstrumentXRaySnapshotDto,
} from "./backup-v6.contract";
import {
  BucketBpsSchema,
  KidRiskLevelSchema,
} from "./buckets.contract";
import {
  CentsSchema,
  IsoDateSchema,
  YahooTickerSchema,
  YearMonthSchema,
} from "./common.contract";
import {
  AccountTypeSchema,
  GoalScopeSchema,
  GoalTypeSchema,
  InstrumentTypeSchema,
  PatrimonialBucketSchema,
  ReturnSourceSchema,
  TransactionTypeSchema,
  VehicleTypeSchema,
  WatchlistLinkProviderSchema,
} from "./enums.contract";
import {
  AnalysisYearSchema,
  ClosePriceTextSchema,
  ReturnBpsSchema,
} from "./instruments.contract";
import { DataCountsSchema } from "./settings.contract";
import { InfoUnitsSchema, NonNegativeCentsSchema } from "./vehicles.contract";
import { SafeHttpsUrlSchema, TerBpsSchema } from "./watchlist.contract";

export const BackupSettingsSchema = z.object({
  currency: z.literal("EUR"),
  anomalyThresholdPct: z.number().int().min(5).max(100),
  anomalyAlertsEnabled: z.boolean(),
});

export const BackupAccountSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(80),
  institution: z.string().min(1).max(80),
  type: AccountTypeSchema,
  initialBalanceCents: CentsSchema,
  startMonth: YearMonthSchema,
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const BackupMonthlyFlowSchema = z.object({
  id: z.string().uuid(),
  accountId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  incomeCents: NonNegativeCentsSchema,
  expenseCents: NonNegativeCentsSchema,
  adjustmentCents: CentsSchema,
  isClosed: z.boolean(),
  updatedAt: z.string().datetime(),
});

export const BackupVehicleSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  isinOrTicker: z.string().max(24).nullable(),
  type: VehicleTypeSchema,
  institution: z.string().min(1).max(80),
  initialValueCents: NonNegativeCentsSchema,
  startMonth: YearMonthSchema,
  infoUnits: InfoUnitsSchema.nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  infoUpdatedAt: z.string().datetime().nullable(),
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const BackupValuationSchema = z.object({
  id: z.string().uuid(),
  vehicleId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: InfoUnitsSchema.nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  updatedAt: z.string().datetime(),
});

export const BackupTransactionSchema = z.object({
  id: z.string().uuid(),
  date: IsoDateSchema,
  yearMonth: YearMonthSchema,
  type: TransactionTypeSchema,
  sourceAccountId: z.string().uuid().nullable(),
  targetAccountId: z.string().uuid().nullable(),
  sourceVehicleId: z.string().uuid().nullable(),
  targetVehicleId: z.string().uuid().nullable(),
  amountCents: CentsSchema.min(1),
  isFullLiquidation: z.boolean(),
  notes: z.string().max(500).nullable(),
  createdAt: z.string().datetime(),
});

export const BackupGoalSchema = z.object({
  id: z.string().uuid(),
  year: z.number().int().min(2000).max(2100),
  name: z.string().min(1).max(100),
  type: GoalTypeSchema,
  scope: GoalScopeSchema,
  scopeIds: z.array(z.string()),
  targetCents: CentsSchema.min(1),
  priorAccumulatedCents: NonNegativeCentsSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const BackupAnalysisInstrumentSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  isinOrTicker: z.string().max(40).nullable(),
  type: InstrumentTypeSchema,
  linkedVehicleId: z.string().uuid().nullable(),
  benchmarkKey: z.string().max(40).nullable(),
  isBenchmark: z.boolean(),
  notes: z.string().max(500).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const BackupInstrumentAnnualReturnSchema = z.object({
  id: z.string().uuid(),
  instrumentId: z.string().uuid(),
  year: AnalysisYearSchema,
  returnBps: ReturnBpsSchema,
  source: ReturnSourceSchema,
  updatedAt: z.string().datetime(),
});

export const BackupInstrumentMonthlyReturnSchema = z.object({
  id: z.string().uuid(),
  instrumentId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  closePrice: ClosePriceTextSchema.nullable(),
  returnBps: ReturnBpsSchema.nullable(),
  source: ReturnSourceSchema,
  updatedAt: z.string().datetime(),
});

export const BackupWatchlistInstrumentSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  isin: z.string().max(20).nullable(),
  ticker: z.string().max(24).nullable(),
  morningstarId: z.string().max(32).nullable(),
  type: InstrumentTypeSchema,
  assetManager: z.string().max(100).nullable(),
  terBps: TerBpsSchema.nullable(),
  benchmarkInstrumentId: z.string().uuid().nullable(),
  benchmarkLabel: z.string().max(120).nullable(),
  linkedVehicleId: z.string().uuid().nullable(),
  benchmarkKey: z.string().max(40).nullable(),
  isBenchmark: z.boolean(),
  description: z.string().max(2000).nullable(),
  notes: z.string().max(2000).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const BackupWatchlistLinkSchema = z.object({
  id: z.string().uuid(),
  instrumentId: z.string().uuid(),
  provider: WatchlistLinkProviderSchema,
  label: z.string().min(1).max(60),
  url: SafeHttpsUrlSchema,
  sortOrder: z.number().int().min(0),
  createdAt: z.string().datetime(),
});

export const BackupWatchlistTagSchema = z.object({
  id: z.string().uuid(),
  instrumentId: z.string().uuid(),
  tag: z.string().min(1).max(40),
  normalizedTag: z.string().min(1).max(40),
  createdAt: z.string().datetime(),
});

export const BackupWatchlistAnnualReturnSchema = z.object({
  id: z.string().uuid(),
  instrumentId: z.string().uuid(),
  year: AnalysisYearSchema,
  returnBps: ReturnBpsSchema,
  source: ReturnSourceSchema,
  updatedAt: z.string().datetime(),
});

export const BackupWatchlistMonthlyReturnSchema = z.object({
  id: z.string().uuid(),
  instrumentId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  closePrice: ClosePriceTextSchema.nullable(),
  returnBps: ReturnBpsSchema.nullable(),
  source: ReturnSourceSchema,
  updatedAt: z.string().datetime(),
});

export const BackupAccountV4Schema = BackupAccountSchema.extend({
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
});

export const BackupVehicleV4Schema = BackupVehicleSchema.extend({
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
});

export const BackupVehicleV5Schema = BackupVehicleV4Schema.extend({
  yahooTicker: YahooTickerSchema.nullable(),
});

export const BackupAnalysisInstrumentV5Schema =
  BackupAnalysisInstrumentSchema.extend({
    yahooTicker: YahooTickerSchema.nullable(),
  });

export const BackupWatchlistInstrumentV5Schema =
  BackupWatchlistInstrumentSchema.extend({
    yahooTicker: YahooTickerSchema.nullable(),
  });

export const BackupBucketTargetSchema = z.object({
  id: z.string().uuid(),
  bucketKey: PatrimonialBucketSchema,
  targetBps: BucketBpsSchema,
  toleranceBps: BucketBpsSchema,
  updatedAt: z.string().datetime(),
});

const BackupCommonDataShape = {
  settings: BackupSettingsSchema,
  accounts: z.array(BackupAccountSchema),
  monthlyFlows: z.array(BackupMonthlyFlowSchema),
  vehicles: z.array(BackupVehicleSchema),
  valuations: z.array(BackupValuationSchema),
  transactions: z.array(BackupTransactionSchema),
  goals: z.array(BackupGoalSchema),
};

const BackupAnalysisDataShape = {
  analysisInstruments: z.array(BackupAnalysisInstrumentSchema),
  instrumentAnnualReturns: z.array(BackupInstrumentAnnualReturnSchema),
  instrumentMonthlyReturns: z.array(BackupInstrumentMonthlyReturnSchema),
};

const BackupWatchlistDataShape = {
  watchlistInstruments: z.array(BackupWatchlistInstrumentSchema),
  watchlistLinks: z.array(BackupWatchlistLinkSchema),
  watchlistTags: z.array(BackupWatchlistTagSchema),
  watchlistAnnualReturns: z.array(BackupWatchlistAnnualReturnSchema),
  watchlistMonthlyReturns: z.array(BackupWatchlistMonthlyReturnSchema),
};

export const BackupFileV1Schema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().datetime(),
  appVersion: z.string().min(1),
  data: z.object(BackupCommonDataShape),
});

export type BackupFileV1Dto = z.infer<typeof BackupFileV1Schema>;

export const BackupFileV2Schema = z.object({
  schemaVersion: z.literal(2),
  exportedAt: z.string().datetime(),
  appVersion: z.string().min(1),
  data: z.object({
    ...BackupCommonDataShape,
    ...BackupAnalysisDataShape,
  }),
});

export type BackupFileV2Dto = z.infer<typeof BackupFileV2Schema>;

export const BackupFileV3Schema = z.object({
  schemaVersion: z.literal(3),
  exportedAt: z.string().datetime(),
  appVersion: z.string().min(1),
  data: z.object({
    ...BackupCommonDataShape,
    ...BackupAnalysisDataShape,
    ...BackupWatchlistDataShape,
  }),
});

export type BackupFileV3Dto = z.infer<typeof BackupFileV3Schema>;

export const BackupFileV4Schema = z.object({
  schemaVersion: z.literal(4),
  exportedAt: z.string().datetime(),
  appVersion: z.string().min(1),
  data: z.object({
    settings: BackupSettingsSchema,
    accounts: z.array(BackupAccountV4Schema),
    monthlyFlows: z.array(BackupMonthlyFlowSchema),
    vehicles: z.array(BackupVehicleV4Schema),
    valuations: z.array(BackupValuationSchema),
    transactions: z.array(BackupTransactionSchema),
    goals: z.array(BackupGoalSchema),
    ...BackupAnalysisDataShape,
    ...BackupWatchlistDataShape,
    bucketTargets: z.array(BackupBucketTargetSchema),
  }),
});

export type BackupFileV4Dto = z.infer<typeof BackupFileV4Schema>;

export const BackupFileV5Schema = z.object({
  schemaVersion: z.literal(5),
  exportedAt: z.string().datetime(),
  appVersion: z.string().min(1),
  data: z.object({
    settings: BackupSettingsSchema,
    accounts: z.array(BackupAccountV4Schema),
    monthlyFlows: z.array(BackupMonthlyFlowSchema),
    vehicles: z.array(BackupVehicleV5Schema),
    valuations: z.array(BackupValuationSchema),
    transactions: z.array(BackupTransactionSchema),
    goals: z.array(BackupGoalSchema),
    analysisInstruments: z.array(BackupAnalysisInstrumentV5Schema),
    instrumentAnnualReturns: z.array(BackupInstrumentAnnualReturnSchema),
    instrumentMonthlyReturns: z.array(BackupInstrumentMonthlyReturnSchema),
    watchlistInstruments: z.array(BackupWatchlistInstrumentV5Schema),
    watchlistLinks: z.array(BackupWatchlistLinkSchema),
    watchlistTags: z.array(BackupWatchlistTagSchema),
    watchlistAnnualReturns: z.array(BackupWatchlistAnnualReturnSchema),
    watchlistMonthlyReturns: z.array(BackupWatchlistMonthlyReturnSchema),
    bucketTargets: z.array(BackupBucketTargetSchema),
  }),
});

export type BackupFileV5Dto = z.infer<typeof BackupFileV5Schema>;

export {
  BackupInstrumentDividendSnapshotSchema,
  BackupInstrumentXRaySnapshotSchema,
  type BackupInstrumentDividendSnapshotDto,
  type BackupInstrumentXRaySnapshotDto,
};

export const BackupWatchlistInstrumentV6Schema =
  BackupWatchlistInstrumentV5Schema.extend(BackupWatchlistV6FieldsShape);

export const BackupFileV6Schema = z.object({
  schemaVersion: z.literal(6),
  exportedAt: z.string().datetime(),
  appVersion: z.string().min(1),
  data: z.object({
    settings: BackupSettingsSchema,
    accounts: z.array(BackupAccountV4Schema),
    monthlyFlows: z.array(BackupMonthlyFlowSchema),
    vehicles: z.array(BackupVehicleV5Schema),
    valuations: z.array(BackupValuationSchema),
    transactions: z.array(BackupTransactionSchema),
    goals: z.array(BackupGoalSchema),
    analysisInstruments: z.array(BackupAnalysisInstrumentV5Schema),
    instrumentAnnualReturns: z.array(BackupInstrumentAnnualReturnSchema),
    instrumentMonthlyReturns: z.array(BackupInstrumentMonthlyReturnSchema),
    watchlistInstruments: z.array(BackupWatchlistInstrumentV6Schema),
    watchlistLinks: z.array(BackupWatchlistLinkSchema),
    watchlistTags: z.array(BackupWatchlistTagSchema),
    watchlistAnnualReturns: z.array(BackupWatchlistAnnualReturnSchema),
    watchlistMonthlyReturns: z.array(BackupWatchlistMonthlyReturnSchema),
    bucketTargets: z.array(BackupBucketTargetSchema),
    instrumentXraySnapshots: z.array(BackupInstrumentXRaySnapshotSchema),
    instrumentDividendSnapshots: z.array(
      BackupInstrumentDividendSnapshotSchema,
    ),
  }),
});

export type BackupFileV6Dto = z.infer<typeof BackupFileV6Schema>;

export const BackupFileSchema = z.discriminatedUnion("schemaVersion", [
  BackupFileV1Schema,
  BackupFileV2Schema,
  BackupFileV3Schema,
  BackupFileV4Schema,
  BackupFileV5Schema,
  BackupFileV6Schema,
]);

export type BackupFileDto = z.infer<typeof BackupFileSchema>;

export const PreviewBackupImportResponseSchema = z.object({
  isValid: z.boolean(),
  schemaVersion: z.number().int().nullable(),
  exportedAt: z.string().nullable(),
  incomingCounts: DataCountsSchema.nullable(),
  currentCounts: DataCountsSchema,
  errors: z.array(z.string()),
});

export type PreviewBackupImportResponseDto = z.infer<
  typeof PreviewBackupImportResponseSchema
>;

export const ImportBackupResponseSchema = z.object({
  imported: z.literal(true),
  counts: DataCountsSchema,
});

export type ImportBackupResponseDto = z.infer<typeof ImportBackupResponseSchema>;
