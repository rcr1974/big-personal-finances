import type { Context, MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import { httpLogger } from "@/infrastructure/http/logger";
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

export interface CsrfOptions {
  allowedPort: number;
  allowDevOrigins: boolean;
}

function buildAllowedHosts(options: SecurityOptions): Set<string> {
  const allowedHosts = new Set<string>([
    `127.0.0.1:${options.allowedPort}`,
    `localhost:${options.allowedPort}`,
  ]);

  if (options.allowedPort === 80 || options.allowTestHost) {
    allowedHosts.add("localhost");
    allowedHosts.add("127.0.0.1");
  }

  return allowedHosts;
}

function buildAllowedOrigins(options: CsrfOptions): Set<string> {
  const allowedOrigins = new Set<string>([
    `http://127.0.0.1:${options.allowedPort}`,
    `http://localhost:${options.allowedPort}`,
  ]);

  if (options.allowedPort === 80) {
    allowedOrigins.add("http://127.0.0.1");
    allowedOrigins.add("http://localhost");
  }

  if (options.allowDevOrigins) {
    allowedOrigins.add("http://127.0.0.1:5173");
    allowedOrigins.add("http://localhost:5173");
  }

  return allowedOrigins;
}

function extractRequestOrigin(
  c: Context<AppEnv>,
): { present: false } | { present: true; origin: string | null } {
  const originHeader = c.req.header("origin");
  if (originHeader !== undefined) {
    return { present: true, origin: originHeader };
  }

  const refererHeader = c.req.header("referer");
  if (refererHeader !== undefined) {
    try {
      return { present: true, origin: new URL(refererHeader).origin };
    } catch {
      return { present: true, origin: null };
    }
  }

  return { present: false };
}

function isSecFetchSiteAllowed(
  secFetchSite: string | undefined,
  isWrite: boolean,
  allowDevOrigins: boolean,
): boolean {
  if (secFetchSite === undefined) {
    return true;
  }
  const normalized = secFetchSite.toLowerCase();
  if (isWrite) {
    if (normalized === "same-origin") {
      return true;
    }
    return allowDevOrigins && normalized === "same-site";
  }
  return normalized !== "cross-site";
}

function isHealthRoute(method: string, path: string): boolean {
  return method.toUpperCase() === "GET" && path === "/api/health";
}

function isBootstrapRoute(method: string, path: string): boolean {
  return method.toUpperCase() === "POST" && path === "/api/auth/bootstrap";
}

function forbiddenResponse(
  c: Context<AppEnv>,
  reason: string,
  message: string,
): Response {
  httpLogger.warn("security_forbidden", {
    reason,
    method: c.req.method,
    path: c.req.path,
  });
  return c.json(createApiErrorPayload("FORBIDDEN", message), 403);
}

export function createSecureHeadersMiddleware(): MiddlewareHandler<AppEnv> {
  return secureHeaders({
    xContentTypeOptions: "nosniff",
    xFrameOptions: "DENY",
    referrerPolicy: "no-referrer",
    strictTransportSecurity: false,
    permissionsPolicy: {
      camera: [],
      microphone: [],
      geolocation: [],
      payment: [],
      usb: [],
    },
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  });
}

export function createNoStoreCacheMiddleware(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await next();
    c.header(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private",
    );
    c.header("Pragma", "no-cache");
  };
}

export function createHostValidationMiddleware(
  options: SecurityOptions,
): MiddlewareHandler<AppEnv> {
  const allowedHosts = buildAllowedHosts(options);

  return async (c, next) => {
    const headerHost = c.req.header("host")?.trim();
    if (!options.allowTestHost && (headerHost === undefined || headerHost === "")) {
      return forbiddenResponse(c, "missing_host", "Cabecera Host no permitida.");
    }

    let urlHost: string;
    try {
      urlHost = new URL(c.req.url).host.toLowerCase();
    } catch {
      return forbiddenResponse(c, "invalid_url", "Cabecera Host no permitida.");
    }

    const effectiveHost = (headerHost ?? urlHost).toLowerCase();
    if (!allowedHosts.has(effectiveHost)) {
      return forbiddenResponse(c, "disallowed_host", "Cabecera Host no permitida.");
    }

    if (
      !options.allowTestHost &&
      headerHost !== undefined &&
      urlHost.length > 0 &&
      headerHost.toLowerCase() !== urlHost
    ) {
      return forbiddenResponse(c, "host_mismatch", "Cabecera Host no permitida.");
    }

    await next();
    return undefined;
  };
}

export function createPreAuthCsrfMiddleware(
  options: CsrfOptions,
): MiddlewareHandler<AppEnv> {
  const allowedOrigins = buildAllowedOrigins(options);

  return async (c, next) => {
    const method = c.req.method.toUpperCase();
    const reqPath = c.req.path;
    if (isHealthRoute(method, reqPath)) {
      await next();
      return undefined;
    }

    const isWrite = WRITE_METHODS.has(method);
    if (
      !isSecFetchSiteAllowed(
        c.req.header("sec-fetch-site"),
        isWrite,
        options.allowDevOrigins,
      )
    ) {
      return forbiddenResponse(
        c,
        "disallowed_sec_fetch_site",
        "Origen de la petición no permitido.",
      );
    }

    if (!isWrite) {
      await next();
      return undefined;
    }

    if (c.req.header("x-cierre-client") !== "web") {
      return forbiddenResponse(
        c,
        "missing_client_header",
        "Cabecera X-Cierre-Client ausente o inválida.",
      );
    }

    const originCheck = extractRequestOrigin(c);
    if (originCheck.present) {
      if (originCheck.origin === null || !allowedOrigins.has(originCheck.origin)) {
        return forbiddenResponse(
          c,
          "disallowed_origin",
          "Origen de la petición no permitido.",
        );
      }
    } else if (isBootstrapRoute(method, reqPath)) {
      return forbiddenResponse(
        c,
        "missing_bootstrap_origin",
        "Origen de la petición requerido.",
      );
    }

    await next();
    return undefined;
  };
}

export function createPostAuthCsrfMiddleware(
  options: CsrfOptions,
): MiddlewareHandler<AppEnv> {
  const allowedOrigins = buildAllowedOrigins(options);

  return async (c, next) => {
    const method = c.req.method.toUpperCase();
    const reqPath = c.req.path;
    if (isHealthRoute(method, reqPath) || isBootstrapRoute(method, reqPath)) {
      await next();
      return undefined;
    }

    if (c.req.header("x-cierre-client") !== "web") {
      return forbiddenResponse(
        c,
        "missing_client_header_auth",
        "Cabecera X-Cierre-Client ausente o inválida.",
      );
    }

    if (WRITE_METHODS.has(method)) {
      const originCheck = extractRequestOrigin(c);
      if (
        !originCheck.present ||
        originCheck.origin === null ||
        !allowedOrigins.has(originCheck.origin)
      ) {
        return forbiddenResponse(
          c,
          "missing_or_invalid_write_origin",
          "Origen de la petición no permitido.",
        );
      }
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
