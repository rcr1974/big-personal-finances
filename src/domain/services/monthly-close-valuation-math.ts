import { ValidationError } from "@/domain/errors/DomainError";

const UNITS_DECIMALS = 8;
const PRICE_DECIMALS = 6;
const UNITS_SCALE = 100_000_000n;
const PRICE_SCALE = 1_000_000n;
const TOTAL_CENTS_DIVISOR = 1_000_000_000_000n; // 10^14 / 10^2
const TOTAL_CENTS_HALF = 500_000_000_000n;
const UNIT_CENTS_DIVISOR = 10_000n; // 10^6 / 10^2
const UNIT_CENTS_HALF = 5_000n;
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const UNSIGNED_DECIMAL_REGEX = /^(\d+)(?:\.(\d+))?$/;

export interface CalculatedSuggestedValuation {
  readonly suggestedUnitPriceCents: number;
  readonly suggestedTotalValueCents: number;
  readonly deltaVsPreviousBps: number | null;
}

function parseUnsignedDecimalToBigInt(
  raw: string,
  maxDecimals: number,
  scaleFactor: bigint,
  field: "infoUnits" | "closePrice",
): bigint {
  const trimmed = raw.trim();
  const match = UNSIGNED_DECIMAL_REGEX.exec(trimmed);
  if (match === null || match[1] === undefined) {
    throw new ValidationError("Valor decimal no válido para el cálculo.", {
      field,
      value: raw,
    });
  }

  const intPart = match[1];
  const fracPart = match[2] ?? "";
  if (fracPart.length > maxDecimals) {
    throw new ValidationError(
      `El campo excede el máximo de ${maxDecimals} decimales.`,
      { field, value: raw },
    );
  }

  const paddedFrac = fracPart.padEnd(maxDecimals, "0");
  return BigInt(intPart) * scaleFactor + BigInt(paddedFrac);
}

function toSafeNumber(value: bigint, field: string): number {
  const abs = value < 0n ? -value : value;
  if (abs > MAX_SAFE_BIGINT) {
    throw new ValidationError(
      "El importe calculado supera el límite numérico seguro.",
      { field },
    );
  }
  return Number(value);
}

function computeDeltaVsPreviousBps(
  suggestedTotalCents: bigint,
  previousValueCents: number,
): number | null {
  if (previousValueCents <= 0) {
    return null;
  }

  const previousBigInt = BigInt(previousValueCents);
  const diff = suggestedTotalCents - previousBigInt;
  const isNegative = diff < 0n;
  const absDiff = isNegative ? -diff : diff;
  const absBps = (absDiff * 10_000n + previousBigInt / 2n) / previousBigInt;
  const signedBps = isNegative ? -absBps : absBps;

  return toSafeNumber(signedBps, "deltaVsPreviousBps");
}

export function hasPositiveInfoUnits(infoUnits: string | null): boolean {
  if (infoUnits === null) {
    return false;
  }
  const trimmed = infoUnits.trim();
  const match = UNSIGNED_DECIMAL_REGEX.exec(trimmed);
  if (
    match === null ||
    (match[2] !== undefined && match[2].length > UNITS_DECIMALS)
  ) {
    return false;
  }
  return (
    parseUnsignedDecimalToBigInt(
      trimmed,
      UNITS_DECIMALS,
      UNITS_SCALE,
      "infoUnits",
    ) > 0n
  );
}

export function calculateSuggestedValuationExact(params: {
  readonly infoUnits: string;
  readonly closePrice: string;
  readonly previousValueCents: number;
}): CalculatedSuggestedValuation {
  const unitsScaled = parseUnsignedDecimalToBigInt(
    params.infoUnits,
    UNITS_DECIMALS,
    UNITS_SCALE,
    "infoUnits",
  );
  const priceScaled = parseUnsignedDecimalToBigInt(
    params.closePrice,
    PRICE_DECIMALS,
    PRICE_SCALE,
    "closePrice",
  );

  const rawProduct = unitsScaled * priceScaled;
  const totalValueCentsBigInt =
    (rawProduct + TOTAL_CENTS_HALF) / TOTAL_CENTS_DIVISOR;
  const unitPriceCentsBigInt =
    (priceScaled + UNIT_CENTS_HALF) / UNIT_CENTS_DIVISOR;

  return {
    suggestedUnitPriceCents: toSafeNumber(
      unitPriceCentsBigInt,
      "suggestedUnitPriceCents",
    ),
    suggestedTotalValueCents: toSafeNumber(
      totalValueCentsBigInt,
      "suggestedTotalValueCents",
    ),
    deltaVsPreviousBps: computeDeltaVsPreviousBps(
      totalValueCentsBigInt,
      params.previousValueCents,
    ),
  };
}
