import { ValidationError } from "@/domain/errors/DomainError";

const MIN_RETURN_BPS = -10000;
const MAX_RETURN_BPS = 1000000;
const MIN_RETURN_BPS_BIGINT = BigInt(MIN_RETURN_BPS);
const MAX_RETURN_BPS_BIGINT = BigInt(MAX_RETURN_BPS);
const BPS_SCALE = 10000;

interface ParsedDecimalParts {
  readonly integerDigits: string;
  readonly fractionDigits: string;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function isValidGroupedInteger(value: string, separator: "," | "."): boolean {
  const escaped = separator === "." ? "\\." : ",";
  const pattern = new RegExp(`^\\d{1,3}(?:${escaped}\\d{3})+$`);
  return pattern.test(value);
}

function splitUnsignedDecimal(raw: string): ParsedDecimalParts | null {
  if (raw.length === 0) {
    return null;
  }

  const hasComma = raw.includes(",");
  const hasDot = raw.includes(".");

  if (hasComma && hasDot) {
    const lastComma = raw.lastIndexOf(",");
    const lastDot = raw.lastIndexOf(".");
    const decimalSep: "," | "." = lastComma > lastDot ? "," : ".";
    const thousandsSep: "," | "." = decimalSep === "," ? "." : ",";
    const decimalIndex = Math.max(lastComma, lastDot);

    const integerPart = raw.slice(0, decimalIndex);
    const fractionPart = raw.slice(decimalIndex + 1);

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

  if (hasComma || hasDot) {
    const sep: "," | "." = hasComma ? "," : ".";
    const parts = raw.split(sep);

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

    if (!isValidGroupedInteger(raw, sep)) {
      return null;
    }

    return {
      integerDigits: raw.replaceAll(sep, ""),
      fractionDigits: "",
    };
  }

  if (!/^\d+$/.test(raw)) {
    return null;
  }

  return {
    integerDigits: raw,
    fractionDigits: "",
  };
}

function parsePercentToBps(raw: string): number {
  const normalized = raw.trim().replaceAll("\u2212", "-");
  if (normalized.length === 0) {
    throw new ValidationError("El porcentaje de rentabilidad está vacío.", {
      raw,
    });
  }

  let body = normalized;
  if (body.endsWith("%")) {
    body = body.slice(0, -1).trim();
  }

  if (body.length === 0 || body.includes("%")) {
    throw new ValidationError("Formato de porcentaje no válido.", { raw });
  }

  let sign = 1n;
  if (body.startsWith("+")) {
    body = body.slice(1).trim();
  } else if (body.startsWith("-")) {
    sign = -1n;
    body = body.slice(1).trim();
  }

  if (body.startsWith("+") || body.startsWith("-")) {
    throw new ValidationError("Formato de porcentaje no válido.", { raw });
  }

  const parts = splitUnsignedDecimal(body);
  if (parts === null) {
    throw new ValidationError("Formato de porcentaje no válido.", { raw });
  }

  const paddedFraction = parts.fractionDigits.padEnd(2, "0");
  const firstTwoDecimals = paddedFraction.slice(0, 2);
  const thirdDecimal = parts.fractionDigits[2];

  let bpsAbs = BigInt(parts.integerDigits) * 100n + BigInt(firstTwoDecimals);
  if (thirdDecimal !== undefined && Number(thirdDecimal) >= 5) {
    bpsAbs += 1n;
  }

  const signedBps = bpsAbs === 0n ? 0n : sign * bpsAbs;
  if (
    signedBps < MIN_RETURN_BPS_BIGINT ||
    signedBps > MAX_RETURN_BPS_BIGINT
  ) {
    throw new ValidationError(
      "La rentabilidad está fuera del rango permitido (-100,00% a +10.000,00%).",
      { raw },
    );
  }

  return normalizeZero(Number(signedBps));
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
