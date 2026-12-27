const INTEGER_OR_GROUPED_REGEX = /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/;
const DECIMAL_COMMA_REGEX = /^((?:\d+|\d{1,3}(?:\.\d{3})+)),(\d{1,2})$/;
const DECIMAL_DOT_REGEX = /^(\d+)\.(\d{1,2})$/;
const MAX_EUR_INPUT_LENGTH = 64;

function formatIntegerWithDots(whole: number): string {
  const digits = String(whole);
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

function stripEdgeEuroSymbol(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.endsWith("€")) {
    cleaned = cleaned.slice(0, -1).trim();
  }
  if (cleaned.startsWith("€")) {
    cleaned = cleaned.slice(1).trim();
  }
  return cleaned;
}

export function formatCentsToEur(
  cents: number,
  options?: { showSign?: boolean },
): string {
  if (!Number.isFinite(cents)) {
    return "0,00 €";
  }

  const safeCents = Math.trunc(cents);
  const isNegative = safeCents < 0;
  const absCents = Math.abs(safeCents);
  const euros = Math.floor(absCents / 100);
  const remainder = absCents % 100;

  let sign = "";
  if (isNegative) {
    sign = "-";
  } else if (options?.showSign && safeCents > 0) {
    sign = "+";
  }

  return `${sign}${formatIntegerWithDots(euros)},${String(remainder).padStart(2, "0")} €`;
}

export function formatCentsCompactEur(cents: number): string {
  if (!Number.isFinite(cents)) {
    return "0 €";
  }

  const safeCents = Math.trunc(cents);
  if (safeCents === 0) {
    return "0 €";
  }

  const sign = safeCents < 0 ? "-" : "";
  const absCents = Math.abs(safeCents);
  const absEuros = Math.floor((absCents + 50) / 100);

  if (absEuros >= 1_000_000) {
    const tenthsMillions = Math.floor((absEuros + 50_000) / 100_000);
    const wholeM = Math.floor(tenthsMillions / 10);
    const fracM = tenthsMillions % 10;
    return fracM === 0 ? `${sign}${wholeM}M €` : `${sign}${wholeM},${fracM}M €`;
  }

  if (absEuros >= 1_000) {
    const tenthsThousands = Math.floor((absEuros + 50) / 100);
    const wholeK = Math.floor(tenthsThousands / 10);
    const fracK = tenthsThousands % 10;
    return fracK === 0 ? `${sign}${wholeK}k €` : `${sign}${wholeK},${fracK}k €`;
  }

  return `${sign}${absEuros} €`;
}

export function parseEurInputToCents(raw: string): number | null {
  if (raw.length > MAX_EUR_INPUT_LENGTH) {
    return null;
  }

  const cleaned = stripEdgeEuroSymbol(raw);

  if (cleaned.length === 0) {
    return null;
  }

  let sign = 1;
  let unsigned = cleaned;

  if (unsigned.startsWith("-")) {
    sign = -1;
    unsigned = unsigned.slice(1).trim();
  } else if (unsigned.startsWith("+")) {
    unsigned = unsigned.slice(1).trim();
  }

  if (unsigned.length === 0) {
    return null;
  }

  let integerDigits: string;
  let fracDigits: string;

  const commaMatch = DECIMAL_COMMA_REGEX.exec(unsigned);
  if (commaMatch !== null) {
    const [, intPart, decPart] = commaMatch;
    if (intPart === undefined || decPart === undefined) {
      return null;
    }
    integerDigits = intPart.replace(/\./g, "");
    fracDigits = decPart.padEnd(2, "0");
  } else if (INTEGER_OR_GROUPED_REGEX.test(unsigned)) {
    integerDigits = unsigned.replace(/\./g, "");
    fracDigits = "00";
  } else {
    const dotMatch = DECIMAL_DOT_REGEX.exec(unsigned);
    if (dotMatch === null) {
      return null;
    }
    const [, intPart, decPart] = dotMatch;
    if (intPart === undefined || decPart === undefined) {
      return null;
    }
    integerDigits = intPart;
    fracDigits = decPart.padEnd(2, "0");
  }

  const euros = Number.parseInt(integerDigits, 10);
  const centsPart = Number.parseInt(fracDigits, 10);
  const totalAbs = euros * 100 + centsPart;

  if (!Number.isSafeInteger(totalAbs)) {
    return null;
  }

  if (totalAbs === 0) {
    return 0;
  }

  return sign * totalAbs;
}
