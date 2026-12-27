import { z } from "zod";
import {
  BucketBpsSchema,
  BucketRowDtoSchema,
  SignedBpsSchema,
  UnassignedBucketSummarySchema,
  WeightedKidHundredthsSchema,
} from "./buckets.contract";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import {
  DistributionSliceSchema,
  NetWorthHistoryPointSchema,
} from "./dashboard.contract";
import { AccountTypeSchema } from "./enums.contract";
import { GetAnnualGoalsResponseSchema } from "./goals.contract";
import {
  MonthlyFlowHistoryPointSchema,
  NonNegativeFlowCentsSchema,
} from "./monthly-flows.contract";
import { PortfolioPositionDtoSchema } from "./portfolio.contract";
import { NonNegativeCentsSchema } from "./vehicles.contract";

export const MAX_EXECUTIVE_REPORT_MONTHS = 240;

export function countMonthsInclusive(
  fromMonth: string,
  toMonth: string,
): number {
  const fromYear = Number.parseInt(fromMonth.slice(0, 4), 10);
  const fromM = Number.parseInt(fromMonth.slice(5, 7), 10);
  const toYear = Number.parseInt(toMonth.slice(0, 4), 10);
  const toM = Number.parseInt(toMonth.slice(5, 7), 10);
  return (toYear - fromYear) * 12 + (toM - fromM) + 1;
}

export const ReportPeriodPresetSchema = z.enum([
  "last_closed_month",
  "quarter",
  "year",
  "custom",
]);
export type ReportPeriodPreset = z.infer<typeof ReportPeriodPresetSchema>;

export const ExecutiveReportBlockKeySchema = z.enum([
  "buckets",
  "accounts_savings",
  "vehicles",
  "goals",
]);
export type ExecutiveReportBlockKey = z.infer<
  typeof ExecutiveReportBlockKeySchema
>;

export const ReportsMetadataResponseSchema = z.object({
  currentMonth: YearMonthSchema,
  latestClosedMonth: YearMonthSchema.nullable(),
  earliestMonth: YearMonthSchema.nullable(),
  availableYears: z.array(z.number().int().min(1970).max(2100)).min(1),
  hasData: z.boolean(),
});
export type ReportsMetadataResponseDto = z.infer<
  typeof ReportsMetadataResponseSchema
>;

export const ExecutiveReportQuerySchema = z
  .object({
    fromMonth: YearMonthSchema,
    toMonth: YearMonthSchema,
  })
  .superRefine((data, ctx) => {
    if (data.fromMonth > data.toMonth) {
      ctx.addIssue({
        code: "custom",
        path: ["fromMonth"],
        message: "El mes inicial no puede ser posterior al mes final",
      });
      return;
    }

    if (
      countMonthsInclusive(data.fromMonth, data.toMonth) >
      MAX_EXECUTIVE_REPORT_MONTHS
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["toMonth"],
        message: `El periodo máximo permitido es de ${MAX_EXECUTIVE_REPORT_MONTHS} meses (20 años)`,
      });
    }
  });
export type ExecutiveReportQuery = z.infer<typeof ExecutiveReportQuerySchema>;

export const LedgerReportQuerySchema = z.object({
  asOfMonth: YearMonthSchema.optional(),
});
export type LedgerReportQuery = z.infer<typeof LedgerReportQuerySchema>;

export const ExecutiveReportPeriodSchema = z.object({
  fromMonth: YearMonthSchema,
  toMonth: YearMonthSchema,
  monthsCount: z.number().int().min(1).max(MAX_EXECUTIVE_REPORT_MONTHS),
  generatedAt: z.string().datetime(),
  hasEstimatedValues: z.boolean(),
  baselineMonth: YearMonthSchema.nullable(),
});
export type ExecutiveReportPeriodDto = z.infer<
  typeof ExecutiveReportPeriodSchema
>;

export const ExecutiveReportKpisSchema = z.object({
  netWorthCents: CentsSchema,
  startNetWorthCents: CentsSchema,
  periodDeltaCents: CentsSchema,
  periodDeltaRatio: z.number().nullable(),
  liquidityCents: CentsSchema,
  liquidityShareRatio: z.number().nullable(),
  portfolioCents: NonNegativeCentsSchema,
  portfolioNetContributedCents: CentsSchema,
  portfolioGainLossCents: CentsSchema,
  portfolioGainLossRatio: z.number().nullable(),
  periodIncomeCents: NonNegativeFlowCentsSchema,
  periodExpenseCents: NonNegativeFlowCentsSchema,
  periodAdjustmentCents: CentsSchema,
  periodNetSavingsCents: CentsSchema,
  periodSavingsRateRatio: z.number().nullable(),
});
export type ExecutiveReportKpisDto = z.infer<typeof ExecutiveReportKpisSchema>;

export const ExecutiveDistributionSchema = z.object({
  totalPositiveAssetsCents: NonNegativeCentsSchema,
  byAssetType: z.array(DistributionSliceSchema),
  byInstitution: z.array(DistributionSliceSchema),
});
export type ExecutiveDistributionDto = z.infer<
  typeof ExecutiveDistributionSchema
>;

export const ExecutiveBucketsSectionSchema = z.object({
  hasData: z.boolean(),
  weightedKidHundredths: WeightedKidHundredthsSchema.nullable(),
  kidCoverageBps: BucketBpsSchema,
  rebalanceRequiredCount: z.number().int().min(0).max(4),
  ytdYear: z.number().int().min(1970).max(2100),
  ytdReturnBps: SignedBpsSchema.nullable(),
  ytdGainLossCents: CentsSchema,
  buckets: z.array(BucketRowDtoSchema).length(4),
  unassigned: UnassignedBucketSummarySchema,
});
export type ExecutiveBucketsSectionDto = z.infer<
  typeof ExecutiveBucketsSectionSchema
>;

export const ExecutiveAccountRowDtoSchema = z.object({
  accountId: z.string().uuid(),
  name: z.string().min(1),
  institution: z.string().min(1),
  type: AccountTypeSchema,
  isArchived: z.boolean(),
  periodIncomeCents: NonNegativeFlowCentsSchema,
  periodExpenseCents: NonNegativeFlowCentsSchema,
  closingBalanceCents: CentsSchema,
  isClosedAtEnd: z.boolean(),
});
export type ExecutiveAccountRowDto = z.infer<
  typeof ExecutiveAccountRowDtoSchema
>;

export const LiquidatedVehicleNoteDtoSchema = z.object({
  vehicleId: z.string().uuid(),
  name: z.string().min(1),
  liquidationMonth: YearMonthSchema,
  totalReimbursedCents: NonNegativeCentsSchema,
  registeredNetResultCents: CentsSchema,
});
export type LiquidatedVehicleNoteDto = z.infer<
  typeof LiquidatedVehicleNoteDtoSchema
>;

export const ExecutiveAccountsSectionSchema = z.object({
  rows: z.array(ExecutiveAccountRowDtoSchema),
  totals: z.object({
    periodIncomeCents: NonNegativeFlowCentsSchema,
    periodExpenseCents: NonNegativeFlowCentsSchema,
    closingBalanceCents: CentsSchema,
  }),
  archivedInPeriodCount: z.number().int().min(0),
});
export type ExecutiveAccountsSectionDto = z.infer<
  typeof ExecutiveAccountsSectionSchema
>;

export const ExecutiveVehiclesSectionSchema = z.object({
  positions: z.array(PortfolioPositionDtoSchema),
  totals: z.object({
    netContributedCents: CentsSchema,
    currentValueCents: NonNegativeCentsSchema,
    gainLossCents: CentsSchema,
    gainLossRatio: z.number().nullable(),
  }),
  liquidatedInPeriod: z.array(LiquidatedVehicleNoteDtoSchema),
});
export type ExecutiveVehiclesSectionDto = z.infer<
  typeof ExecutiveVehiclesSectionSchema
>;

export const ExecutiveReportResponseSchema = z.object({
  hasData: z.boolean(),
  period: ExecutiveReportPeriodSchema,
  kpis: ExecutiveReportKpisSchema,
  netWorthSeries: z.array(NetWorthHistoryPointSchema),
  savingsSeries: z.array(MonthlyFlowHistoryPointSchema),
  distribution: ExecutiveDistributionSchema,
  buckets: ExecutiveBucketsSectionSchema,
  accounts: ExecutiveAccountsSectionSchema,
  vehicles: ExecutiveVehiclesSectionSchema,
  goals: GetAnnualGoalsResponseSchema,
});
export type ExecutiveReportResponseDto = z.infer<
  typeof ExecutiveReportResponseSchema
>;
