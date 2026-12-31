import { z } from "zod";
import {
  BACKUP_LIMITS,
  BackupAccountV4Schema,
  BackupAnalysisDataShape,
  BackupAnalysisInstrumentV5Schema,
  BackupAppVersionSchema,
  BackupBucketTargetSchema,
  BackupCommonDataShape,
  BackupVehicleV4Schema,
  BackupVehicleV5Schema,
  BackupWatchlistDataShape,
  BackupWatchlistInstrumentV5Schema,
} from "./backup-core.contract";
import {
  BackupInstrumentXRaySnapshotV10Schema,
  type BackupInstrumentXRaySnapshotV10Dto,
} from "./backup-v10.contract";
import {
  BACKUP_MARKET_FUND_MONTHLY_QUOTES_MAX,
  BACKUP_MARKET_FUND_SHEETS_MAX,
  BackupMarketFundMonthlyQuoteSchema,
  BackupMarketFundSheetSchema,
  type BackupMarketFundMonthlyQuoteDto,
  type BackupMarketFundSheetDto,
} from "./backup-v11.contract";
import {
  BackupInstrumentDividendSnapshotSchema,
  BackupInstrumentXRaySnapshotSchema,
  BackupWatchlistV6FieldsShape,
  type BackupInstrumentDividendSnapshotDto,
  type BackupInstrumentXRaySnapshotDto,
} from "./backup-v6.contract";
import {
  BackupCustomStressCrisisSchema,
  BackupStressTestAssumptionSchema,
  type BackupCustomStressCrisisDto,
  type BackupStressTestAssumptionDto,
} from "./backup-v7.contract";
import {
  BACKUP_CATALOG_OPTIONS_MAX,
  BackupCatalogOptionSchema,
  type BackupCatalogOptionDto,
} from "./backup-v8.contract";
import {
  BACKUP_RETIREMENT_SCENARIOS_MAX,
  BackupRetirementScenarioSchema,
  type BackupRetirementScenarioDto,
} from "./backup-v9.contract";
import { DataCountsSchema } from "./settings.contract";

export {
  BackupAccountSchema,
  BackupAccountV4Schema,
  BackupAnalysisInstrumentSchema,
  BackupAnalysisInstrumentV5Schema,
  BackupBucketTargetSchema,
  BackupGoalSchema,
  BackupInstrumentAnnualReturnSchema,
  BackupInstrumentMonthlyReturnSchema,
  BackupMonthlyFlowSchema,
  BackupSettingsSchema,
  BackupTransactionSchema,
  BackupValuationSchema,
  BackupVehicleSchema,
  BackupVehicleV4Schema,
  BackupVehicleV5Schema,
  BackupWatchlistAnnualReturnSchema,
  BackupWatchlistInstrumentSchema,
  BackupWatchlistInstrumentV5Schema,
  BackupWatchlistLinkSchema,
  BackupWatchlistMonthlyReturnSchema,
  BackupWatchlistTagSchema,
} from "./backup-core.contract";

export {
  BackupCatalogOptionSchema,
  BackupCustomStressCrisisSchema,
  BackupInstrumentDividendSnapshotSchema,
  BackupInstrumentXRaySnapshotSchema,
  BackupInstrumentXRaySnapshotV10Schema,
  BackupMarketFundMonthlyQuoteSchema,
  BackupMarketFundSheetSchema,
  BackupRetirementScenarioSchema,
  BackupStressTestAssumptionSchema,
  type BackupCatalogOptionDto,
  type BackupCustomStressCrisisDto,
  type BackupInstrumentDividendSnapshotDto,
  type BackupInstrumentXRaySnapshotDto,
  type BackupInstrumentXRaySnapshotV10Dto,
  type BackupMarketFundMonthlyQuoteDto,
  type BackupMarketFundSheetDto,
  type BackupRetirementScenarioDto,
  type BackupStressTestAssumptionDto,
};

export const BackupFileV1Schema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object(BackupCommonDataShape),
});

export type BackupFileV1Dto = z.infer<typeof BackupFileV1Schema>;

export const BackupFileV2Schema = z.object({
  schemaVersion: z.literal(2),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object({
    ...BackupCommonDataShape,
    ...BackupAnalysisDataShape,
  }),
});

export type BackupFileV2Dto = z.infer<typeof BackupFileV2Schema>;

export const BackupFileV3Schema = z.object({
  schemaVersion: z.literal(3),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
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
  appVersion: BackupAppVersionSchema,
  data: z.object({
    ...BackupCommonDataShape,
    accounts: z.array(BackupAccountV4Schema).max(BACKUP_LIMITS.accounts),
    vehicles: z.array(BackupVehicleV4Schema).max(BACKUP_LIMITS.vehicles),
    ...BackupAnalysisDataShape,
    ...BackupWatchlistDataShape,
    bucketTargets: z
      .array(BackupBucketTargetSchema)
      .max(BACKUP_LIMITS.bucketTargets),
  }),
});

export type BackupFileV4Dto = z.infer<typeof BackupFileV4Schema>;

export const BackupFileV5Schema = z.object({
  schemaVersion: z.literal(5),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object({
    ...BackupCommonDataShape,
    accounts: z.array(BackupAccountV4Schema).max(BACKUP_LIMITS.accounts),
    vehicles: z.array(BackupVehicleV5Schema).max(BACKUP_LIMITS.vehicles),
    ...BackupAnalysisDataShape,
    analysisInstruments: z
      .array(BackupAnalysisInstrumentV5Schema)
      .max(BACKUP_LIMITS.instruments),
    ...BackupWatchlistDataShape,
    watchlistInstruments: z
      .array(BackupWatchlistInstrumentV5Schema)
      .max(BACKUP_LIMITS.instruments),
    bucketTargets: z
      .array(BackupBucketTargetSchema)
      .max(BACKUP_LIMITS.bucketTargets),
  }),
});

export type BackupFileV5Dto = z.infer<typeof BackupFileV5Schema>;

export const BackupWatchlistInstrumentV6Schema =
  BackupWatchlistInstrumentV5Schema.extend(BackupWatchlistV6FieldsShape);

const BackupV6DataShape = {
  ...BackupCommonDataShape,
  accounts: z.array(BackupAccountV4Schema).max(BACKUP_LIMITS.accounts),
  vehicles: z.array(BackupVehicleV5Schema).max(BACKUP_LIMITS.vehicles),
  ...BackupAnalysisDataShape,
  analysisInstruments: z
    .array(BackupAnalysisInstrumentV5Schema)
    .max(BACKUP_LIMITS.instruments),
  ...BackupWatchlistDataShape,
  watchlistInstruments: z
    .array(BackupWatchlistInstrumentV6Schema)
    .max(BACKUP_LIMITS.instruments),
  bucketTargets: z
    .array(BackupBucketTargetSchema)
    .max(BACKUP_LIMITS.bucketTargets),
  instrumentXraySnapshots: z
    .array(BackupInstrumentXRaySnapshotSchema)
    .max(BACKUP_LIMITS.snapshots),
  instrumentDividendSnapshots: z
    .array(BackupInstrumentDividendSnapshotSchema)
    .max(BACKUP_LIMITS.snapshots),
};

export const BackupFileV6Schema = z.object({
  schemaVersion: z.literal(6),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object(BackupV6DataShape),
});

export type BackupFileV6Dto = z.infer<typeof BackupFileV6Schema>;

const BackupV7DataShape = {
  ...BackupV6DataShape,
  stressTestAssumptions: z
    .array(BackupStressTestAssumptionSchema)
    .max(BACKUP_LIMITS.stressTestAssumptions),
  stressTestCustomCrises: z
    .array(BackupCustomStressCrisisSchema)
    .max(BACKUP_LIMITS.stressTestCustomCrises),
};

export const BackupFileV7Schema = z.object({
  schemaVersion: z.literal(7),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object(BackupV7DataShape),
});

export type BackupFileV7Dto = z.infer<typeof BackupFileV7Schema>;

const BackupV8DataShape = {
  ...BackupV7DataShape,
  catalogOptions: z
    .array(BackupCatalogOptionSchema)
    .max(BACKUP_CATALOG_OPTIONS_MAX),
};

export const BackupFileV8Schema = z.object({
  schemaVersion: z.literal(8),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object(BackupV8DataShape),
});

export type BackupFileV8Dto = z.infer<typeof BackupFileV8Schema>;

const BackupV9DataShape = {
  ...BackupV8DataShape,
  retirementScenarios: z
    .array(BackupRetirementScenarioSchema)
    .max(BACKUP_RETIREMENT_SCENARIOS_MAX),
};

export const BackupFileV9Schema = z.object({
  schemaVersion: z.literal(9),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object(BackupV9DataShape),
});

export type BackupFileV9Dto = z.infer<typeof BackupFileV9Schema>;

const BackupV10DataShape = {
  ...BackupV9DataShape,
  instrumentXraySnapshots: z
    .array(BackupInstrumentXRaySnapshotV10Schema)
    .max(BACKUP_LIMITS.snapshots),
};

export const BackupFileV10Schema = z.object({
  schemaVersion: z.literal(10),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object(BackupV10DataShape),
});

export type BackupFileV10Dto = z.infer<typeof BackupFileV10Schema>;

export const BackupFileV11Schema = z.object({
  schemaVersion: z.literal(11),
  exportedAt: z.string().datetime(),
  appVersion: BackupAppVersionSchema,
  data: z.object({
    ...BackupV10DataShape,
    marketFundSheets: z
      .array(BackupMarketFundSheetSchema)
      .max(BACKUP_MARKET_FUND_SHEETS_MAX),
    marketFundMonthlyQuotes: z
      .array(BackupMarketFundMonthlyQuoteSchema)
      .max(BACKUP_MARKET_FUND_MONTHLY_QUOTES_MAX),
  }),
});

export type BackupFileV11Dto = z.infer<typeof BackupFileV11Schema>;

export const BackupFileSchema = z.discriminatedUnion("schemaVersion", [
  BackupFileV1Schema,
  BackupFileV2Schema,
  BackupFileV3Schema,
  BackupFileV4Schema,
  BackupFileV5Schema,
  BackupFileV6Schema,
  BackupFileV7Schema,
  BackupFileV8Schema,
  BackupFileV9Schema,
  BackupFileV10Schema,
  BackupFileV11Schema,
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
