function formatIntegerWithDots(whole: number): string {
  return String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatRatioToPercent(
  ratio: number,
  options?: { showSign?: boolean; decimals?: number },
): string {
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

export function formatBpsToPercent(
  bps: number | null,
  options?: { showSign?: boolean; decimals?: number },
): string {
  if (bps === null) {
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
    ? `${sign}${wholeText}%`
    : `${sign}${wholeText},${fracText}%`;
}
