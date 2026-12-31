import type { ZodType } from "zod";

/**
 * Error interno lanzado cuando un caso de uso produce un DTO de salida
 * que no satisface su contrato Zod. No hereda de ZodError ni DomainError
 * para que la capa HTTP lo mapee siempre a 500 INTERNAL_ERROR sin exponer
 * detalles de campos internos al cliente.
 */
export class OutputDtoValidationError extends Error {
  readonly issueCount: number;

  constructor(issueCount: number) {
    super("Output DTO validation failed.");
    this.name = "OutputDtoValidationError";
    this.issueCount = issueCount;
    Object.setPrototypeOf(this, OutputDtoValidationError.prototype);
  }
}

export function parseOutputDto<T>(schema: ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new OutputDtoValidationError(parsed.error.issues.length);
  }
  return parsed.data;
}
