import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ZodType } from "zod";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import { httpLogger } from "@/infrastructure/http/logger";
import type { AppEnv } from "@/infrastructure/http/types";

export function sendValidatedJson<T>(
  c: Context<AppEnv>,
  schema: ZodType<T>,
  data: unknown,
  status: ContentfulStatusCode = 200,
): Response {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    httpLogger.error("response_dto_validation_failed", {
      method: c.req.method,
      path: c.req.path,
      issueCount: parsed.error.issues.length,
    });
    return c.json(
      createApiErrorPayload("INTERNAL_ERROR", "Error interno del servidor."),
      500,
    );
  }

  return c.json(parsed.data, status);
}
