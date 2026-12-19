import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { AccountTypeSchema } from "./enums.contract";
import { GoalDtoSchema } from "./goals.contract";
import { ChartRangeSchema } from "./monthly-flows.contract";
import { NonNegativeCentsSchema } from "./vehicles.contract";

export const GetDashboardQuerySchema = z.object({
  range: ChartRangeSchema.optional().default("1y"),
});

export type GetDashboardQuery = z.infer<typeof GetDashboardQuerySchema>;

export const NetWorthHistoryPointSchema = z.object({
  yearMonth: YearMonthSchema,
  liquidityCents: CentsSchema,
  portfolioCents: NonNegativeCentsSchema,
  netWorthCents: CentsSchema,
  isEstimated: z.boolean(),
});

export type NetWorthHistoryPointDto = z.infer<
  typeof NetWorthHistoryPointSchema
>;

export const DistributionSliceSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  amountCents: NonNegativeCentsSchema,
  shareRatio: z.number().min(0).max(1),
});

export type DistributionSliceDto = z.infer<typeof DistributionSliceSchema>;

export const DashboardAccountSummarySchema = z.object({
  accountId: z.string().uuid(),
  name: z.string().min(1),
  institution: z.string().min(1),
  type: AccountTypeSchema,
  closingBalanceCents: CentsSchema,
  isClosed: z.boolean(),
});

export type DashboardAccountSummaryDto = z.infer<
  typeof DashboardAccountSummarySchema
>;

export const GetDashboardSnapshotResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  range: ChartRangeSchema,
  hasData: z.boolean(),
  pendingCloseMonth: YearMonthSchema.nullable(),
  kpis: z.object({
    netWorthCents: CentsSchema,
    netWorthMoMDeltaCents: CentsSchema.nullable(),
    netWorthMoMDeltaRatio: z.number().nullable(),
    hasEstimatedValues: z.boolean(),
    liquidityCents: CentsSchema,
    liquidityShareRatio: z.number().nullable(),
    portfolioCents: NonNegativeCentsSchema,
    portfolioGainLossCents: CentsSchema,
    portfolioGainLossRatio: z.number().nullable(),
    monthlySavingsCents: CentsSchema,
    savingsRateRatio: z.number().nullable(),
    savingsReferenceMonth: YearMonthSchema.nullable(),
    isSavingsMonthClosed: z.boolean(),
  }),
  netWorthHistory: z.array(NetWorthHistoryPointSchema),
  distribution: z.object({
    totalPositiveAssetsCents: NonNegativeCentsSchema,
    byAssetType: z.array(DistributionSliceSchema),
    byInstitution: z.array(DistributionSliceSchema),
  }),
  goalsPulse: z.object({
    year: z.number().int(),
    totalGoalsCount: z.number().int().min(0),
    topGoals: z.array(GoalDtoSchema).max(4),
  }),
  accountsSummary: z.array(DashboardAccountSummarySchema),
});

export type GetDashboardSnapshotResponseDto = z.infer<
  typeof GetDashboardSnapshotResponseSchema
>;
