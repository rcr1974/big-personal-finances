import { Hono } from "hono";
import type { TransactionsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { UuidParamSchema } from "@/shared/contracts/common.contract";
import {
  ListTransactionsQuerySchema,
  ListTransactionsResponseSchema,
  RecordTransactionInputSchema,
  TransactionDtoSchema,
  UpdateTransactionInputSchema,
} from "@/shared/contracts/transactions.contract";

function nonEmptyQueryParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createTransactionsRoutes(
  useCases: TransactionsUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const query = ListTransactionsQuerySchema.parse({
      fromDate: nonEmptyQueryParam(c.req.query("fromDate")),
      toDate: nonEmptyQueryParam(c.req.query("toDate")),
      type: nonEmptyQueryParam(c.req.query("type")),
      accountId: nonEmptyQueryParam(c.req.query("accountId")),
      vehicleId: nonEmptyQueryParam(c.req.query("vehicleId")),
    });

    const result = await useCases.list.execute(userId, query);

    return sendValidatedJson(c, ListTransactionsResponseSchema, result, 200);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, RecordTransactionInputSchema);

    const created = await useCases.record.execute(userId, input);

    return sendValidatedJson(c, TransactionDtoSchema, created, 201);
  });

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const transactionId = UuidParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateTransactionInputSchema);

    const updated = await useCases.update.execute(userId, transactionId, input);

    return sendValidatedJson(c, TransactionDtoSchema, updated, 200);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const transactionId = UuidParamSchema.parse(c.req.param("id"));

    await useCases.remove.execute(userId, transactionId);

    return c.body(null, 204);
  });

  return router;
}
