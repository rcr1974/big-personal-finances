import { z } from "zod";
import {
  CentsSchema,
  IsoDateSchema,
  YearMonthSchema,
} from "./common.contract";
import { MonthlyCloseSuggestionExclusionReasonSchema } from "./enums.contract";
import { ClosePriceTextSchema } from "./instruments.contract";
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
  yahooTicker: z.string().max(24).nullable(),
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
  allowReclose: z.boolean().optional(),
  flows: z
    .array(MonthlyCloseFlowInputSchema)
    .max(500, "Máximo 500 cuentas por cierre mensual"),
  valuations: z
    .array(MonthlyCloseValuationInputSchema)
    .max(500, "Máximo 500 vehículos por cierre mensual"),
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
  allowReclose: z.boolean().optional(),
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

export const SuggestMonthlyCloseValuationsInputSchema = z.object({
  yearMonth: YearMonthSchema,
});

export type SuggestMonthlyCloseValuationsInput = z.infer<
  typeof SuggestMonthlyCloseValuationsInputSchema
>;

export const SuggestedMonthlyCloseValuationDtoSchema = z.object({
  vehicleId: z.string().uuid(),
  vehicleName: z.string().min(1),
  institution: z.string().min(1),
  yahooTicker: z.string().min(1).max(24),
  currency: z.literal("EUR"),
  lastTradingDate: IsoDateSchema,
  infoUnits: InfoUnitsSchema,
  closePrice: ClosePriceTextSchema,
  suggestedUnitPriceCents: NonNegativeCentsSchema,
  suggestedTotalValueCents: NonNegativeCentsSchema,
  previousValueCents: NonNegativeCentsSchema,
  deltaVsPreviousBps: z.number().int().min(-10_000).nullable(),
});

export type SuggestedMonthlyCloseValuationDto = z.infer<
  typeof SuggestedMonthlyCloseValuationDtoSchema
>;

export const ExcludedMonthlyCloseSuggestionDtoSchema = z.object({
  vehicleId: z.string().uuid(),
  vehicleName: z.string().min(1),
  institution: z.string().min(1),
  yahooTicker: z.string().max(24).nullable(),
  currency: z.string().max(12).nullable(),
  reason: MonthlyCloseSuggestionExclusionReasonSchema,
  message: z.string().min(1),
});

export type ExcludedMonthlyCloseSuggestionDto = z.infer<
  typeof ExcludedMonthlyCloseSuggestionDtoSchema
>;

export const SuggestMonthlyCloseValuationsResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  isPartialMonth: z.boolean(),
  priceMode: z.literal("raw"),
  eligibleCount: z.number().int().min(0),
  excludedCount: z.number().int().min(0),
  suggestions: z.array(SuggestedMonthlyCloseValuationDtoSchema),
  excluded: z.array(ExcludedMonthlyCloseSuggestionDtoSchema),
});

export type SuggestMonthlyCloseValuationsResponseDto = z.infer<
  typeof SuggestMonthlyCloseValuationsResponseSchema
>;
