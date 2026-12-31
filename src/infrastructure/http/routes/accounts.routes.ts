import { Hono } from "hono";
import type { AccountsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  AccountDtoSchema,
  CreateAccountInputSchema,
  ListAccountsQuerySchema,
  ListAccountsResponseSchema,
  UpdateAccountInputSchema,
} from "@/shared/contracts/accounts.contract";
import { UuidParamSchema } from "@/shared/contracts/common.contract";

export function createAccountsRoutes(
  useCases: AccountsUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const query = ListAccountsQuerySchema.parse({
      includeArchived: c.req.query("includeArchived"),
    });

    const result = await useCases.list.execute(userId, {
      includeArchived: query.includeArchived,
    });

    return sendValidatedJson(c, ListAccountsResponseSchema, result, 200);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateAccountInputSchema);

    const created = await useCases.create.execute(userId, input);

    return sendValidatedJson(c, AccountDtoSchema, created, 201);
  });

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const accountId = UuidParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateAccountInputSchema);

    const updated = await useCases.update.execute(userId, accountId, input);

    return sendValidatedJson(c, AccountDtoSchema, updated, 200);
  });

  router.post("/:id/archive", async (c) => {
    const userId = c.get("userId");
    const accountId = UuidParamSchema.parse(c.req.param("id"));

    const archived = await useCases.archive.execute(userId, accountId);

    return sendValidatedJson(c, AccountDtoSchema, archived, 200);
  });

  router.post("/:id/unarchive", async (c) => {
    const userId = c.get("userId");
    const accountId = UuidParamSchema.parse(c.req.param("id"));

    const unarchived = await useCases.unarchive.execute(userId, accountId);

    return sendValidatedJson(c, AccountDtoSchema, unarchived, 200);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const accountId = UuidParamSchema.parse(c.req.param("id"));

    await useCases.remove.execute(userId, accountId);

    return c.body(null, 204);
  });

  return router;
}
