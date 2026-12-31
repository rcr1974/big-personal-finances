import { Hono } from "hono";
import type { RetirementUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { UuidParamSchema } from "@/shared/contracts/common.contract";
import {
  ConvertRetirementPensionInputSchema,
  ConvertRetirementPensionResponseSchema,
  CreateRetirementScenarioInputSchema,
  EvaluateRetirementInputSchema,
  EvaluateRetirementResponseSchema,
  GetRetirementDefaultsResponseSchema,
  ListRetirementScenariosResponseSchema,
  RetirementScenarioDtoSchema,
  UpdateRetirementScenarioInputSchema,
} from "@/shared/contracts/retirement.contract";

export function createRetirementRoutes(
  useCases: RetirementUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/defaults", async (c) => {
    const userId = c.get("userId");
    const defaults = await useCases.getDefaults.execute(userId);
    return sendValidatedJson(
      c,
      GetRetirementDefaultsResponseSchema,
      defaults,
      200,
    );
  });

  router.post("/evaluate", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, EvaluateRetirementInputSchema);
    const result = await useCases.evaluate.execute(userId, input);
    return sendValidatedJson(c, EvaluateRetirementResponseSchema, result, 200);
  });

  router.post("/convert-pension", async (c) => {
    const input = await parseJsonBody(c, ConvertRetirementPensionInputSchema);
    const result = useCases.convertPension.execute(input);
    return sendValidatedJson(
      c,
      ConvertRetirementPensionResponseSchema,
      result,
      200,
    );
  });

  router.get("/scenarios", async (c) => {
    const userId = c.get("userId");
    const list = await useCases.listScenarios.execute(userId);
    return sendValidatedJson(
      c,
      ListRetirementScenariosResponseSchema,
      list,
      200,
    );
  });

  router.post("/scenarios", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateRetirementScenarioInputSchema);
    const created = await useCases.createScenario.execute(userId, input);
    return sendValidatedJson(c, RetirementScenarioDtoSchema, created, 201);
  });

  router.patch("/scenarios/:id", async (c) => {
    const userId = c.get("userId");
    const scenarioId = UuidParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateRetirementScenarioInputSchema);
    const updated = await useCases.updateScenario.execute(
      userId,
      scenarioId,
      input,
    );
    return sendValidatedJson(c, RetirementScenarioDtoSchema, updated, 200);
  });

  router.delete("/scenarios/:id", async (c) => {
    const userId = c.get("userId");
    const scenarioId = UuidParamSchema.parse(c.req.param("id"));
    await useCases.deleteScenario.execute(userId, scenarioId);
    return c.body(null, 204);
  });

  return router;
}
