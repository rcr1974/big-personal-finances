import type { Context, MiddlewareHandler } from "hono";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import { httpLogger } from "@/infrastructure/http/logger";
import type { AppEnv } from "@/infrastructure/http/types";

export type RateLimitBucket =
  | "api_general"
  | "auth_bootstrap"
  | "market_data"
  | "suggest_valuations"
  | "backup"
  | "settings_destructive"
  | "shutdown"
  | "reports"
  | "compute_heavy"
  | "static_assets";

export interface RateLimitRule {
  readonly maxRequests: number;
  readonly windowMs: number;
}

export interface RateLimitConfig {
  readonly enabled?: boolean;
  readonly now?: () => number;
  readonly overrides?: Partial<Record<RateLimitBucket, RateLimitRule>>;
}

export interface RateLimitMiddlewareOptions {
  readonly bucket: string;
  readonly maxRequests: number;
  readonly windowMs: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
  readonly keyFn?: (c: Context<AppEnv>) => string;
}

interface WindowEntry {
  count: number;
  resetAtMs: number;
}

const DEFAULT_MAX_ENTRIES = 1_000;

export const DEFAULT_RATE_LIMIT_RULES: Readonly<
  Record<RateLimitBucket, RateLimitRule>
> = {
  api_general: { maxRequests: 1_200, windowMs: 60_000 },
  auth_bootstrap: { maxRequests: 60, windowMs: 60_000 },
  market_data: { maxRequests: 60, windowMs: 60_000 },
  suggest_valuations: { maxRequests: 20, windowMs: 60_000 },
  backup: { maxRequests: 20, windowMs: 60_000 },
  settings_destructive: { maxRequests: 20, windowMs: 60_000 },
  shutdown: { maxRequests: 10, windowMs: 60_000 },
  reports: { maxRequests: 30, windowMs: 60_000 },
  compute_heavy: { maxRequests: 60, windowMs: 60_000 },
  static_assets: { maxRequests: 600, windowMs: 60_000 },
};

function defaultRateLimitKey(c: Context<AppEnv>): string {
  const userId = c.get("userId");
  return typeof userId === "string" && userId.length > 0
    ? `user:${userId}`
    : "local-client";
}

function pruneEntries(
  store: Map<string, WindowEntry>,
  nowMs: number,
  maxEntries: number,
): void {
  for (const [key, entry] of store) {
    if (entry.resetAtMs <= nowMs) {
      store.delete(key);
    }
  }

  while (store.size >= maxEntries) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    store.delete(oldestKey);
  }
}

export function createRateLimitMiddleware(
  options: RateLimitMiddlewareOptions,
): MiddlewareHandler<AppEnv> {
  const store = new Map<string, WindowEntry>();
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const now = options.now ?? (() => Date.now());
  const keyFn = options.keyFn ?? defaultRateLimitKey;

  return async (c, next) => {
    const nowMs = now();
    const key = keyFn(c);
    const existing = store.get(key);

    if (existing === undefined || existing.resetAtMs <= nowMs) {
      if (store.size >= maxEntries) {
        pruneEntries(store, nowMs, maxEntries);
      }
      store.set(key, {
        count: 1,
        resetAtMs: nowMs + options.windowMs,
      });
      await next();
      return undefined;
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existing.resetAtMs - nowMs) / 1_000),
      );
      httpLogger.warn("rate_limited", {
        bucket: options.bucket,
        method: c.req.method,
        path: c.req.path,
        retryAfterSeconds,
      });
      c.header("Retry-After", String(retryAfterSeconds));
      return c.json(
        createApiErrorPayload(
          "TOO_MANY_REQUESTS",
          "Demasiadas solicitudes. Espera unos instantes antes de reintentar.",
          { retryAfterSeconds },
        ),
        429,
      );
    }

    existing.count += 1;
    await next();
    return undefined;
  };
}
