import crypto from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import { httpLogger } from "@/infrastructure/http/logger";
import type { AppEnv } from "@/infrastructure/http/types";

export const LOCAL_USER_ID = "local-user";
export const SESSION_COOKIE_NAME = "cierre_session";
export const BOOTSTRAP_NONCE_HEADER = "x-cierre-bootstrap-nonce";
export const MIN_SECRET_LENGTH = 32;

export interface SessionManagerOptions {
  sessionToken: string;
  bootstrapNonce?: string;
}

export interface SessionManager {
  isValidSession(cookieToken: string | undefined): boolean;
  bootstrap(
    providedNonce: string | undefined,
    currentCookie: string | undefined,
  ): { ok: true; token: string } | { ok: false };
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

export function createSessionManager(
  options: SessionManagerOptions,
): SessionManager {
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

  let activeToken: string | null = options.sessionToken;
  const requiredNonce = options.bootstrapNonce;
  let nonceConsumed = false;

  const isValidSession = (cookieToken: string | undefined): boolean => {
    if (cookieToken === undefined || activeToken === null) {
      return false;
    }
    return tokensMatch(cookieToken, activeToken);
  };

  return {
    isValidSession,

    bootstrap(providedNonce, currentCookie) {
      if (isValidSession(currentCookie) && currentCookie !== undefined) {
        return { ok: true, token: currentCookie };
      }

      if (requiredNonce !== undefined) {
        if (
          nonceConsumed ||
          providedNonce === undefined ||
          !tokensMatch(providedNonce, requiredNonce)
        ) {
          return { ok: false };
        }
        nonceConsumed = true;
        activeToken = crypto.randomBytes(32).toString("hex");
        return { ok: true, token: activeToken };
      }

      if (activeToken === null) {
        activeToken = crypto.randomBytes(32).toString("hex");
      }
      return { ok: true, token: activeToken };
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
