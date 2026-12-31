const MIN_RETURN_BPS_BIGINT = -10000n;
const MAX_RETURN_BPS_BIGINT = 1000000n;
const MAX_NUMERIC_INPUT_LENGTH = 64;

function stripLeadingZeros(digits: string): string {
  let index = 0;
  while (index < digits.length - 1 && digits[index] === "0") {
    index += 1;
  }
  return digits.slice(index);
}

interface ParsedDecimalParts {
  readonly integerDigits: string;
  readonly fractionDigits: string;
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

function groupDigitsWithDots(digits: string): string {
  const len = digits.length;
  if (len <= 3) {
    return digits;
  }
  const chunks: string[] = [];
  const firstGroupLen = len % 3 || 3;
  chunks.push(digits.slice(0, firstGroupLen));
  for (let i = firstGroupLen; i < len; i += 3) {
    chunks.push(digits.slice(i, i + 3));
  }
  return chunks.join(".");
}

function formatIntegerWithDots(whole: number): string {
  return groupDigitsWithDots(String(whole));
}

export function formatRatioToPercent(
  ratio: number,
  options?: { showSign?: boolean; decimals?: number },
): string {
  if (!Number.isFinite(ratio)) {
    return "N/D";
  }
  const decimals = options?.decimals ?? 1;
  const percentage = ratio * 100;
  const rounded = Number(percentage.toFixed(decimals));
  const normalized = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;

  const formattedNumber = Math.abs(normalized)
    .toFixed(decimals)
    .replace(".", ",");

  if (normalized < 0) {
    return `-${formattedNumber}%`;
  }

  if (normalized > 0 && options?.showSign) {
    return `+${formattedNumber}%`;
  }

  return `${formattedNumber}%`;
}

function formatBpsWithSuffix(
  bps: number | null,
  suffix: string,
  options?: { showSign?: boolean; decimals?: number },
): string {
  if (bps === null || !Number.isFinite(bps)) {
    return "N/D";
  }

  const decimals = Math.max(0, Math.trunc(options?.decimals ?? 2));
  const safeBps = Math.trunc(bps);
  const isNegative = safeBps < 0;
  const absBps = Math.abs(safeBps);

  let whole: number;
  let fracText: string;
  let isZeroResult: boolean;

  if (decimals === 0) {
    whole = Math.floor((absBps + 50) / 100);
    fracText = "";
    isZeroResult = whole === 0;
  } else if (decimals === 1) {
    const tenths = Math.floor((absBps + 5) / 10);
    whole = Math.floor(tenths / 10);
    fracText = String(tenths % 10);
    isZeroResult = tenths === 0;
  } else {
    whole = Math.floor(absBps / 100);
    const remainder = absBps % 100;
    fracText = String(remainder).padStart(2, "0").padEnd(decimals, "0");
    isZeroResult = absBps === 0;
  }

  let sign = "";
  if (!isZeroResult) {
    if (isNegative) {
      sign = "-";
    } else if (options?.showSign) {
      sign = "+";
    }
  }

  const wholeText = formatIntegerWithDots(whole);
  return decimals === 0
    ? `${sign}${wholeText}${suffix}`
    : `${sign}${wholeText},${fracText}${suffix}`;
}

export function formatBpsToPercent(
  bps: number | null,
  options?: { showSign?: boolean; decimals?: number },
): string {
  return formatBpsWithSuffix(bps, "%", options);
}

export function formatBpsToPercentagePoints(
  bps: number | null,
  options?: { showSign?: boolean; decimals?: number },
): string {
  return formatBpsWithSuffix(bps, " pp", options);
}

export function parsePercentInputToBps(raw: string): number | null {
  if (raw.length > MAX_NUMERIC_INPUT_LENGTH) {
    return null;
  }
  const normalized = raw.trim().replaceAll("\u2212", "-");
  if (normalized.length === 0) {
    return null;
  }

  let body = normalized;
  if (body.endsWith("%")) {
    body = body.slice(0, -1).trim();
  }

  if (body.length === 0 || body.includes("%")) {
    return null;
  }

  let sign = 1n;
  if (body.startsWith("+")) {
    body = body.slice(1).trim();
  } else if (body.startsWith("-")) {
    sign = -1n;
    body = body.slice(1).trim();
  }

  if (body.startsWith("+") || body.startsWith("-")) {
    return null;
  }

  const parts = splitUnsignedDecimal(body);
  if (parts === null) {
    return null;
  }

  const normalizedIntDigits = stripLeadingZeros(parts.integerDigits);
  if (normalizedIntDigits.length > 6) {
    return null;
  }

  const paddedFraction = parts.fractionDigits.padEnd(2, "0");
  const firstTwoDecimals = paddedFraction.slice(0, 2);
  const thirdDecimal = parts.fractionDigits[2];

  let bpsAbs = BigInt(normalizedIntDigits) * 100n + BigInt(firstTwoDecimals);
  if (thirdDecimal !== undefined && Number(thirdDecimal) >= 5) {
    bpsAbs += 1n;
  }

  const signedBps = bpsAbs === 0n ? 0n : sign * bpsAbs;
  if (
    signedBps < MIN_RETURN_BPS_BIGINT ||
    signedBps > MAX_RETURN_BPS_BIGINT
  ) {
    return null;
  }

  const result = Number(signedBps);
  return Object.is(result, -0) || result === 0 ? 0 : result;
}

export function formatBpsToInput(
  bps: number | null,
  options?: { showSign?: boolean },
): string {
  if (bps === null) {
    return "";
  }
  return formatBpsWithSuffix(bps, "", {
    showSign: options?.showSign ?? true,
    decimals: 2,
  });
}

export function formatKidHundredths(
  hundredths: number | null,
  options?: { decimals?: 1 | 2; showScale?: boolean },
): string {
  if (hundredths === null || !Number.isFinite(hundredths)) {
    return "N/D";
  }

  const decimals = options?.decimals ?? 2;
  const showScale = options?.showScale ?? true;
  const clamped = Math.max(0, Math.min(700, Math.trunc(hundredths)));

  let formatted: string;
  if (decimals === 1) {
    const tenths = Math.floor((clamped + 5) / 10);
    const whole = Math.floor(tenths / 10);
    const frac = String(tenths % 10);
    formatted = `${whole},${frac}`;
  } else {
    const whole = Math.floor(clamped / 100);
    const frac = String(clamped % 100).padStart(2, "0");
    formatted = `${whole},${frac}`;
  }

  return showScale ? `${formatted} / 7` : formatted;
}

export function formatDecimalPrice(priceText: string | null): string {
  if (priceText === null) {
    return "N/D";
  }

  const trimmed = priceText.trim();
  if (trimmed.length === 0) {
    return "N/D";
  }

  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (match === null || match[1] === undefined) {
    return "N/D";
  }

  const normalizedInt = stripLeadingZeros(match[1]);
  const groupedInt = groupDigitsWithDots(normalizedInt);
  const fractionPart = match[2];

  return fractionPart !== undefined && fractionPart.length > 0
    ? `${groupedInt},${fractionPart}`
    : groupedInt;
}

const MAX_PRICE_INTEGER_DIGITS = 15;
const MAX_PRICE_DECIMAL_PLACES = 6;

export function parseDecimalPriceInput(raw: string): string | null {
  if (raw.length > MAX_NUMERIC_INPUT_LENGTH) {
    return null;
  }
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.startsWith("-") ||
    trimmed.startsWith("+") ||
    trimmed.includes("%")
  ) {
    return null;
  }

  const parts = splitUnsignedDecimal(trimmed);
  if (parts === null || parts.fractionDigits.length > MAX_PRICE_DECIMAL_PLACES) {
    return null;
  }

  const normalizedInt = stripLeadingZeros(parts.integerDigits);
  if (normalizedInt.length > MAX_PRICE_INTEGER_DIGITS) {
    return null;
  }

  const normalized =
    parts.fractionDigits.length > 0
      ? `${normalizedInt}.${parts.fractionDigits}`
      : normalizedInt;

  if (!/[1-9]/.test(normalized)) {
    return null;
  }

  return normalized;
}
