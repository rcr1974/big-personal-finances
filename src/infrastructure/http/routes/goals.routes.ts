import { Hono } from "hono";
import { z } from "zod";
import type { GoalsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  CreateGoalInputSchema,
  GetAnnualGoalsQuerySchema,
  GetAnnualGoalsResponseSchema,
  GoalDtoSchema,
  UpdateGoalInputSchema,
} from "@/shared/contracts/goals.contract";

const GoalIdParamSchema = z.string().uuid("ID de objetivo no válido");

function nonEmptyQueryParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createGoalsRoutes(useCases: GoalsUseCases): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const query = GetAnnualGoalsQuerySchema.parse({
      year: nonEmptyQueryParam(c.req.query("year")),
    });

    const result = await useCases.getAnnual.execute(userId, {
      year: query.year,
    });

    return sendValidatedJson(c, GetAnnualGoalsResponseSchema, result, 200);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateGoalInputSchema);

    const created = await useCases.create.execute(userId, input);

    return sendValidatedJson(c, GoalDtoSchema, created, 201);
  });

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const goalId = GoalIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateGoalInputSchema);

    const updated = await useCases.update.execute(userId, goalId, input);

    return sendValidatedJson(c, GoalDtoSchema, updated, 200);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const goalId = GoalIdParamSchema.parse(c.req.param("id"));

    await useCases.remove.execute(userId, goalId);

    return c.body(null, 204);
  });

  return router;
}
