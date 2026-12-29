import { z } from "zod";
import { UuidParamSchema } from "./common.contract";
import {
  StressTestEstimationModeSchema,
  StressTestProxyKeySchema,
} from "./enums.contract";
import {
  CustomStressCrisisFieldsShape,
  ManualCrisisShockBpsSchema,
  ManualSensitivityBpsSchema,
  STRESS_NOTES_MAX_LENGTH,
} from "./stress-test.contract";

export const BackupStressTestAssumptionSchema = z
  .object({
    id: UuidParamSchema,
    vehicleId: UuidParamSchema,
    mode: StressTestEstimationModeSchema,
    proxyKey: StressTestProxyKeySchema.nullable(),
    manualSensitivityBps: ManualSensitivityBpsSchema.nullable(),
    manualCrisisShockBps: ManualCrisisShockBpsSchema.nullable(),
    notes: z.string().max(STRESS_NOTES_MAX_LENGTH).nullable(),
    updatedAt: z.string().datetime(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "proxy" && data.proxyKey === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["proxyKey"],
        message: "El proxy de categoría es obligatorio cuando el modo es proxy.",
      });
    }
    if (data.mode === "manual") {
      if (data.manualSensitivityBps === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["manualSensitivityBps"],
          message:
            "La sensibilidad manual es obligatoria cuando el modo es manual.",
        });
      }
      if (data.manualCrisisShockBps === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["manualCrisisShockBps"],
          message:
            "La caída manual en crisis es obligatoria cuando el modo es manual.",
        });
      }
    }
  });

export type BackupStressTestAssumptionDto = z.infer<
  typeof BackupStressTestAssumptionSchema
>;

export const BackupCustomStressCrisisSchema = z
  .object({
    id: UuidParamSchema,
    ...CustomStressCrisisFieldsShape,
    description: z.string().max(STRESS_NOTES_MAX_LENGTH).nullable(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .refine((data) => data.troughMonth >= data.peakMonth, {
    path: ["troughMonth"],
    message: "El mes valle debe ser igual o posterior al mes pico.",
  });

export type BackupCustomStressCrisisDto = z.infer<
  typeof BackupCustomStressCrisisSchema
>;
