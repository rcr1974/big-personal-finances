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
import type { AppEnv } from "@/infrastructure/http/types";
import {
  ApiErrorSchema,
  type ApiErrorDto,
} from "@/shared/contracts/common.contract";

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
    default:
      return "INTERNAL_ERROR";
  }
}

export function createApiErrorPayload(
  code: string,
  message: string,
  details?: Record<string, unknown>,
): ApiErrorDto {
  const payload =
    details !== undefined ? { code, message, details } : { code, message };
  return ApiErrorSchema.parse(payload);
}

export function errorHandler(err: Error, c: Context<AppEnv>): Response {
  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
      const existing = fieldErrors[key];
      if (existing !== undefined) {
        existing.push(issue.message);
      } else {
        fieldErrors[key] = [issue.message];
      }
    }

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
      return c.json(
        createApiErrorPayload(
          "INTERNAL_ERROR",
          "Error interno del servidor.",
        ),
        500,
      );
    }

    const safeStatus: ContentfulStatusCode =
      status === 400 ||
      status === 401 ||
      status === 403 ||
      status === 404 ||
      status === 409 ||
      status === 413
        ? status
        : 400;

    return c.json(
      createApiErrorPayload(
        mapHttpStatusToCode(safeStatus),
        err.message || "Error en la solicitud.",
      ),
      safeStatus,
    );
  }

  return c.json(
    createApiErrorPayload("INTERNAL_ERROR", "Error interno del servidor."),
    500,
  );
}
