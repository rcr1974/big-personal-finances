import { Hono } from "hono";
import { z } from "zod";
import type { MonthlyFlowsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { YearMonthSchema } from "@/shared/contracts/common.contract";
import {
  GetMonthlyFlowsHistoryQuerySchema,
  GetMonthlyFlowsHistoryResponseSchema,
  GetMonthlyFlowsQuerySchema,
  GetMonthlyFlowsResponseSchema,
  UpsertMonthlyFlowInputSchema,
  UpsertMonthlyFlowResponseSchema,
} from "@/shared/contracts/monthly-flows.contract";

const AccountIdParamSchema = z.string().uuid("ID de cuenta no válido");

function nonEmptyQueryParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createMonthlyFlowsRoutes(
  useCases: MonthlyFlowsUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const query = GetMonthlyFlowsQuerySchema.parse({
      yearMonth: c.req.query("yearMonth"),
    });

    const result = await useCases.getByMonth.execute(userId, query.yearMonth);

    return sendValidatedJson(c, GetMonthlyFlowsResponseSchema, result, 200);
  });

  router.get("/history", async (c) => {
    const userId = c.get("userId");
    const query = GetMonthlyFlowsHistoryQuerySchema.parse({
      range: nonEmptyQueryParam(c.req.query("range")),
    });

    const result = await useCases.getHistory.execute(userId, query.range);

    return sendValidatedJson(
      c,
      GetMonthlyFlowsHistoryResponseSchema,
      result,
      200,
    );
  });

  router.put("/:accountId/:yearMonth", async (c) => {
    const userId = c.get("userId");
    const accountId = AccountIdParamSchema.parse(c.req.param("accountId"));
    const yearMonth = YearMonthSchema.parse(c.req.param("yearMonth"));
    const input = await parseJsonBody(c, UpsertMonthlyFlowInputSchema);

    const result = await useCases.upsert.execute(
      userId,
      accountId,
      yearMonth,
      input,
    );

    return sendValidatedJson(c, UpsertMonthlyFlowResponseSchema, result, 200);
  });

  return router;
}
