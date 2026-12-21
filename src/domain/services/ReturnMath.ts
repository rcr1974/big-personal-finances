import { ValidationError } from "@/domain/errors/DomainError";
import { parsePercentInputToBps } from "@/shared/formatters/percent";

const MIN_RETURN_BPS = -10000;
const MAX_RETURN_BPS = 1000000;
const BPS_SCALE = 10000;

function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function parsePercentToBps(raw: string): number {
  if (raw.trim().length === 0) {
    throw new ValidationError("El porcentaje de rentabilidad está vacío.", {
      raw,
    });
  }

  const parsed = parsePercentInputToBps(raw);
  if (parsed === null) {
    throw new ValidationError(
      "Formato de porcentaje no válido o fuera del rango permitido (-100,00% a +10.000,00%).",
      { raw },
    );
  }

  return normalizeZero(parsed);
}

function calculateCagrBps(annualReturnsBps: readonly number[]): number | null {
  const count = annualReturnsBps.length;
  if (count === 0) {
    return null;
  }

  for (const bps of annualReturnsBps) {
    if (!Number.isSafeInteger(bps) || bps <= MIN_RETURN_BPS) {
      return null;
    }
  }

  if (count === 1) {
    const single = annualReturnsBps[0];
    return single !== undefined ? normalizeZero(single) : null;
  }

  let logSum = 0;
  for (const bps of annualReturnsBps) {
    logSum += Math.log1p(bps / BPS_SCALE);
  }

  const cagr = Math.expm1(logSum / count);
  if (!Number.isFinite(cagr)) {
    return null;
  }

  const rounded = Math.round(cagr * BPS_SCALE);
  if (
    !Number.isSafeInteger(rounded) ||
    rounded < MIN_RETURN_BPS ||
    rounded > MAX_RETURN_BPS
  ) {
    return null;
  }

  return normalizeZero(rounded);
}

function calculateBase100ByYear(
  years: readonly number[],
  returnBpsByYear: ReadonlyMap<number, number | null>,
): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  let currentValue: number | null = null;
  let previousYear: number | null = null;

  for (const year of years) {
    const returnBps = returnBpsByYear.get(year) ?? null;

    if (returnBps === null) {
      result[String(year)] = null;
      currentValue = null;
      previousYear = year;
      continue;
    }

    if (
      currentValue === null ||
      previousYear === null ||
      year !== previousYear + 1
    ) {
      currentValue = 100;
    }

    currentValue = currentValue * (1 + returnBps / BPS_SCALE);
    const rounded = Math.round(currentValue * 100) / 100;
    result[String(year)] = normalizeZero(rounded);
    previousYear = year;
  }

  return result;
}

export const ReturnMath = {
  parsePercentToBps,
  calculateCagrBps,
  calculateBase100ByYear,
} as const;
