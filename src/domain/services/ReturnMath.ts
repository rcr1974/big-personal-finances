import { ValidationError } from "@/domain/errors/DomainError";
import { parsePercentInputToBps } from "@/shared/formatters/percent";

const MIN_RETURN_BPS = -10000;
const MAX_RETURN_BPS = 1000000;
const MIN_RETURN_BPS_BIGINT = -10000n;
const MAX_RETURN_BPS_BIGINT = 1000000n;
const BPS_SCALE = 10000;
const BPS_SCALE_BIGINT = 10000n;
const PRICE_INTEGER_MAX_DIGITS = 15;
const PRICE_DECIMAL_PLACES = 6;
const COMPOUND_12M_DENOM = 10n ** 48n; // 10000^12

function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

const DOT_GROUPED_INTEGER_REGEX = /^\d{1,3}(?:\.\d{3})+$/;
const COMMA_GROUPED_INTEGER_REGEX = /^\d{1,3}(?:,\d{3})+$/;

function isValidGroupedInteger(value: string, separator: "," | "."): boolean {
  return separator === "."
    ? DOT_GROUPED_INTEGER_REGEX.test(value)
    : COMMA_GROUPED_INTEGER_REGEX.test(value);
}

interface DecimalParts {
  readonly integerDigits: string;
  readonly fractionDigits: string;
}

function splitMixedSeparatorsDecimal(trimmed: string): DecimalParts | null {
  const lastComma = trimmed.lastIndexOf(",");
  const lastDot = trimmed.lastIndexOf(".");
  const decimalSep: "," | "." = lastComma > lastDot ? "," : ".";
  const thousandsSep: "," | "." = decimalSep === "," ? "." : ",";
  const decimalIndex = Math.max(lastComma, lastDot);

  const integerPart = trimmed.slice(0, decimalIndex);
  const fractionPart = trimmed.slice(decimalIndex + 1);

  if (
    fractionPart.length === 0 ||
    !/^\d+$/.test(fractionPart) ||
    integerPart.includes(decimalSep) ||
    !isValidGroupedInteger(integerPart, thousandsSep)
  ) {
    return null;
  }

  return {
    integerDigits: integerPart.replaceAll(thousandsSep, ""),
    fractionDigits: fractionPart,
  };
}

function splitSingleSeparatorDecimal(
  trimmed: string,
  sep: "," | ".",
): DecimalParts | null {
  const parts = trimmed.split(sep);

  if (parts.length === 2) {
    const integerPart = parts[0] ?? "";
    const fractionPart = parts[1] ?? "";
    if (!/^\d+$/.test(integerPart) || !/^\d+$/.test(fractionPart)) {
      return null;
    }
    return {
      integerDigits: integerPart,
      fractionDigits: fractionPart,
    };
  }

  if (!isValidGroupedInteger(trimmed, sep)) {
    return null;
  }

  return {
    integerDigits: trimmed.replaceAll(sep, ""),
    fractionDigits: "",
  };
}

function splitPositiveDecimalString(raw: string): DecimalParts | null {
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.startsWith("-") ||
    trimmed.startsWith("+") ||
    trimmed.includes("%")
  ) {
    return null;
  }

  const hasComma = trimmed.includes(",");
  const hasDot = trimmed.includes(".");

  if (hasComma && hasDot) {
    return splitMixedSeparatorsDecimal(trimmed);
  }

  if (hasComma || hasDot) {
    return splitSingleSeparatorDecimal(trimmed, hasComma ? "," : ".");
  }

  if (!/^\d+$/.test(trimmed)) {
    return null;
  }

  return {
    integerDigits: trimmed,
    fractionDigits: "",
  };
}

function parseDecimalPriceToText(raw: string): string {
  const parts = splitPositiveDecimalString(raw);
  if (parts === null) {
    throw new ValidationError(
      "Formato de precio decimal no válido (debe ser un número positivo con máx. 6 decimales).",
      { raw },
    );
  }

  if (parts.fractionDigits.length > PRICE_DECIMAL_PLACES) {
    throw new ValidationError(
      "El precio decimal no puede tener más de 6 decimales.",
      { raw },
    );
  }

  const normalizedInt = parts.integerDigits.replace(/^0+(?=\d)/, "");
  if (normalizedInt.length > PRICE_INTEGER_MAX_DIGITS) {
    throw new ValidationError(
      "El precio decimal no puede superar 15 dígitos enteros.",
      { raw },
    );
  }

  const normalized =
    parts.fractionDigits.length > 0
      ? `${normalizedInt}.${parts.fractionDigits}`
      : normalizedInt;

  if (!/[1-9]/.test(normalized)) {
    throw new ValidationError("El precio de cierre debe ser mayor que cero.", {
      raw,
    });
  }

  return normalized;
}

function priceTextToMicroUnits(priceText: string): bigint | null {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(priceText.trim());
  if (match === null || match[1] === undefined) {
    return null;
  }
  const intPart = match[1];
  const fracPart = (match[2] ?? "").padEnd(PRICE_DECIMAL_PLACES, "0");
  const scaled = BigInt(intPart) * 1_000_000n + BigInt(fracPart);
  return scaled > 0n ? scaled : null;
}

function deriveReturnBpsFromPrices(
  previousClosePrice: string,
  currentClosePrice: string,
): number | null {
  const prevScaled = priceTextToMicroUnits(previousClosePrice);
  const currScaled = priceTextToMicroUnits(currentClosePrice);

  if (prevScaled === null || currScaled === null) {
    return null;
  }

  const diff = currScaled - prevScaled;
  if (diff === 0n) {
    return 0;
  }

  const absDiff = diff < 0n ? -diff : diff;
  // Redondeo exacto half-away-from-zero: round(absDiff * 10000 / prevScaled)
  const absBps = (absDiff * BPS_SCALE_BIGINT * 2n + prevScaled) / (2n * prevScaled);
  const signedBps = diff < 0n ? -absBps : absBps;

  if (
    signedBps < MIN_RETURN_BPS_BIGINT ||
    signedBps > MAX_RETURN_BPS_BIGINT
  ) {
    return null;
  }

  return normalizeZero(Number(signedBps));
}

function compoundMonthlyReturnsToAnnualBps(
  monthlyReturnsBps: readonly number[],
): number | null {
  if (monthlyReturnsBps.length !== 12) {
    return null;
  }

  let product = 1n;
  for (const bps of monthlyReturnsBps) {
    if (
      !Number.isSafeInteger(bps) ||
      bps < MIN_RETURN_BPS ||
      bps > MAX_RETURN_BPS
    ) {
      return null;
    }
    product *= BPS_SCALE_BIGINT + BigInt(bps);
  }

  const diff = product - COMPOUND_12M_DENOM;
  if (diff === 0n) {
    return 0;
  }

  const absDiff = diff < 0n ? -diff : diff;
  const absBps =
    (absDiff * BPS_SCALE_BIGINT * 2n + COMPOUND_12M_DENOM) /
    (2n * COMPOUND_12M_DENOM);
  const signedBps = diff < 0n ? -absBps : absBps;

  if (
    signedBps < MIN_RETURN_BPS_BIGINT ||
    signedBps > MAX_RETURN_BPS_BIGINT
  ) {
    return null;
  }

  return normalizeZero(Number(signedBps));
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
  const result = new Map<string, number | null>();
  let currentValue: number | null = null;
  let previousYear: number | null = null;

  for (const year of years) {
    const returnBps = returnBpsByYear.get(year) ?? null;

    if (returnBps === null) {
      result.set(String(year), null);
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
    if (!Number.isFinite(rounded)) {
      result.set(String(year), null);
      currentValue = null;
      previousYear = year;
      continue;
    }
    result.set(String(year), normalizeZero(rounded));
    previousYear = year;
  }

  return Object.fromEntries(result);
}

export const ReturnMath = {
  parsePercentToBps,
  parseDecimalPriceToText,
  deriveReturnBpsFromPrices,
  compoundMonthlyReturnsToAnnualBps,
  calculateCagrBps,
  calculateBase100ByYear,
} as const;
