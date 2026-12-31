import { z, type ZodType } from "zod";
import { httpLogger } from "@/infrastructure/http/logger";

const PersistedStringArraySchema = z.array(z.string());

export interface PersistedJsonContext {
  readonly mapper: string;
  readonly field: string;
  readonly recordId?: string | undefined;
}

/**
 * Error interno de infraestructura para datos JSON corruptos almacenados en SQLite.
 * No hereda de DomainError para que errorHandler devuelva siempre HTTP 500 INTERNAL_ERROR
 * sin filtrar nombres de columnas ni identificadores internos al cliente.
 */
export class PersistenceCorruptionError extends Error {
  constructor() {
    super("Corrupted persisted JSON data.");
    this.name = "PersistenceCorruptionError";
    Object.setPrototypeOf(this, PersistenceCorruptionError.prototype);
  }
}

export function parsePersistedJson<T>(
  raw: string,
  schema: ZodType<T>,
  context: PersistedJsonContext,
): T {
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    httpLogger.error("corrupted_persisted_json", {
      mapper: context.mapper,
      field: context.field,
      ...(context.recordId !== undefined ? { recordId: context.recordId } : {}),
      reason: "json_parse_error",
    });
    throw new PersistenceCorruptionError();
  }

  const parsed = schema.safeParse(decoded);
  if (!parsed.success) {
    httpLogger.error("corrupted_persisted_json", {
      mapper: context.mapper,
      field: context.field,
      ...(context.recordId !== undefined ? { recordId: context.recordId } : {}),
      reason: "schema_validation_error",
      issueCount: parsed.error.issues.length,
    });
    throw new PersistenceCorruptionError();
  }

  return parsed.data;
}

export function parsePersistedStringArrayJson(
  raw: string,
  context: PersistedJsonContext,
): string[] {
  return parsePersistedJson(raw, PersistedStringArraySchema, context);
}
