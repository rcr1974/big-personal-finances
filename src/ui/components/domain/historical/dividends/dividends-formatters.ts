import { trimTrailingChar } from "@/shared/formatters";

const MICRO_SCALE = 1_000_000n;
const HALF_ROUND_2DEC = 5_000n;
const DIVISOR_2DEC = 10_000n;

function groupDigitsWithDots(digits: string): string {
  if (digits.length <= 3) {
    return digits;
  }
  const chunks: string[] = [];
  const firstLen = digits.length % 3 || 3;
  chunks.push(digits.slice(0, firstLen));
  for (let i = firstLen; i < digits.length; i += 3) {
    chunks.push(digits.slice(i, i + 3));
  }
  return chunks.join(".");
}

function getCurrencySuffix(currency: string | null): string {
  if (currency === null) {
    return "";
  }
  const normalized = currency.trim().toUpperCase();
  if (normalized.length === 0) {
    return "";
  }
  return normalized === "EUR" ? " €" : ` ${normalized}`;
}

function formatCompactTwoDecimals(
  integerPart: string,
  fractionPart: string,
): string {
  const paddedFrac = fractionPart.padEnd(6, "0").slice(0, 6);
  const scaledMicro = BigInt(integerPart) * MICRO_SCALE + BigInt(paddedFrac);
  const hundredths = (scaledMicro + HALF_ROUND_2DEC) / DIVISOR_2DEC;
  const whole = hundredths / 100n;
  const frac = (hundredths % 100n).toString().padStart(2, "0");
  return `${groupDigitsWithDots(whole.toString())},${frac}`;
}

function formatExactDividendDecimals(
  integerPart: string,
  fractionPart: string,
): string {
  const normalizedInt = integerPart.replace(/^0+(?=\d)/, "");
  const trimmedBeyondFour =
    fractionPart.length > 4
      ? trimTrailingChar(fractionPart.slice(0, 6), "0")
      : fractionPart;
  const displayFrac =
    trimmedBeyondFour.length >= 4
      ? trimmedBeyondFour
      : trimmedBeyondFour.padEnd(4, "0");
  return `${groupDigitsWithDots(normalizedInt)},${displayFrac}`;
}

export function formatDividendCurrencyAmount(
  amountText: string | null,
  currency: string | null,
  options?: { readonly compact?: boolean },
): string {
  if (amountText === null) {
    return "N/D";
  }
  const trimmed = amountText.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (match === null || match[1] === undefined) {
    return "N/D";
  }

  const integerPart = match[1];
  const fractionPart = match[2] ?? "";
  const formatted = options?.compact
    ? formatCompactTwoDecimals(integerPart, fractionPart)
    : formatExactDividendDecimals(integerPart, fractionPart);

  return `${formatted}${getCurrencySuffix(currency)}`;
}

export function formatDividendAxisTick(
  value: number,
  currency: string | null,
): string {
  if (!Number.isFinite(value)) {
    return "";
  }
  const fixed = value.toFixed(2);
  const [wholePart = "0", fracPart = "00"] = fixed.split(".");
  return `${groupDigitsWithDots(wholePart)},${fracPart}${getCurrencySuffix(currency)}`;
}

export function formatSplitFactor(
  numerator: number,
  denominator: number,
): string {
  if (
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    denominator <= 0
  ) {
    return "N/D";
  }
  const factor = numerator / denominator;
  return `×${factor.toFixed(2).replace(".", ",")}`;
}

export function toDividendPlotValue(amountText: string): number {
  const numeric = Number(amountText);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
}
