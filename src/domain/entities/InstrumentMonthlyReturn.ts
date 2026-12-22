import { ValidationError } from "@/domain/errors/DomainError";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { YearMonthString } from "@/shared/contracts/common.contract";
import {
  ReturnSourceSchema,
  type ReturnSource,
} from "@/shared/contracts/enums.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;
const MIN_RETURN_BPS = -10000;
const MAX_RETURN_BPS = 1000000;

export interface InstrumentMonthlyReturn {
  readonly id: string;
  readonly userId: string;
  readonly instrumentId: string;
  readonly yearMonth: YearMonthString;
  readonly closePrice: string | null;
  readonly returnBps: number | null;
  readonly source: ReturnSource;
  readonly updatedAt: string;
}

export interface CreateInstrumentMonthlyReturnParams {
  readonly id: string;
  readonly userId: string;
  readonly instrumentId: string;
  readonly yearMonth: string;
  readonly closePrice: string | null;
  readonly returnBps: number | null;
  readonly source: ReturnSource;
  readonly updatedAt: string;
}

export function createInstrumentMonthlyReturn(
  params: CreateInstrumentMonthlyReturnParams,
): InstrumentMonthlyReturn {
  const instrumentId = params.instrumentId.trim();
  if (instrumentId.length === 0) {
    throw new ValidationError("El identificador de instrumento es obligatorio.", {
      field: "instrumentId",
    });
  }

  const ym = YearMonth.parse(params.yearMonth);
  if (ym.year < MIN_ANALYSIS_YEAR || ym.year > MAX_ANALYSIS_YEAR) {
    throw new ValidationError(
      `El año del periodo mensual debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
      { field: "yearMonth", value: params.yearMonth },
    );
  }

  let normalizedClosePrice: string | null = null;
  if (params.closePrice !== null) {
    const parsedPrice = ClosePriceTextSchema.safeParse(params.closePrice);
    if (!parsedPrice.success) {
      throw new ValidationError(
        "Precio de cierre decimal positivo no válido (máx. 6 decimales).",
        { field: "closePrice", value: params.closePrice },
      );
    }
    normalizedClosePrice = parsedPrice.data;
  }

  let normalizedReturnBps: number | null = null;
  if (params.returnBps !== null) {
    if (
      !Number.isSafeInteger(params.returnBps) ||
      params.returnBps < MIN_RETURN_BPS ||
      params.returnBps > MAX_RETURN_BPS
    ) {
      throw new ValidationError(
        "La variación mensual en puntos básicos debe ser un entero dentro del rango permitido.",
        { field: "returnBps", value: params.returnBps },
      );
    }
    normalizedReturnBps =
      Object.is(params.returnBps, -0) || params.returnBps === 0
        ? 0
        : params.returnBps;
  }

  if (normalizedClosePrice === null && normalizedReturnBps === null) {
    throw new ValidationError(
      "Cada registro mensual debe incluir precio de cierre (Último) o variación (%).",
      { yearMonth: ym.toString() },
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
    yearMonth: ym.toString(),
    closePrice: normalizedClosePrice,
    returnBps: normalizedReturnBps,
    source: parsedSource.data,
    updatedAt: params.updatedAt,
  };
}
