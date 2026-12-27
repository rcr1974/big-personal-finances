function groupUnsignedIntegerWithDots(whole: number): string {
  const digits = String(whole);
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

export function formatHundredthsRatio(
  hundredths: number | null,
  options?: { readonly suffix?: string },
): string {
  if (
    hundredths === null ||
    !Number.isSafeInteger(hundredths) ||
    hundredths < 0
  ) {
    return "N/D";
  }

  const whole = Math.floor(hundredths / 100);
  const frac = String(hundredths % 100).padStart(2, "0");
  const suffix = options?.suffix ?? "x";

  return `${groupUnsignedIntegerWithDots(whole)},${frac}${suffix}`;
}

export function formatAumMillions(
  aumMillions: number | null,
  currency?: string | null,
): string {
  if (
    aumMillions === null ||
    !Number.isSafeInteger(aumMillions) ||
    aumMillions < 0
  ) {
    return "N/D";
  }

  const formattedNumber = groupUnsignedIntegerWithDots(aumMillions);
  const normalizedCurrency =
    currency !== undefined && currency !== null
      ? currency.trim().toUpperCase()
      : "";

  if (normalizedCurrency === "EUR") {
    return `${formattedNumber} M€`;
  }
  if (normalizedCurrency === "USD") {
    return `${formattedNumber} M$`;
  }
  if (normalizedCurrency === "GBP") {
    return `${formattedNumber} M£`;
  }
  if (normalizedCurrency.length > 0) {
    return `${formattedNumber} M ${normalizedCurrency}`;
  }

  return `${formattedNumber} M`;
}
