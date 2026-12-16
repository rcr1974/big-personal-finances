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
