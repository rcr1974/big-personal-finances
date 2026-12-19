import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { ChartRangeSchema } from "./monthly-flows.contract";
import { TransactionDtoSchema } from "./transactions.contract";
import {
  InfoUnitsSchema,
  NonNegativeCentsSchema,
  VehicleDtoSchema,
} from "./vehicles.contract";

export const ValuationDtoSchema = z.object({
  id: z.string().uuid(),
  vehicleId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: z.string().nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  monthlyChangeCents: CentsSchema.nullable(),
  monthlyChangeRatio: z.number().nullable(),
  updatedAt: z.string().datetime(),
});

export type ValuationDto = z.infer<typeof ValuationDtoSchema>;

export const UpsertValuationInputSchema = z.object({
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: InfoUnitsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
});

export type UpsertValuationInput = z.input<typeof UpsertValuationInputSchema>;

export const PortfolioQuerySchema = z.object({
  asOfMonth: YearMonthSchema.optional(),
  range: ChartRangeSchema.optional().default("1y"),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export type PortfolioQuery = z.infer<typeof PortfolioQuerySchema>;

export const VehicleDetailQuerySchema = z.object({
  asOfMonth: YearMonthSchema.optional(),
  range: ChartRangeSchema.optional().default("1y"),
});

export type VehicleDetailQuery = z.infer<typeof VehicleDetailQuerySchema>;

export const PortfolioPositionDtoSchema = z.object({
  vehicle: VehicleDtoSchema,
  currentValueCents: NonNegativeCentsSchema,
  netContributedCents: CentsSchema,
  gainLossCents: CentsSchema,
  gainLossRatio: z.number().nullable(),
  weightRatio: z.number().nullable(),
  isEstimated: z.boolean(),
  lastValuationMonth: YearMonthSchema.nullable(),
});

export type PortfolioPositionDto = z.infer<typeof PortfolioPositionDtoSchema>;

export const PortfolioHistoryPointSchema = z.object({
  yearMonth: YearMonthSchema,
  totalValueCents: NonNegativeCentsSchema,
  netContributedCents: CentsSchema,
  gainLossCents: CentsSchema,
  gainLossRatio: z.number().nullable(),
  isEstimated: z.boolean(),
});

export type PortfolioHistoryPointDto = z.infer<
  typeof PortfolioHistoryPointSchema
>;

export const GetPortfolioOverviewResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  range: ChartRangeSchema,
  kpis: z.object({
    totalValueCents: NonNegativeCentsSchema,
    netContributedCents: CentsSchema,
    gainLossCents: CentsSchema,
    gainLossRatio: z.number().nullable(),
    hasEstimatedPositions: z.boolean(),
  }),
  positions: z.array(PortfolioPositionDtoSchema),
  portfolioHistory: z.array(PortfolioHistoryPointSchema),
});

export type GetPortfolioOverviewResponseDto = z.infer<
  typeof GetPortfolioOverviewResponseSchema
>;

export const VehicleHistoryPointSchema = PortfolioHistoryPointSchema.extend({
  monthlyChangeCents: CentsSchema.nullable(),
});

export type VehicleHistoryPointDto = z.infer<typeof VehicleHistoryPointSchema>;

export const GetVehicleDetailResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  range: ChartRangeSchema,
  position: PortfolioPositionDtoSchema,
  vehicleHistory: z.array(VehicleHistoryPointSchema),
  valuations: z.array(ValuationDtoSchema),
  transactions: z.array(TransactionDtoSchema),
});

export type GetVehicleDetailResponseDto = z.infer<
  typeof GetVehicleDetailResponseSchema
>;
