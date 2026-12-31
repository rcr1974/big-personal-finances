import crypto from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import { httpLogger } from "@/infrastructure/http/logger";
import type { AppEnv } from "@/infrastructure/http/types";

export const LOCAL_USER_ID = "local-user";
export const SESSION_COOKIE_NAME = "cierre_session";
export const BOOTSTRAP_NONCE_HEADER = "x-cierre-bootstrap-nonce";
export const MIN_SECRET_LENGTH = 32;
export const DEFAULT_BOOTSTRAP_NONCE_TTL_MS = 5 * 60 * 1_000;
export const DEFAULT_SESSION_IDLE_TTL_MS = 8 * 60 * 60 * 1_000;
export const DEFAULT_SESSION_ABSOLUTE_TTL_MS = 24 * 60 * 60 * 1_000;

export interface SessionLifecycleOptions {
  readonly now?: () => number;
  readonly bootstrapNonceTtlMs?: number;
  readonly sessionIdleTtlMs?: number;
  readonly sessionAbsoluteTtlMs?: number;
}

export interface SessionManagerOptions extends SessionLifecycleOptions {
  sessionToken: string;
  bootstrapNonce?: string;
}

export interface SessionManager {
  isValidSession(cookieToken: string | undefined): boolean;
  bootstrap(
    providedNonce: string | undefined,
    currentCookie: string | undefined,
  ): { ok: true; token: string } | { ok: false };
  rotate(cookieToken: string | undefined): string | null;
  revoke(cookieToken: string | undefined): void;
}

function tokensMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
}

function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function assertPositiveTtl(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} debe ser un número positivo.`);
  }
}

function validateSessionOptions(options: SessionManagerOptions): {
  bootstrapNonceTtlMs: number;
  sessionIdleTtlMs: number;
  sessionAbsoluteTtlMs: number;
} {
  if (options.sessionToken.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `sessionToken debe tener al menos ${MIN_SECRET_LENGTH} caracteres.`,
    );
  }
  if (
    options.bootstrapNonce !== undefined &&
    options.bootstrapNonce.length < MIN_SECRET_LENGTH
  ) {
    throw new Error(
      `bootstrapNonce debe tener al menos ${MIN_SECRET_LENGTH} caracteres.`,
    );
  }

  const bootstrapNonceTtlMs =
    options.bootstrapNonceTtlMs ?? DEFAULT_BOOTSTRAP_NONCE_TTL_MS;
  const sessionIdleTtlMs =
    options.sessionIdleTtlMs ?? DEFAULT_SESSION_IDLE_TTL_MS;
  const sessionAbsoluteTtlMs =
    options.sessionAbsoluteTtlMs ?? DEFAULT_SESSION_ABSOLUTE_TTL_MS;

  assertPositiveTtl(bootstrapNonceTtlMs, "bootstrapNonceTtlMs");
  assertPositiveTtl(sessionIdleTtlMs, "sessionIdleTtlMs");
  assertPositiveTtl(sessionAbsoluteTtlMs, "sessionAbsoluteTtlMs");

  return { bootstrapNonceTtlMs, sessionIdleTtlMs, sessionAbsoluteTtlMs };
}

export function setSessionCookie(c: Context<AppEnv>, token: string): void {
  const isSecure = c.req.url.startsWith("https://");
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Strict",
    secure: isSecure,
    path: "/",
  });
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  const isSecure = c.req.url.startsWith("https://");
  setCookie(c, SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "Strict",
    secure: isSecure,
    path: "/",
    maxAge: 0,
  });
}

export function rotateSessionCookie(
  c: Context<AppEnv>,
  sessionManager: SessionManager,
): void {
  const currentCookie = getCookie(c, SESSION_COOKIE_NAME);
  const rotatedToken = sessionManager.rotate(currentCookie);
  if (rotatedToken !== null) {
    setSessionCookie(c, rotatedToken);
    httpLogger.info("auth_session_rotated", { path: c.req.path });
  }
}

export function createSessionManager(
  options: SessionManagerOptions,
): SessionManager {
  const { bootstrapNonceTtlMs, sessionIdleTtlMs, sessionAbsoluteTtlMs } =
    validateSessionOptions(options);
  const now = options.now ?? (() => Date.now());
  const createdAtMs = now();

  let activeToken: string | null = options.sessionToken;
  let sessionCreatedAtMs = createdAtMs;
  let sessionLastActivityAtMs = createdAtMs;
  const requiredNonce = options.bootstrapNonce;
  const nonceExpiresAtMs =
    requiredNonce !== undefined ? createdAtMs + bootstrapNonceTtlMs : null;
  let nonceConsumed = false;

  const isExpired = (nowMs: number): boolean => {
    if (activeToken === null) {
      return true;
    }
    if (nowMs - sessionCreatedAtMs >= sessionAbsoluteTtlMs) {
      return true;
    }
    return nowMs - sessionLastActivityAtMs >= sessionIdleTtlMs;
  };

  const issueFreshToken = (nowMs: number): string => {
    activeToken = generateSessionToken();
    sessionCreatedAtMs = nowMs;
    sessionLastActivityAtMs = nowMs;
    return activeToken;
  };

  const isValidSession = (cookieToken: string | undefined): boolean => {
    if (cookieToken === undefined || activeToken === null) {
      return false;
    }
    const nowMs = now();
    if (isExpired(nowMs)) {
      activeToken = null;
      return false;
    }
    if (!tokensMatch(cookieToken, activeToken)) {
      return false;
    }
    sessionLastActivityAtMs = nowMs;
    return true;
  };

  return {
    isValidSession,

    bootstrap(providedNonce, currentCookie) {
      if (isValidSession(currentCookie) && currentCookie !== undefined) {
        return { ok: true, token: currentCookie };
      }

      const nowMs = now();
      if (requiredNonce !== undefined) {
        const nonceExpired =
          nonceExpiresAtMs !== null && nowMs >= nonceExpiresAtMs;
        if (
          nonceConsumed ||
          nonceExpired ||
          providedNonce === undefined ||
          !tokensMatch(providedNonce, requiredNonce)
        ) {
          return { ok: false };
        }
        nonceConsumed = true;
        return { ok: true, token: issueFreshToken(nowMs) };
      }

      if (activeToken === null || isExpired(nowMs)) {
        return { ok: true, token: issueFreshToken(nowMs) };
      }
      sessionLastActivityAtMs = nowMs;
      return { ok: true, token: activeToken };
    },

    rotate(cookieToken) {
      if (!isValidSession(cookieToken)) {
        return null;
      }
      return issueFreshToken(now());
    },

    revoke(cookieToken) {
      if (isValidSession(cookieToken)) {
        activeToken = null;
      }
    },
  };
}

function isPublicApiRoute(method: string, path: string): boolean {
  const normalizedMethod = method.toUpperCase();
  if (normalizedMethod === "GET" && path === "/api/health") {
    return true;
  }
  if (normalizedMethod === "POST" && path === "/api/auth/bootstrap") {
    return true;
  }
  return false;
}

export function createSessionAuthMiddleware(
  sessionManager: SessionManager,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (isPublicApiRoute(c.req.method, c.req.path)) {
      await next();
      return undefined;
    }

    const cookieToken = getCookie(c, SESSION_COOKIE_NAME);
    if (!sessionManager.isValidSession(cookieToken)) {
      httpLogger.warn("auth_unauthorized", {
        method: c.req.method,
        path: c.req.path,
      });
      return c.json(
        createApiErrorPayload(
          "UNAUTHORIZED",
          "Sesión local no válida o expirada.",
        ),
        401,
      );
    }

    c.set("userId", LOCAL_USER_ID);
    await next();
    return undefined;
  };
}
