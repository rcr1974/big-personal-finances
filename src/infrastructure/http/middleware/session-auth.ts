import crypto from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import type { AppEnv } from "@/infrastructure/http/types";

export const LOCAL_USER_ID = "local-user";
export const SESSION_COOKIE_NAME = "cierre_session";

function tokensMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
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
  sessionToken: string,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (isPublicApiRoute(c.req.method, c.req.path)) {
      await next();
      return undefined;
    }

    const cookieToken = getCookie(c, SESSION_COOKIE_NAME);
    if (cookieToken === undefined || !tokensMatch(cookieToken, sessionToken)) {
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
