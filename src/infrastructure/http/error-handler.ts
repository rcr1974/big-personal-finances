import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";
import {
  ConflictError,
  DomainError,
  ExternalMarketDataError,
  HistoryExistsError,
  NotFoundError,
  ValidationError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { httpLogger } from "@/infrastructure/http/logger";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  ApiErrorSchema,
  type ApiErrorDto,
} from "@/shared/contracts/common.contract";

const FALLBACK_INTERNAL_ERROR: ApiErrorDto = {
  code: "INTERNAL_ERROR",
  message: "Error interno del servidor.",
};

function mapDomainErrorToHttpStatus(err: DomainError): ContentfulStatusCode {
  if (err instanceof ValidationError) {
    return 400;
  }
  if (err instanceof NotFoundError) {
    return 404;
  }
  if (err instanceof ExternalMarketDataError) {
    return err.httpStatus;
  }
  if (
    err instanceof ZeroBalanceRequiredError ||
    err instanceof HistoryExistsError ||
    err instanceof ConflictError
  ) {
    return 409;
  }
  return 400;
}

function mapHttpStatusToCode(status: number): string {
  switch (status) {
    case 400:
      return "VALIDATION_ERROR";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 413:
      return "PAYLOAD_TOO_LARGE";
    case 429:
      return "TOO_MANY_REQUESTS";
    default:
      return "INTERNAL_ERROR";
  }
}

function mapHttpStatusToMessage(status: number): string {
  switch (status) {
    case 400:
      return "La solicitud no es válida.";
    case 401:
      return "Sesión local no válida o expirada.";
    case 403:
      return "Operación no permitida.";
    case 404:
      return "Recurso no encontrado";
    case 409:
      return "Conflicto con el estado actual del recurso.";
    case 413:
      return "El tamaño de la petición supera el límite permitido.";
    case 429:
      return "Demasiadas solicitudes. Espera unos instantes antes de reintentar.";
    default:
      return "Error en la solicitud.";
  }
}

function normalizeSafe4xxStatus(status: number): ContentfulStatusCode {
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 409 ||
    status === 413 ||
    status === 429
  ) {
    return status;
  }
  return 400;
}

export function createApiErrorPayload(
  code: string,
  message: string,
  details?: Record<string, unknown>,
): ApiErrorDto {
  const candidate =
    details !== undefined ? { code, message, details } : { code, message };
  const parsed = ApiErrorSchema.safeParse(candidate);
  return parsed.success ? parsed.data : FALLBACK_INTERNAL_ERROR;
}

export function errorHandler(err: Error, c: Context<AppEnv>): Response {
  if (err instanceof ZodError) {
    const fieldErrorsMap = new Map<string, string[]>();
    for (const issue of err.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
      const existing = fieldErrorsMap.get(key);
      if (existing !== undefined) {
        existing.push(issue.message);
      } else {
        fieldErrorsMap.set(key, [issue.message]);
      }
    }
    const fieldErrors = Object.fromEntries(fieldErrorsMap);

    return c.json(
      createApiErrorPayload(
        "VALIDATION_ERROR",
        "Los datos enviados no son válidos.",
        { fields: fieldErrors },
      ),
      400,
    );
  }

  if (err instanceof DomainError) {
    const status = mapDomainErrorToHttpStatus(err);
    return c.json(
      createApiErrorPayload(err.code, err.message, err.details),
      status,
    );
  }

  if (err instanceof HTTPException) {
    const status = err.status;
    if (status >= 500) {
      httpLogger.error("http_exception_5xx", {
        method: c.req.method,
        path: c.req.path,
        status,
      });
      return c.json(FALLBACK_INTERNAL_ERROR, 500);
    }

    const safeStatus = normalizeSafe4xxStatus(status);
    return c.json(
      createApiErrorPayload(
        mapHttpStatusToCode(safeStatus),
        mapHttpStatusToMessage(safeStatus),
      ),
      safeStatus,
    );
  }

  httpLogger.error("unhandled_api_error", {
    method: c.req.method,
    path: c.req.path,
    errorName: err.name,
  });

  return c.json(FALLBACK_INTERNAL_ERROR, 500);
}
