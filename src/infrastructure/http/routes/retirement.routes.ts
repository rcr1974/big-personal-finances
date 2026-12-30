import { Hono } from "hono";
import type { RetirementUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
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
    return c.json(GetRetirementDefaultsResponseSchema.parse(defaults), 200);
  });

  router.post("/evaluate", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, EvaluateRetirementInputSchema);
    const result = await useCases.evaluate.execute(userId, input);
    return c.json(EvaluateRetirementResponseSchema.parse(result), 200);
  });

  router.post("/convert-pension", async (c) => {
    const input = await parseJsonBody(c, ConvertRetirementPensionInputSchema);
    const result = useCases.convertPension.execute(input);
    return c.json(ConvertRetirementPensionResponseSchema.parse(result), 200);
  });

  router.get("/scenarios", async (c) => {
    const userId = c.get("userId");
    const list = await useCases.listScenarios.execute(userId);
    return c.json(ListRetirementScenariosResponseSchema.parse(list), 200);
  });

  router.post("/scenarios", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateRetirementScenarioInputSchema);
    const created = await useCases.createScenario.execute(userId, input);
    return c.json(RetirementScenarioDtoSchema.parse(created), 201);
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
    return c.json(RetirementScenarioDtoSchema.parse(updated), 200);
  });

  router.delete("/scenarios/:id", async (c) => {
    const userId = c.get("userId");
    const scenarioId = UuidParamSchema.parse(c.req.param("id"));
    await useCases.deleteScenario.execute(userId, scenarioId);
    return c.body(null, 204);
  });

  return router;
}
