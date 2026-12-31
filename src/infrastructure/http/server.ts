import fs from "node:fs";
import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type Context } from "hono";
import type { AppContainer } from "@/infrastructure/di/container";
import {
  createApiErrorPayload,
  errorHandler,
} from "@/infrastructure/http/error-handler";
import {
  DEFAULT_RATE_LIMIT_RULES,
  createRateLimitMiddleware,
  type RateLimitBucket,
  type RateLimitConfig,
} from "@/infrastructure/http/middleware/rate-limit";
import {
  createApiBodyLimitMiddleware,
  createHostValidationMiddleware,
  createNoStoreCacheMiddleware,
  createPostAuthCsrfMiddleware,
  createPreAuthCsrfMiddleware,
  createSecureHeadersMiddleware,
} from "@/infrastructure/http/middleware/security";
import {
  createSessionAuthMiddleware,
  createSessionManager,
  rotateSessionCookie,
  type SessionLifecycleOptions,
} from "@/infrastructure/http/middleware/session-auth";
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
import { createReportsRoutes } from "@/infrastructure/http/routes/reports.routes";
import { createRetirementRoutes } from "@/infrastructure/http/routes/retirement.routes";
import { createSettingsRoutes } from "@/infrastructure/http/routes/settings.routes";
import { createShutdownRoutes } from "@/infrastructure/http/routes/shutdown.routes";
import { createStressTestRoutes } from "@/infrastructure/http/routes/stress-test.routes";
import { createTransactionsRoutes } from "@/infrastructure/http/routes/transactions.routes";
import { createValuationsRoutes } from "@/infrastructure/http/routes/valuations.routes";
import { createVehiclesRoutes } from "@/infrastructure/http/routes/vehicles.routes";
import { createWatchlistRoutes } from "@/infrastructure/http/routes/watchlist.routes";
import type { AppEnv } from "@/infrastructure/http/types";

export interface CreateAppOptions {
  sessionToken: string;
  bootstrapNonce?: string;
  session?: SessionLifecycleOptions;
  container?: AppContainer;
  allowedPort?: number;
  allowTestHost?: boolean;
  allowDevOrigins?: boolean;
  rateLimit?: RateLimitConfig;
  onShutdown?: () => void | Promise<void>;
  shutdownDelayMs?: number;
  staticDir?: string;
}

function buildBucketRateLimiter(
  bucket: RateLimitBucket,
  config?: RateLimitConfig,
) {
  const rule = config?.overrides?.[bucket] ?? DEFAULT_RATE_LIMIT_RULES[bucket];
  return createRateLimitMiddleware({
    bucket,
    maxRequests: rule.maxRequests,
    windowMs: rule.windowMs,
    ...(config?.now !== undefined ? { now: config.now } : {}),
  });
}

function registerPostAuthRateLimits(
  app: Hono<AppEnv>,
  config?: RateLimitConfig,
): void {
  if (config?.enabled === false) {
    return;
  }

  const apiGeneralLimiter = buildBucketRateLimiter("api_general", config);
  app.use("/api/*", async (c, next) => {
    if (c.req.path === "/api/health" || c.req.path === "/api/auth/bootstrap") {
      await next();
      return undefined;
    }
    return apiGeneralLimiter(c, next);
  });

  app.use("/api/market-data/*", buildBucketRateLimiter("market_data", config));
  app.use(
    "/api/monthly-close/suggest-valuations",
    buildBucketRateLimiter("suggest_valuations", config),
  );
  app.use("/api/backup/*", buildBucketRateLimiter("backup", config));
  const settingsDestructiveLimiter = buildBucketRateLimiter(
    "settings_destructive",
    config,
  );
  app.use("/api/settings/reset", settingsDestructiveLimiter);
  app.use("/api/settings/demo-data", settingsDestructiveLimiter);
  app.use("/api/shutdown", buildBucketRateLimiter("shutdown", config));
  app.use("/api/reports/*", buildBucketRateLimiter("reports", config));
  const computeHeavyLimiter = buildBucketRateLimiter("compute_heavy", config);
  app.use("/api/retirement/evaluate", computeHeavyLimiter);
  app.use("/api/stress-test/evaluate", computeHeavyLimiter);
  app.use("/api/instruments/*/import-csv/*", computeHeavyLimiter);
  app.use("/api/watchlist/*/import-csv/*", computeHeavyLimiter);
}

const DEFAULT_PORT = 3456;

function registerContainerApiRoutes(
  app: Hono<AppEnv>,
  container: AppContainer,
  onSessionRotate: (c: Context<AppEnv>) => void,
): void {
  app.route("/api/accounts", createAccountsRoutes(container.useCases.accounts));
  app.route(
    "/api/monthly-flows",
    createMonthlyFlowsRoutes(container.useCases.monthlyFlows),
  );
  app.route("/api/vehicles", createVehiclesRoutes(container.useCases.vehicles));
  app.route(
    "/api/transactions",
    createTransactionsRoutes(container.useCases.transactions),
  );
  app.route(
    "/api/valuations",
    createValuationsRoutes(container.useCases.valuations),
  );
  app.route(
    "/api/portfolio",
    createPortfolioRoutes(container.useCases.portfolio),
  );
  app.route(
    "/api/monthly-close",
    createMonthlyCloseRoutes(container.useCases.monthlyClose),
  );
  app.route("/api/goals", createGoalsRoutes(container.useCases.goals));
  app.route(
    "/api/dashboard",
    createDashboardRoutes(container.useCases.dashboard),
  );
  app.route(
    "/api/settings",
    createSettingsRoutes(container.useCases.settings, { onSessionRotate }),
  );
  app.route(
    "/api/backup",
    createBackupRoutes(container.useCases.backup, { onSessionRotate }),
  );
  app.route(
    "/api/instruments",
    createInstrumentsRoutes(container.useCases.instruments),
  );
  app.route(
    "/api/watchlist",
    createWatchlistRoutes(container.useCases.watchlist),
  );
  app.route("/api/buckets", createBucketsRoutes(container.useCases.buckets));
  app.route(
    "/api/market-data",
    createMarketDataRoutes(container.useCases.marketData),
  );
  app.route("/api/reports", createReportsRoutes(container.useCases.reports));
  app.route(
    "/api/retirement",
    createRetirementRoutes(container.useCases.retirement),
  );
  app.route(
    "/api/stress-test",
    createStressTestRoutes(container.useCases.stressTest),
  );
}

function decodeSafeStaticPath(reqPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(reqPath);
  } catch {
    return null;
  }

  if (decoded.includes("\0") || decoded.includes("\\")) {
    return null;
  }

  const segments = decoded.split("/").filter((segment) => segment.length > 0);
  if (segments.some((segment) => segment.startsWith("."))) {
    return null;
  }

  return decoded;
}

function isRealPathInsideRoot(
  realStaticDir: string,
  decodedPath: string,
): boolean {
  const candidatePath = path.resolve(realStaticDir, `.${decodedPath}`);
  const rootPrefix = realStaticDir.endsWith(path.sep)
    ? realStaticDir
    : `${realStaticDir}${path.sep}`;

  if (candidatePath !== realStaticDir && !candidatePath.startsWith(rootPrefix)) {
    return false;
  }

  if (!fs.existsSync(candidatePath)) {
    return true;
  }

  try {
    const resolvedReal = fs.realpathSync(candidatePath);
    return (
      resolvedReal === realStaticDir || resolvedReal.startsWith(rootPrefix)
    );
  } catch {
    return false;
  }
}

function registerStaticSpaServing(
  app: Hono<AppEnv>,
  staticDir: string,
  rateLimit?: RateLimitConfig,
): void {
  const resolvedStaticDir = path.resolve(staticDir);
  const realStaticDir = fs.existsSync(resolvedStaticDir)
    ? fs.realpathSync(resolvedStaticDir)
    : resolvedStaticDir;
  const indexHtmlPath = path.join(realStaticDir, "index.html");
  const cachedIndexHtml = fs.existsSync(indexHtmlPath)
    ? fs.readFileSync(indexHtmlPath, "utf8")
    : null;
  const staticMiddleware = serveStatic({ root: realStaticDir });
  const staticRateLimiter =
    rateLimit?.enabled === false
      ? null
      : buildBucketRateLimiter("static_assets", rateLimit);

  if (staticRateLimiter !== null) {
    app.use("*", async (c, next) => {
      if (
        c.req.path === "/api" ||
        c.req.path.startsWith("/api/") ||
        (c.req.method !== "GET" && c.req.method !== "HEAD")
      ) {
        await next();
        return undefined;
      }
      return staticRateLimiter(c, next);
    });
  }

  app.use("*", async (c, next) => {
    if (c.req.path === "/api" || c.req.path.startsWith("/api/")) {
      await next();
      return undefined;
    }
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      await next();
      return undefined;
    }

    const decodedPath = decodeSafeStaticPath(c.req.path);
    if (decodedPath === null || !isRealPathInsideRoot(realStaticDir, decodedPath)) {
      return c.text("Not Found", 404);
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

    if (decodeSafeStaticPath(c.req.path) === null || cachedIndexHtml === null) {
      return c.text("Not Found", 404);
    }

    return c.html(cachedIndexHtml, 200);
  });
}

export function createApp(options: CreateAppOptions): Hono<AppEnv> {
  const allowedPort = options.allowedPort ?? DEFAULT_PORT;
  const allowTestHost =
    options.allowTestHost ?? process.env.NODE_ENV === "test";
  const allowDevOrigins = options.allowDevOrigins ?? false;
  const sessionManager = createSessionManager({
    sessionToken: options.sessionToken,
    ...(options.bootstrapNonce !== undefined
      ? { bootstrapNonce: options.bootstrapNonce }
      : {}),
    ...options.session,
  });

  const app = new Hono<AppEnv>();

  app.onError(errorHandler);
  app.use("*", createSecureHeadersMiddleware());
  app.use("*", createHostValidationMiddleware({ allowedPort, allowTestHost }));
  app.use("/api/*", createNoStoreCacheMiddleware());
  app.use(
    "/api/*",
    createPreAuthCsrfMiddleware({ allowedPort, allowDevOrigins }),
  );
  if (options.rateLimit?.enabled !== false) {
    app.use(
      "/api/auth/bootstrap",
      buildBucketRateLimiter("auth_bootstrap", options.rateLimit),
    );
  }
  app.use("/api/*", createSessionAuthMiddleware(sessionManager));
  app.use(
    "/api/*",
    createPostAuthCsrfMiddleware({ allowedPort, allowDevOrigins }),
  );
  registerPostAuthRateLimits(app, options.rateLimit);
  app.use("/api/*", createApiBodyLimitMiddleware());

  app.route("/api/health", createHealthRoutes());
  app.route("/api/auth", createAuthRoutes(sessionManager));
  app.route(
    "/api/shutdown",
    createShutdownRoutes({
      onShutdown: options.onShutdown,
      delayMs: options.shutdownDelayMs,
    }),
  );

  if (options.container !== undefined) {
    registerContainerApiRoutes(app, options.container, (c) =>
      rotateSessionCookie(c, sessionManager),
    );
  }

  if (options.staticDir !== undefined) {
    registerStaticSpaServing(app, options.staticDir, options.rateLimit);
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
