import fs from "node:fs";
import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import type { AppContainer } from "@/infrastructure/di/container";
import {
  createApiErrorPayload,
  errorHandler,
} from "@/infrastructure/http/error-handler";
import {
  createApiBodyLimitMiddleware,
  createCsrfMiddleware,
  createHostValidationMiddleware,
  createSecureHeadersMiddleware,
} from "@/infrastructure/http/middleware/security";
import { createSessionAuthMiddleware } from "@/infrastructure/http/middleware/session-auth";
import { createAccountsRoutes } from "@/infrastructure/http/routes/accounts.routes";
import { createAuthRoutes } from "@/infrastructure/http/routes/auth.routes";
import { createBackupRoutes } from "@/infrastructure/http/routes/backup.routes";
import { createBucketsRoutes } from "@/infrastructure/http/routes/buckets.routes";
import { createDashboardRoutes } from "@/infrastructure/http/routes/dashboard.routes";
import { createGoalsRoutes } from "@/infrastructure/http/routes/goals.routes";
import { createHealthRoutes } from "@/infrastructure/http/routes/health.routes";
import { createInstrumentsRoutes } from "@/infrastructure/http/routes/instruments.routes";
import { createMarketDataRoutes } from "@/infrastructure/http/routes/market-data.routes";
import { createMonthlyCloseRoutes } from "@/infrastructure/http/routes/monthly-close.routes";
import { createMonthlyFlowsRoutes } from "@/infrastructure/http/routes/monthly-flows.routes";
import { createPortfolioRoutes } from "@/infrastructure/http/routes/portfolio.routes";
import { createSettingsRoutes } from "@/infrastructure/http/routes/settings.routes";
import { createShutdownRoutes } from "@/infrastructure/http/routes/shutdown.routes";
import { createTransactionsRoutes } from "@/infrastructure/http/routes/transactions.routes";
import { createValuationsRoutes } from "@/infrastructure/http/routes/valuations.routes";
import { createVehiclesRoutes } from "@/infrastructure/http/routes/vehicles.routes";
import { createWatchlistRoutes } from "@/infrastructure/http/routes/watchlist.routes";
import type { AppEnv } from "@/infrastructure/http/types";

export interface CreateAppOptions {
  sessionToken: string;
  container?: AppContainer;
  allowedPort?: number;
  allowTestHost?: boolean;
  onShutdown?: () => void | Promise<void>;
  shutdownDelayMs?: number;
  staticDir?: string;
}

const DEFAULT_PORT = 3456;

export function createApp(options: CreateAppOptions): Hono<AppEnv> {
  const allowedPort = options.allowedPort ?? DEFAULT_PORT;
  const allowTestHost =
    options.allowTestHost ?? process.env.NODE_ENV === "test";

  const app = new Hono<AppEnv>();

  app.onError(errorHandler);
  app.use("*", createSecureHeadersMiddleware());
  app.use(
    "*",
    createHostValidationMiddleware({ allowedPort, allowTestHost }),
  );
  app.use("/api/*", createApiBodyLimitMiddleware());
  app.use("/api/*", createCsrfMiddleware(allowedPort));
  app.use("/api/*", createSessionAuthMiddleware(options.sessionToken));

  app.route("/api/health", createHealthRoutes());
  app.route("/api/auth", createAuthRoutes(options.sessionToken));
  app.route(
    "/api/shutdown",
    createShutdownRoutes({
      onShutdown: options.onShutdown,
      delayMs: options.shutdownDelayMs,
    }),
  );

  if (options.container !== undefined) {
    app.route(
      "/api/accounts",
      createAccountsRoutes(options.container.useCases.accounts),
    );
    app.route(
      "/api/monthly-flows",
      createMonthlyFlowsRoutes(options.container.useCases.monthlyFlows),
    );
    app.route(
      "/api/vehicles",
      createVehiclesRoutes(options.container.useCases.vehicles),
    );
    app.route(
      "/api/transactions",
      createTransactionsRoutes(options.container.useCases.transactions),
    );
    app.route(
      "/api/valuations",
      createValuationsRoutes(options.container.useCases.valuations),
    );
    app.route(
      "/api/portfolio",
      createPortfolioRoutes(options.container.useCases.portfolio),
    );
    app.route(
      "/api/monthly-close",
      createMonthlyCloseRoutes(options.container.useCases.monthlyClose),
    );
    app.route("/api/goals", createGoalsRoutes(options.container.useCases.goals));
    app.route(
      "/api/dashboard",
      createDashboardRoutes(options.container.useCases.dashboard),
    );
    app.route(
      "/api/settings",
      createSettingsRoutes(options.container.useCases.settings),
    );
    app.route(
      "/api/backup",
      createBackupRoutes(options.container.useCases.backup),
    );
    app.route(
      "/api/instruments",
      createInstrumentsRoutes(options.container.useCases.instruments),
    );
    app.route(
      "/api/watchlist",
      createWatchlistRoutes(options.container.useCases.watchlist),
    );
    app.route(
      "/api/buckets",
      createBucketsRoutes(options.container.useCases.buckets),
    );
    app.route(
      "/api/market-data",
      createMarketDataRoutes(options.container.useCases.marketData),
    );
  }

  if (options.staticDir !== undefined) {
    const resolvedStaticDir = path.resolve(options.staticDir);
    const indexHtmlPath = path.join(resolvedStaticDir, "index.html");
    const staticMiddleware = serveStatic({ root: resolvedStaticDir });

    app.use("*", async (c, next) => {
      if (c.req.path === "/api" || c.req.path.startsWith("/api/")) {
        await next();
        return undefined;
      }
      if (c.req.method !== "GET" && c.req.method !== "HEAD") {
        await next();
        return undefined;
      }
      return staticMiddleware(c, next);
    });

    app.get("*", async (c, next) => {
      if (
        c.req.path === "/api" ||
        c.req.path.startsWith("/api/") ||
        c.req.path.startsWith("/assets/")
      ) {
        await next();
        return undefined;
      }

      try {
        const html = await fs.promises.readFile(indexHtmlPath, "utf8");
        return c.html(html, 200);
      } catch {
        await next();
        return undefined;
      }
    });
  }

  app.notFound((c) => {
    if (c.req.path === "/api" || c.req.path.startsWith("/api/")) {
      return c.json(
        createApiErrorPayload("NOT_FOUND", "Ruta de API no encontrada."),
        404,
      );
    }
    return c.text("Not Found", 404);
  });

  return app;
}
