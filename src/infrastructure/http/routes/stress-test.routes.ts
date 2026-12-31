import { Hono, type Context } from "hono";
import { ValidationError } from "@/domain/errors/DomainError";
import type { StressTestUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { UuidParamSchema } from "@/shared/contracts/common.contract";
import {
  CreateCustomStressCrisisInputSchema,
  CustomStressCrisisDtoSchema,
  EvaluateStressTestInputSchema,
  EvaluateStressTestResponseSchema,
  StressTestAssumptionDtoSchema,
  UpdateCustomStressCrisisInputSchema,
  UpsertStressTestAssumptionInputSchema,
  type EvaluateStressTestInput,
} from "@/shared/contracts/stress-test.contract";

async function parseOptionalEvaluateBody(
  c: Context<AppEnv>,
): Promise<EvaluateStressTestInput> {
  const rawText = await c.req.text();
  if (rawText.trim().length === 0) {
    return {};
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new ValidationError("El cuerpo de la solicitud debe ser JSON válido.");
  }

  return EvaluateStressTestInputSchema.parse(parsedJson);
}

export function createStressTestRoutes(
  useCases: StressTestUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post("/evaluate", async (c) => {
    const userId = c.get("userId");
    const input = await parseOptionalEvaluateBody(c);
    const result = await useCases.evaluate.execute(userId, input);
    return sendValidatedJson(c, EvaluateStressTestResponseSchema, result, 200);
  });

  router.put("/assumptions/:vehicleId", async (c) => {
    const userId = c.get("userId");
    const vehicleId = UuidParamSchema.parse(c.req.param("vehicleId"));
    const input = await parseJsonBody(c, UpsertStressTestAssumptionInputSchema);
    const saved = await useCases.upsertAssumption.execute(
      userId,
      vehicleId,
      input,
    );
    return sendValidatedJson(c, StressTestAssumptionDtoSchema, saved, 200);
  });

  router.delete("/assumptions/:vehicleId", async (c) => {
    const userId = c.get("userId");
    const vehicleId = UuidParamSchema.parse(c.req.param("vehicleId"));
    await useCases.deleteAssumption.execute(userId, vehicleId);
    return c.body(null, 204);
  });

  router.post("/custom-crises", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateCustomStressCrisisInputSchema);
    const created = await useCases.createCustomCrisis.execute(userId, input);
    return sendValidatedJson(c, CustomStressCrisisDtoSchema, created, 201);
  });

  router.patch("/custom-crises/:id", async (c) => {
    const userId = c.get("userId");
    const crisisId = UuidParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateCustomStressCrisisInputSchema);
    const updated = await useCases.updateCustomCrisis.execute(
      userId,
      crisisId,
      input,
    );
    return sendValidatedJson(c, CustomStressCrisisDtoSchema, updated, 200);
  });

  router.delete("/custom-crises/:id", async (c) => {
    const userId = c.get("userId");
    const crisisId = UuidParamSchema.parse(c.req.param("id"));
    await useCases.deleteCustomCrisis.execute(userId, crisisId);
    return c.body(null, 204);
  });

  return router;
}
