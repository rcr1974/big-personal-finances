import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import {
  MonthlyFlowRowDtoSchema,
  NonNegativeFlowCentsSchema,
} from "./monthly-flows.contract";
import { TransactionDtoSchema } from "./transactions.contract";
import { InfoUnitsSchema, NonNegativeCentsSchema } from "./vehicles.contract";

export const DraftVehicleValuationDtoSchema = z.object({
  vehicleId: z.string().uuid(),
  vehicleName: z.string().min(1),
  isinOrTicker: z.string().nullable(),
  institution: z.string().min(1),
  isArchived: z.boolean(),
  previousValueCents: NonNegativeCentsSchema,
  netVehicleFlowsInMonthCents: CentsSchema,
  totalValueCents: NonNegativeCentsSchema,
  hasExplicitValuation: z.boolean(),
  infoUnits: z.string().nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
});

export type DraftVehicleValuationDto = z.infer<
  typeof DraftVehicleValuationDtoSchema
>;

export const GetMonthlyCloseDraftQuerySchema = z.object({
  yearMonth: YearMonthSchema.optional(),
});

export type GetMonthlyCloseDraftQuery = z.infer<
  typeof GetMonthlyCloseDraftQuerySchema
>;

export const GetMonthlyCloseDraftResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  isMonthClosed: z.boolean(),
  skippedMonths: z.array(YearMonthSchema),
  transactions: z.array(TransactionDtoSchema),
  accountFlows: z.array(MonthlyFlowRowDtoSchema),
  vehicleValuations: z.array(DraftVehicleValuationDtoSchema),
});

export type GetMonthlyCloseDraftResponseDto = z.infer<
  typeof GetMonthlyCloseDraftResponseSchema
>;

export const MonthlyCloseFlowInputSchema = z.object({
  accountId: z.string().uuid(),
  incomeCents: NonNegativeFlowCentsSchema,
  expenseCents: NonNegativeFlowCentsSchema,
  adjustmentCents: CentsSchema,
});

export type MonthlyCloseFlowInput = z.infer<typeof MonthlyCloseFlowInputSchema>;

export const MonthlyCloseValuationInputSchema = z.object({
  vehicleId: z.string().uuid(),
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: InfoUnitsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
});

export type MonthlyCloseValuationInput = z.input<
  typeof MonthlyCloseValuationInputSchema
>;

export const MonthlyClosePayloadSchema = z.object({
  yearMonth: YearMonthSchema,
  flows: z.array(MonthlyCloseFlowInputSchema),
  valuations: z.array(MonthlyCloseValuationInputSchema),
});

export type MonthlyClosePayloadInput = z.input<
  typeof MonthlyClosePayloadSchema
>;
export type MonthlyClosePayload = z.infer<typeof MonthlyClosePayloadSchema>;

export const CloseAnomalyDtoSchema = z.object({
  code: z.enum(["VEHICLE_VALUATION_ANOMALY", "ACCOUNT_BALANCE_ANOMALY"]),
  entityId: z.string().uuid(),
  entityName: z.string().min(1),
  baselineCents: CentsSchema,
  proposedCents: CentsSchema,
  deviationRatio: z.number(),
  thresholdPct: z.number().int(),
  message: z.string().min(1),
});

export type CloseAnomalyDto = z.infer<typeof CloseAnomalyDtoSchema>;

export const SnapshotTotalsSchema = z.object({
  liquidityCents: CentsSchema,
  portfolioCents: NonNegativeCentsSchema,
  netWorthCents: CentsSchema,
});

export type SnapshotTotalsDto = z.infer<typeof SnapshotTotalsSchema>;

export const PreviewMonthlyCloseResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  before: SnapshotTotalsSchema,
  after: SnapshotTotalsSchema,
  netWorthDeltaCents: CentsSchema,
  netWorthDeltaRatio: z.number().nullable(),
  monthlySavingsCents: CentsSchema,
  savingsRateRatio: z.number().nullable(),
  anomalies: z.array(CloseAnomalyDtoSchema),
});

export type PreviewMonthlyCloseResponseDto = z.infer<
  typeof PreviewMonthlyCloseResponseSchema
>;

export const SaveMonthlyCloseDraftResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  savedFlowsCount: z.number().int().min(0),
  savedValuationsCount: z.number().int().min(0),
});

export type SaveMonthlyCloseDraftResponseDto = z.infer<
  typeof SaveMonthlyCloseDraftResponseSchema
>;

export const ExecuteMonthlyCloseResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  closedAccountsCount: z.number().int().min(0),
  savedValuationsCount: z.number().int().min(0),
  summary: PreviewMonthlyCloseResponseSchema,
});

export type ExecuteMonthlyCloseResponseDto = z.infer<
  typeof ExecuteMonthlyCloseResponseSchema
>;

export const CloseEmptyMonthInputSchema = z.object({
  yearMonth: YearMonthSchema,
});

export type CloseEmptyMonthInput = z.infer<typeof CloseEmptyMonthInputSchema>;

export const CloseEmptyMonthResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  closedAccountsCount: z.number().int().min(0),
  carriedValuationsCount: z.number().int().min(0),
});

export type CloseEmptyMonthResponseDto = z.infer<
  typeof CloseEmptyMonthResponseSchema
>;
