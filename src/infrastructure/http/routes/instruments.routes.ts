import { Hono } from "hono";
import type { InstrumentsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  AnalysisInstrumentDtoSchema,
  CreateAnalysisInstrumentInputSchema,
  ListAnalysisInstrumentsResponseSchema,
  UpdateAnalysisInstrumentInputSchema,
} from "@/shared/contracts/instruments.contract";

export function createInstrumentsRoutes(
  useCases: InstrumentsUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.list.execute(userId);
    return c.json(ListAnalysisInstrumentsResponseSchema.parse(result), 200);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateAnalysisInstrumentInputSchema);
    const created = await useCases.create.execute(userId, input);
    return c.json(AnalysisInstrumentDtoSchema.parse(created), 201);
  });

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = c.req.param("id");
    const input = await parseJsonBody(c, UpdateAnalysisInstrumentInputSchema);
    const updated = await useCases.update.execute(userId, instrumentId, input);
    return c.json(AnalysisInstrumentDtoSchema.parse(updated), 200);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = c.req.param("id");
    await useCases.remove.execute(userId, instrumentId);
    return c.body(null, 204);
  });

  return router;
}
