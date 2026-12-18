import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { AccountTypeSchema } from "./enums.contract";

export const ChartRangeSchema = z.enum(["6m", "1y", "all"]);
export type ChartRange = z.infer<typeof ChartRangeSchema>;

export const NonNegativeFlowCentsSchema = CentsSchema.min(
  0,
  "El importe no puede ser negativo",
);

export const MonthlyFlowRowDtoSchema = z.object({
  accountId: z.string().uuid(),
  accountName: z.string().min(1),
  institution: z.string().min(1),
  accountType: AccountTypeSchema,
  isArchived: z.boolean(),
  yearMonth: YearMonthSchema,
  openingBalanceCents: CentsSchema,
  incomeCents: NonNegativeFlowCentsSchema,
  expenseCents: NonNegativeFlowCentsSchema,
  netCapitalMovementsCents: CentsSchema,
  adjustmentCents: CentsSchema,
  closingBalanceCents: CentsSchema,
  isClosed: z.boolean(),
});

export type MonthlyFlowRowDto = z.infer<typeof MonthlyFlowRowDtoSchema>;

export const GetMonthlyFlowsQuerySchema = z.object({
  yearMonth: YearMonthSchema,
});

export const GetMonthlyFlowsResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  rows: z.array(MonthlyFlowRowDtoSchema),
  totals: z.object({
    openingBalanceCents: CentsSchema,
    incomeCents: NonNegativeFlowCentsSchema,
    expenseCents: NonNegativeFlowCentsSchema,
    netCapitalMovementsCents: CentsSchema,
    adjustmentCents: CentsSchema,
    closingBalanceCents: CentsSchema,
    netSavingsCents: CentsSchema,
    savingsRateRatio: z.number().nullable(),
  }),
  isMonthClosed: z.boolean(),
});

export type GetMonthlyFlowsResponseDto = z.infer<
  typeof GetMonthlyFlowsResponseSchema
>;

export const UpsertMonthlyFlowInputSchema = z.object({
  incomeCents: NonNegativeFlowCentsSchema,
  expenseCents: NonNegativeFlowCentsSchema,
  adjustmentCents: CentsSchema,
});

export type UpsertMonthlyFlowInput = z.infer<
  typeof UpsertMonthlyFlowInputSchema
>;

export const RetroactiveWarningSchema = z.object({
  code: z.literal("LATER_ADJUSTMENTS_AFFECTED"),
  yearMonth: YearMonthSchema,
  message: z.string().min(1),
});

export type RetroactiveWarningDto = z.infer<typeof RetroactiveWarningSchema>;

export const UpsertMonthlyFlowResponseSchema = z.object({
  row: MonthlyFlowRowDtoSchema,
  warnings: z.array(RetroactiveWarningSchema),
});

export type UpsertMonthlyFlowResponseDto = z.infer<
  typeof UpsertMonthlyFlowResponseSchema
>;

export const GetMonthlyFlowsHistoryQuerySchema = z.object({
  range: ChartRangeSchema.optional().default("1y"),
});

export const MonthlyFlowHistoryPointSchema = z.object({
  yearMonth: YearMonthSchema,
  incomeCents: NonNegativeFlowCentsSchema,
  expenseCents: NonNegativeFlowCentsSchema,
  netSavingsCents: CentsSchema,
  savingsRateRatio: z.number().nullable(),
  isClosed: z.boolean(),
});

export type MonthlyFlowHistoryPointDto = z.infer<
  typeof MonthlyFlowHistoryPointSchema
>;

export const GetMonthlyFlowsHistoryResponseSchema = z.object({
  range: ChartRangeSchema,
  points: z.array(MonthlyFlowHistoryPointSchema),
});

export type GetMonthlyFlowsHistoryResponseDto = z.infer<
  typeof GetMonthlyFlowsHistoryResponseSchema
>;
