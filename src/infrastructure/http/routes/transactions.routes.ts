import { Hono } from "hono";
import type { TransactionsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  RecordTransactionInputSchema,
  TransactionDtoSchema,
} from "@/shared/contracts/transactions.contract";

export function createTransactionsRoutes(
  useCases: TransactionsUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, RecordTransactionInputSchema);

    const created = await useCases.record.execute(userId, input);

    return c.json(TransactionDtoSchema.parse(created), 201);
  });

  return router;
}
