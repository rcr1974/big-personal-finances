import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import type { AppEnv } from "@/infrastructure/http/types";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ONE_MEGABYTE = 1024 * 1024;
const TEN_MEGABYTES = 10 * 1024 * 1024;
const BACKUP_LARGE_PAYLOAD_PATHS = new Set([
  "/api/backup/preview",
  "/api/backup/import",
]);

export interface SecurityOptions {
  allowedPort: number;
  allowTestHost: boolean;
}

export function createSecureHeadersMiddleware(): MiddlewareHandler<AppEnv> {
  return secureHeaders({
    xContentTypeOptions: "nosniff",
    xFrameOptions: "DENY",
    referrerPolicy: "no-referrer",
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  });
}

export function createHostValidationMiddleware(
  options: SecurityOptions,
): MiddlewareHandler<AppEnv> {
  const allowedHosts = new Set<string>([
    `127.0.0.1:${options.allowedPort}`,
    `localhost:${options.allowedPort}`,
  ]);

  if (options.allowTestHost) {
    allowedHosts.add("localhost");
    allowedHosts.add("127.0.0.1");
  }

  return async (c, next) => {
    const headerHost = c.req.header("host");
    const host = (headerHost ?? new URL(c.req.url).host).toLowerCase();

    if (!allowedHosts.has(host)) {
      return c.json(
        createApiErrorPayload("FORBIDDEN", "Cabecera Host no permitida."),
        403,
      );
    }

    await next();
    return undefined;
  };
}

export function createCsrfMiddleware(
  allowedPort: number,
): MiddlewareHandler<AppEnv> {
  const allowedOrigins = new Set<string>([
    `http://127.0.0.1:${allowedPort}`,
    `http://localhost:${allowedPort}`,
  ]);

  if (process.env.NODE_ENV !== "production") {
    allowedOrigins.add("http://127.0.0.1:5173");
    allowedOrigins.add("http://localhost:5173");
  }

  return async (c, next) => {
    if (!WRITE_METHODS.has(c.req.method.toUpperCase())) {
      await next();
      return undefined;
    }

    const clientHeader = c.req.header("x-cierre-client");
    if (clientHeader !== "web") {
      return c.json(
        createApiErrorPayload(
          "FORBIDDEN",
          "Cabecera X-Cierre-Client ausente o inválida.",
        ),
        403,
      );
    }

    const origin = c.req.header("origin");
    if (origin !== undefined && !allowedOrigins.has(origin)) {
      return c.json(
        createApiErrorPayload("FORBIDDEN", "Origen de la petición no permitido."),
        403,
      );
    }

    await next();
    return undefined;
  };
}

export function createApiBodyLimitMiddleware(): MiddlewareHandler<AppEnv> {
  const defaultBodyLimit = bodyLimit({
    maxSize: ONE_MEGABYTE,
    onError: (c) =>
      c.json(
        createApiErrorPayload(
          "PAYLOAD_TOO_LARGE",
          "El tamaño de la petición supera el límite permitido (1 MB).",
        ),
        413,
      ),
  });

  return async (c, next) => {
    if (
      c.req.method.toUpperCase() === "POST" &&
      BACKUP_LARGE_PAYLOAD_PATHS.has(c.req.path)
    ) {
      await next();
      return undefined;
    }
    return defaultBodyLimit(c, next);
  };
}

export function createBackupBodyLimitMiddleware(): MiddlewareHandler<AppEnv> {
  return bodyLimit({
    maxSize: TEN_MEGABYTES,
    onError: (c) =>
      c.json(
        createApiErrorPayload(
          "PAYLOAD_TOO_LARGE",
          "El tamaño de la copia de seguridad supera el límite permitido (10 MB).",
        ),
        413,
      ),
  });
}
