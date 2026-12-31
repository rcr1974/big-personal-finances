import { Hono } from "hono";
import type { MonthlyCloseUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  CloseEmptyMonthInputSchema,
  CloseEmptyMonthResponseSchema,
  ExecuteMonthlyCloseResponseSchema,
  GetMonthlyCloseDraftQuerySchema,
  GetMonthlyCloseDraftResponseSchema,
  MonthlyClosePayloadSchema,
  PreviewMonthlyCloseResponseSchema,
  SaveMonthlyCloseDraftResponseSchema,
  SuggestMonthlyCloseValuationsInputSchema,
  SuggestMonthlyCloseValuationsResponseSchema,
} from "@/shared/contracts/monthly-close.contract";

function nonEmptyQueryParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createMonthlyCloseRoutes(
  useCases: MonthlyCloseUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/draft", async (c) => {
    const userId = c.get("userId");
    const query = GetMonthlyCloseDraftQuerySchema.parse({
      yearMonth: nonEmptyQueryParam(c.req.query("yearMonth")),
    });

    const result = await useCases.getDraft.execute(userId, query.yearMonth);

    return sendValidatedJson(c, GetMonthlyCloseDraftResponseSchema, result, 200);
  });

  router.post("/preview", async (c) => {
    const userId = c.get("userId");
    const payload = await parseJsonBody(c, MonthlyClosePayloadSchema);

    const result = await useCases.preview.execute(userId, payload);

    return sendValidatedJson(c, PreviewMonthlyCloseResponseSchema, result, 200);
  });

  router.put("/draft", async (c) => {
    const userId = c.get("userId");
    const payload = await parseJsonBody(c, MonthlyClosePayloadSchema);

    const result = await useCases.saveDraft.execute(userId, payload);

    return sendValidatedJson(c, SaveMonthlyCloseDraftResponseSchema, result, 200);
  });

  router.post("/execute", async (c) => {
    const userId = c.get("userId");
    const payload = await parseJsonBody(c, MonthlyClosePayloadSchema);

    const result = await useCases.execute.execute(userId, payload);

    return sendValidatedJson(c, ExecuteMonthlyCloseResponseSchema, result, 200);
  });

  router.post("/close-empty", async (c) => {
    const userId = c.get("userId");
    const payload = await parseJsonBody(c, CloseEmptyMonthInputSchema);

    const result = await useCases.closeEmpty.execute(userId, payload);

    return sendValidatedJson(c, CloseEmptyMonthResponseSchema, result, 200);
  });

  router.post("/suggest-valuations", async (c) => {
    const userId = c.get("userId");
    const payload = await parseJsonBody(
      c,
      SuggestMonthlyCloseValuationsInputSchema,
    );

    const result = await useCases.suggestValuations.execute(userId, payload);

    return sendValidatedJson(
      c,
      SuggestMonthlyCloseValuationsResponseSchema,
      result,
      200,
    );
  });

  return router;
}
