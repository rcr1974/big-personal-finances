import { ValidationError } from "@/domain/errors/DomainError";
import { YAHOO_TICKER_REGEX } from "@/shared/contracts/common.contract";
import {
  InstrumentTypeSchema,
  type InstrumentType,
} from "@/shared/contracts/enums.contract";
import {
  MAX_AUM_MILLIONS,
  MAX_DIVIDEND_YIELD_BPS,
} from "@/shared/contracts/watchlist-fields.contract";

export const MAX_NAME_LENGTH = 120;
export const MAX_ISIN_LENGTH = 20;
export const MAX_TICKER_LENGTH = 24;
export const MAX_YAHOO_TICKER_LENGTH = 24;
export const MAX_MORNINGSTAR_ID_LENGTH = 32;
export const MAX_ASSET_MANAGER_LENGTH = 100;
export const MAX_CATEGORY_LENGTH = 100;
export const MAX_AUM_CURRENCY_LENGTH = 12;
export const MAX_BENCHMARK_LABEL_LENGTH = 120;
export const MAX_BENCHMARK_KEY_LENGTH = 40;
export const MAX_LONG_TEXT_LENGTH = 2000;
export const MIN_TER_BPS = 0;
export const MAX_TER_BPS = 10000;

export function normalizeRequiredName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new ValidationError("El nombre es obligatorio.", { field: "name" });
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_NAME_LENGTH} caracteres.`, {
      field: "name",
      maxLength: MAX_NAME_LENGTH,
    });
  }
  return trimmed;
}

export function normalizeOptionalText(
  raw: string | null | undefined,
  field: string,
  maxLength: number,
  uppercase = false,
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(`Máximo ${maxLength} caracteres.`, {
      field,
      maxLength,
    });
  }
  return uppercase ? trimmed.toUpperCase() : trimmed;
}

export function normalizeYahooTicker(
  raw: string | null | undefined,
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_YAHOO_TICKER_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_YAHOO_TICKER_LENGTH} caracteres.`, {
      field: "yahooTicker",
      maxLength: MAX_YAHOO_TICKER_LENGTH,
    });
  }
  const normalized = trimmed.toUpperCase();
  if (!YAHOO_TICKER_REGEX.test(normalized)) {
    throw new ValidationError(
      "Formato de ticker Yahoo no válido (ej. VWCE.DE o 0P00000RQC.F).",
      { field: "yahooTicker", value: raw },
    );
  }
  return normalized;
}

export function validateInstrumentType(type: InstrumentType): InstrumentType {
  const parsed = InstrumentTypeSchema.safeParse(type);
  if (!parsed.success) {
    throw new ValidationError("Tipo de instrumento no válido.", {
      field: "type",
      value: type,
    });
  }
  return parsed.data;
}

export function validateBoundedNullableInt(params: {
  readonly value: number | null | undefined;
  readonly field: string;
  readonly min: number;
  readonly max: number;
  readonly label: string;
}): number | null {
  if (params.value === undefined || params.value === null) {
    return null;
  }
  if (
    !Number.isSafeInteger(params.value) ||
    params.value < params.min ||
    params.value > params.max
  ) {
    throw new ValidationError(
      `${params.label} debe ser un entero entre ${params.min} y ${params.max}.`,
      { field: params.field, value: params.value },
    );
  }
  return params.value;
}

export function validateTerBps(terBps: number | null | undefined): number | null {
  return validateBoundedNullableInt({
    value: terBps,
    field: "terBps",
    min: MIN_TER_BPS,
    max: MAX_TER_BPS,
    label: "El TER en puntos básicos",
  });
}

export function validateAumMillions(
  aumMillions: number | null | undefined,
): number | null {
  return validateBoundedNullableInt({
    value: aumMillions,
    field: "aumMillions",
    min: 0,
    max: MAX_AUM_MILLIONS,
    label: "El patrimonio (AUM) en millones",
  });
}

export function validateDividendYieldBps(
  dividendYieldBps: number | null | undefined,
): number | null {
  return validateBoundedNullableInt({
    value: dividendYieldBps,
    field: "dividendYieldBps",
    min: 0,
    max: MAX_DIVIDEND_YIELD_BPS,
    label: "La rentabilidad por dividendo en puntos básicos",
  });
}

export function validateBenchmarkReference(
  instrumentId: string,
  benchmarkInstrumentId: string | null | undefined,
): string | null {
  if (benchmarkInstrumentId === undefined || benchmarkInstrumentId === null) {
    return null;
  }
  const trimmed = benchmarkInstrumentId.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed === instrumentId) {
    throw new ValidationError(
      "Un instrumento no puede apuntar a sí mismo como benchmark de referencia.",
      { field: "benchmarkInstrumentId", value: trimmed },
    );
  }
  return trimmed;
}
