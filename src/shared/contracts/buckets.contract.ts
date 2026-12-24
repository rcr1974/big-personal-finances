import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import {
  AccountTypeSchema,
  BucketRebalanceStatusSchema,
  PatrimonialBucketSchema,
  VehicleTypeSchema,
} from "./enums.contract";

export const KidRiskLevelSchema = z
  .number()
  .int("El nivel KID debe ser un número entero entre 0 y 7")
  .min(0, "El nivel KID mínimo es 0")
  .max(7, "El nivel KID máximo es 7");

export type KidRiskLevel = z.infer<typeof KidRiskLevelSchema>;

export const BucketBpsSchema = z
  .number()
  .int("Debe expresarse en puntos básicos enteros")
  .min(0, "Mínimo 0,00%")
  .max(10000, "Máximo 100,00%");

export const SignedBpsSchema = z.number().int().min(-1000000).max(1000000);

export const WeightedKidHundredthsSchema = z.number().int().min(0).max(700);

export const BucketAssetItemSchema = z.object({
  assetKind: z.enum(["account", "vehicle"]),
  id: z.string().uuid(),
  name: z.string().min(1),
  institution: z.string().min(1),
  assetType: z.union([AccountTypeSchema, VehicleTypeSchema]),
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
  valueCents: CentsSchema,
  shareBps: BucketBpsSchema,
  isEstimated: z.boolean(),
});

export type BucketAssetItemDto = z.infer<typeof BucketAssetItemSchema>;

export const BucketRowDtoSchema = z.object({
  bucketKey: PatrimonialBucketSchema,
  order: z.number().int().min(1).max(4),
  label: z.string().min(1),
  shortLabel: z.string().min(1),
  description: z.string().min(1),
  actualValueCents: CentsSchema,
  actualBps: BucketBpsSchema,
  targetBps: BucketBpsSchema,
  toleranceBps: BucketBpsSchema,
  deviationBps: SignedBpsSchema,
  targetValueCents: CentsSchema,
  suggestedAdjustmentCents: CentsSchema,
  status: BucketRebalanceStatusSchema,
  weightedKidHundredths: WeightedKidHundredthsSchema.nullable(),
  kidCoverageBps: BucketBpsSchema,
  assetsCount: z.number().int().min(0),
  assets: z.array(BucketAssetItemSchema),
});

export type BucketRowDto = z.infer<typeof BucketRowDtoSchema>;

export const UnassignedBucketSummarySchema = z.object({
  valueCents: CentsSchema,
  shareBps: BucketBpsSchema,
  assetsCount: z.number().int().min(0),
  assets: z.array(BucketAssetItemSchema),
});

export type UnassignedBucketSummaryDto = z.infer<
  typeof UnassignedBucketSummarySchema
>;

export const BucketAnnualPerformanceCellSchema = z.object({
  gainLossCents: CentsSchema,
  returnBps: SignedBpsSchema.nullable(),
  endingValueCents: CentsSchema,
  hasEstimatedValues: z.boolean(),
});

export type BucketAnnualPerformanceCellDto = z.infer<
  typeof BucketAnnualPerformanceCellSchema
>;

export const BucketAnnualPerformanceRowSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  isYtd: z.boolean(),
  asOfMonth: YearMonthSchema,
  byBucket: z.object({
    safety_liquidity: BucketAnnualPerformanceCellSchema,
    defensive_income: BucketAnnualPerformanceCellSchema,
    liquid_growth: BucketAnnualPerformanceCellSchema,
    alternatives_illiquid: BucketAnnualPerformanceCellSchema,
    unassigned: BucketAnnualPerformanceCellSchema,
  }),
  total: BucketAnnualPerformanceCellSchema,
});

export type BucketAnnualPerformanceRowDto = z.infer<
  typeof BucketAnnualPerformanceRowSchema
>;

export const BucketsOverviewResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  hasData: z.boolean(),
  hasCustomTargets: z.boolean(),
  kpis: z.object({
    totalPositiveAssetsCents: CentsSchema,
    activeAccountsCount: z.number().int().min(0),
    activeVehiclesCount: z.number().int().min(0),
    rebalanceRequiredCount: z.number().int().min(0).max(4),
    maxAbsDeviationBucketKey: PatrimonialBucketSchema.nullable(),
    maxAbsDeviationBps: SignedBpsSchema.nullable(),
    weightedKidHundredths: WeightedKidHundredthsSchema.nullable(),
    kidCoverageBps: BucketBpsSchema,
    unassignedAssetsCount: z.number().int().min(0),
    unassignedValueCents: CentsSchema,
    missingKidAssetsCount: z.number().int().min(0),
    ytdYear: z.number().int().min(2000).max(2100),
    ytdReturnBps: SignedBpsSchema.nullable(),
    ytdGainLossCents: CentsSchema,
  }),
  buckets: z.array(BucketRowDtoSchema).length(4),
  unassigned: UnassignedBucketSummarySchema,
  allAssignableAssets: z.array(BucketAssetItemSchema),
  annualPerformance: z.array(BucketAnnualPerformanceRowSchema),
});

export type BucketsOverviewResponseDto = z.infer<
  typeof BucketsOverviewResponseSchema
>;

export const BucketTargetInputItemSchema = z.object({
  bucketKey: PatrimonialBucketSchema,
  targetBps: BucketBpsSchema,
  toleranceBps: BucketBpsSchema,
});

export type BucketTargetInputItem = z.infer<typeof BucketTargetInputItemSchema>;

export const UpdateBucketTargetsInputSchema = z
  .object({
    targets: z.array(BucketTargetInputItemSchema).length(4),
  })
  .superRefine((data, ctx) => {
    const keys = new Set(data.targets.map((item) => item.bucketKey));
    if (keys.size !== 4) {
      ctx.addIssue({
        code: "custom",
        message: "Deben especificarse exactamente los 4 cubos sin duplicados",
        path: ["targets"],
      });
    }
    const sum = data.targets.reduce((acc, item) => acc + item.targetBps, 0);
    if (sum !== 10000) {
      ctx.addIssue({
        code: "custom",
        message:
          "La suma de los porcentajes objetivo debe ser exactamente 100,00%",
        path: ["targets"],
      });
    }
  });

export type UpdateBucketTargetsInput = z.input<
  typeof UpdateBucketTargetsInputSchema
>;

export const UpdateBucketTargetsResponseSchema = z.object({
  targets: z.array(
    BucketTargetInputItemSchema.extend({
      updatedAt: z.string().datetime(),
    }),
  ),
});

export type UpdateBucketTargetsResponseDto = z.infer<
  typeof UpdateBucketTargetsResponseSchema
>;

export const BulkAssignBucketItemSchema = z
  .object({
    assetKind: z.enum(["account", "vehicle"]),
    id: z.string().uuid(),
    bucketKey: PatrimonialBucketSchema.nullable().optional(),
    kidRiskLevel: KidRiskLevelSchema.nullable().optional(),
  })
  .refine(
    (item) => item.bucketKey !== undefined || item.kidRiskLevel !== undefined,
    { message: "Debe indicar cubo o nivel KID para actualizar el activo" },
  );

export type BulkAssignBucketItem = z.input<typeof BulkAssignBucketItemSchema>;

export const BulkAssignBucketsInputSchema = z.object({
  assignments: z
    .array(BulkAssignBucketItemSchema)
    .min(1, "Debe incluir al menos un activo")
    .max(200, "Máximo 200 activos por operación"),
});

export type BulkAssignBucketsInput = z.input<
  typeof BulkAssignBucketsInputSchema
>;

export const BulkAssignBucketsResponseSchema = z.object({
  updatedAccountsCount: z.number().int().min(0),
  updatedVehiclesCount: z.number().int().min(0),
});

export type BulkAssignBucketsResponseDto = z.infer<
  typeof BulkAssignBucketsResponseSchema
>;
