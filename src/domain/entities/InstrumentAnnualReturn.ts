import { ValidationError } from "@/domain/errors/DomainError";
import {
  ReturnSourceSchema,
  type ReturnSource,
} from "@/shared/contracts/enums.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;
const MIN_RETURN_BPS = -10000;
const MAX_RETURN_BPS = 1000000;

export interface InstrumentAnnualReturn {
  readonly id: string;
  readonly userId: string;
  readonly instrumentId: string;
  readonly year: number;
  readonly returnBps: number;
  readonly source: ReturnSource;
  readonly updatedAt: string;
}

export interface CreateInstrumentAnnualReturnParams {
  readonly id: string;
  readonly userId: string;
  readonly instrumentId: string;
  readonly year: number;
  readonly returnBps: number;
  readonly source: ReturnSource;
  readonly updatedAt: string;
}

export function createInstrumentAnnualReturn(
  params: CreateInstrumentAnnualReturnParams,
): InstrumentAnnualReturn {
  const instrumentId = params.instrumentId.trim();
  if (instrumentId.length === 0) {
    throw new ValidationError("El identificador de instrumento es obligatorio.", {
      field: "instrumentId",
    });
  }

  if (
    !Number.isSafeInteger(params.year) ||
    params.year < MIN_ANALYSIS_YEAR ||
    params.year > MAX_ANALYSIS_YEAR
  ) {
    throw new ValidationError(
      `El año debe ser un entero entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
      { field: "year", value: params.year },
    );
  }

  if (
    !Number.isSafeInteger(params.returnBps) ||
    params.returnBps < MIN_RETURN_BPS ||
    params.returnBps > MAX_RETURN_BPS
  ) {
    throw new ValidationError(
      "La rentabilidad en puntos básicos debe ser un entero dentro del rango permitido.",
      { field: "returnBps", value: params.returnBps },
    );
  }

  const parsedSource = ReturnSourceSchema.safeParse(params.source);
  if (!parsedSource.success) {
    throw new ValidationError("Origen de rentabilidad no válido.", {
      field: "source",
      value: params.source,
    });
  }

  return {
    id: params.id,
    userId: params.userId,
    instrumentId,
    year: params.year,
    returnBps: params.returnBps,
    source: parsedSource.data,
    updatedAt: params.updatedAt,
  };
}
