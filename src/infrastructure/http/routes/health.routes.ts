import { Hono } from "hono";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { HealthResponseSchema } from "@/shared/contracts/health.contract";

export const APP_VERSION = "1.0.0";

export function createHealthRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", (c) =>
    sendValidatedJson(
      c,
      HealthResponseSchema,
      {
        status: "ok",
        version: APP_VERSION,
        timestamp: new Date().toISOString(),
      },
      200,
    ),
  );

  return router;
}
