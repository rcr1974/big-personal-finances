import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { SESSION_COOKIE_NAME } from "@/infrastructure/http/middleware/session-auth";
import type { AppEnv } from "@/infrastructure/http/types";

export function createAuthRoutes(sessionToken: string): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post("/bootstrap", (c) => {
    setCookie(c, SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "Strict",
      path: "/",
    });
    return c.body(null, 204);
  });

  return router;
}
