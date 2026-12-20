import type { Context } from "hono";
import type { ZodType } from "zod";
import { ValidationError } from "@/domain/errors/DomainError";
import type { AppEnv } from "@/infrastructure/http/types";

export async function parseRawJsonBody(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new ValidationError("El cuerpo de la solicitud debe ser JSON válido.");
  }
}

export async function parseJsonBody<TOutput>(
  c: Context<AppEnv>,
  schema: ZodType<TOutput>,
): Promise<TOutput> {
  const raw = await parseRawJsonBody(c);
  return schema.parse(raw);
}
