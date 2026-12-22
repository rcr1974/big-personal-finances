import { z } from "zod";
import { CentsSchema, IsoDateSchema, YearMonthSchema } from "./common.contract";
import {
  AccountTypeSchema,
  GoalScopeSchema,
  GoalTypeSchema,
  InstrumentTypeSchema,
  ReturnSourceSchema,
  TransactionTypeSchema,
  VehicleTypeSchema,
} from "./enums.contract";
import {
  AnalysisYearSchema,
  ClosePriceTextSchema,
  ReturnBpsSchema,
} from "./instruments.contract";
import { DataCountsSchema } from "./settings.contract";
import { InfoUnitsSchema, NonNegativeCentsSchema } from "./vehicles.contract";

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

const BackupCommonDataShape = {
  settings: BackupSettingsSchema,
  accounts: z.array(BackupAccountSchema),
  monthlyFlows: z.array(BackupMonthlyFlowSchema),
  vehicles: z.array(BackupVehicleSchema),
  valuations: z.array(BackupValuationSchema),
  transactions: z.array(BackupTransactionSchema),
  goals: z.array(BackupGoalSchema),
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
    analysisInstruments: z.array(BackupAnalysisInstrumentSchema),
    instrumentAnnualReturns: z.array(BackupInstrumentAnnualReturnSchema),
    instrumentMonthlyReturns: z.array(BackupInstrumentMonthlyReturnSchema),
  }),
});

export type BackupFileV2Dto = z.infer<typeof BackupFileV2Schema>;

export const BackupFileSchema = z.discriminatedUnion("schemaVersion", [
  BackupFileV1Schema,
  BackupFileV2Schema,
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
