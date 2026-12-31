import { Hono } from "hono";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import { httpLogger } from "@/infrastructure/http/logger";
import type { AppEnv } from "@/infrastructure/http/types";
import { ShutdownResponseSchema } from "@/shared/contracts/shutdown.contract";

export interface ShutdownRoutesOptions {
  onShutdown?: (() => void | Promise<void>) | undefined;
  delayMs?: number | undefined;
}

const DEFAULT_SHUTDOWN_DELAY_MS = 100;

export function createShutdownRoutes(
  options: ShutdownRoutesOptions = {},
): Hono<AppEnv> {
  const routes = new Hono<AppEnv>();
  const delayMs = options.delayMs ?? DEFAULT_SHUTDOWN_DELAY_MS;
  let shutdownScheduled = false;

  routes.post("/", (c) => {
    if (!shutdownScheduled && options.onShutdown !== undefined) {
      shutdownScheduled = true;
      const callback = options.onShutdown;
      setTimeout(() => {
        void Promise.resolve(callback()).catch((error: unknown) => {
          httpLogger.error("shutdown_callback_failed", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
        });
      }, delayMs);
    }

    return sendValidatedJson(
      c,
      ShutdownResponseSchema,
      { shuttingDown: true },
      200,
    );
  });

  return routes;
}
