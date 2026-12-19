import { Hono } from "hono";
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
          console.error(
            "[cierre-api] Error ejecutando el cierre ordenado:",
            error,
          );
        });
      }, delayMs);
    }

    const payload = ShutdownResponseSchema.parse({ shuttingDown: true });
    return c.json(payload, 200);
  });

  return routes;
}
