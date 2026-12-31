import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import { httpLogger } from "@/infrastructure/http/logger";
import {
  BOOTSTRAP_NONCE_HEADER,
  SESSION_COOKIE_NAME,
  type SessionManager,
} from "@/infrastructure/http/middleware/session-auth";
import type { AppEnv } from "@/infrastructure/http/types";

export function createAuthRoutes(sessionManager: SessionManager): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post("/bootstrap", (c) => {
    const providedNonce = c.req.header(BOOTSTRAP_NONCE_HEADER);
    const currentCookie = getCookie(c, SESSION_COOKIE_NAME);
    const result = sessionManager.bootstrap(providedNonce, currentCookie);

    if (!result.ok) {
      httpLogger.warn("auth_bootstrap_rejected", {
        method: c.req.method,
        path: c.req.path,
      });
      return c.json(
        createApiErrorPayload(
          "UNAUTHORIZED",
          "Token de arranque no válido o ya consumido.",
        ),
        401,
      );
    }

    const isSecure = c.req.url.startsWith("https://");
    setCookie(c, SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      sameSite: "Strict",
      secure: isSecure,
      path: "/",
    });
    return c.body(null, 204);
  });

  router.post("/logout", (c) => {
    const currentCookie = getCookie(c, SESSION_COOKIE_NAME);
    sessionManager.revoke(currentCookie);
    const isSecure = c.req.url.startsWith("https://");
    setCookie(c, SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "Strict",
      secure: isSecure,
      path: "/",
      maxAge: 0,
    });
    httpLogger.info("auth_logout", { path: c.req.path });
    return c.body(null, 204);
  });

  return router;
}
