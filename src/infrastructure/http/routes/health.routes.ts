import { Hono } from "hono";
import type { AppEnv } from "@/infrastructure/http/types";
import { HealthResponseSchema } from "@/shared/contracts/health.contract";

export const APP_VERSION = "1.0.0";

export function createHealthRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", (c) => {
    const payload = HealthResponseSchema.parse({
      status: "ok",
      version: APP_VERSION,
      timestamp: new Date().toISOString(),
    });
    return c.json(payload, 200);
  });

  return router;
}
