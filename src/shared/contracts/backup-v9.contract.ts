import { z } from "zod";
import { UuidParamSchema } from "./common.contract";
import { MAX_RETIREMENT_SCENARIOS } from "./retirement.constants";
import { RetirementScenarioFieldsShape } from "./retirement-scenario.contract";

export const BACKUP_RETIREMENT_SCENARIOS_MAX = MAX_RETIREMENT_SCENARIOS;

export const BackupRetirementScenarioSchema = z.object({
  id: UuidParamSchema,
  ...RetirementScenarioFieldsShape,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type BackupRetirementScenarioDto = z.infer<
  typeof BackupRetirementScenarioSchema
>;
