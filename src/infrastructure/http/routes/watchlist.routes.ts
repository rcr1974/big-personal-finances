import { Hono } from "hono";
import { z } from "zod";
import type { WatchlistUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  CreateWatchlistInstrumentInputSchema,
  ListWatchlistInstrumentsResponseSchema,
  UpdateWatchlistInstrumentInputSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";

const WatchlistIdParamSchema = z
  .string()
  .uuid("Identificador de instrumento de Watchlist no válido");

export function createWatchlistRoutes(
  useCases: WatchlistUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.list.execute(userId);
    return c.json(ListWatchlistInstrumentsResponseSchema.parse(result), 200);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateWatchlistInstrumentInputSchema);
    const created = await useCases.create.execute(userId, input);
    return c.json(WatchlistInstrumentDtoSchema.parse(created), 201);
  });

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateWatchlistInstrumentInputSchema);
    const updated = await useCases.update.execute(userId, instrumentId, input);
    return c.json(WatchlistInstrumentDtoSchema.parse(updated), 200);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    await useCases.remove.execute(userId, instrumentId);
    return c.body(null, 204);
  });

  return router;
}
