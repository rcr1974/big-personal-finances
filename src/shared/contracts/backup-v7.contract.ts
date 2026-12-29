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

export const BackupStressTestAssumptionSchema = z.object({
  id: UuidParamSchema,
  vehicleId: UuidParamSchema,
  mode: StressTestEstimationModeSchema,
  proxyKey: StressTestProxyKeySchema.nullable(),
  manualSensitivityBps: ManualSensitivityBpsSchema.nullable(),
  manualCrisisShockBps: ManualCrisisShockBpsSchema.nullable(),
  notes: z.string().max(STRESS_NOTES_MAX_LENGTH).nullable(),
  updatedAt: z.string().datetime(),
});

export type BackupStressTestAssumptionDto = z.infer<
  typeof BackupStressTestAssumptionSchema
>;

export const BackupCustomStressCrisisSchema = z.object({
  id: UuidParamSchema,
  ...CustomStressCrisisFieldsShape,
  description: z.string().max(STRESS_NOTES_MAX_LENGTH).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type BackupCustomStressCrisisDto = z.infer<
  typeof BackupCustomStressCrisisSchema
>;
