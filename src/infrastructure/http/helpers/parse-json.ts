import type { Context } from "hono";
import type { ZodType, ZodTypeDef } from "zod";
import { ValidationError } from "@/domain/errors/DomainError";
import type { AppEnv } from "@/infrastructure/http/types";

export async function parseJsonBody<TOutput, TInput = TOutput>(
  c: Context<AppEnv>,
  schema: ZodType<TOutput, ZodTypeDef, TInput>,
): Promise<TOutput> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ValidationError("El cuerpo de la solicitud debe ser JSON válido.");
  }
  return schema.parse(raw);
}
