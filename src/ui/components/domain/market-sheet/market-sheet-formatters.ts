import { formatBpsToPercent, formatDecimalPrice } from "@/shared/formatters";
import { formatIsoDateShortEs } from "@/ui/components/domain/historical/historical-utils";

function groupUnsignedInt(whole: number): string {
  return String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatSignedHundredths(
  hundredths: number | null,
  options?: { readonly suffix?: string; readonly showSign?: boolean },
): string {
  if (hundredths === null || !Number.isSafeInteger(hundredths)) {
    return "N/D";
  }
  const abs = Math.abs(hundredths);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  const sign =
    hundredths < 0 ? "-" : hundredths > 0 && options?.showSign ? "+" : "";
  const suffix = options?.suffix ?? "";
  return `${sign}${groupUnsignedInt(whole)},${frac}${suffix}`;
}

export function formatIntegerCountEs(value: number | null): string {
  if (value === null || !Number.isSafeInteger(value) || value < 0) {
    return "N/D";
  }
  return groupUnsignedInt(value);
}

export function formatPriceWithCurrency(
  priceText: string | null,
  currency: string | null,
): string {
  const formatted = formatDecimalPrice(priceText);
  if (formatted === "N/D") {
    return "N/D";
  }
  const code = currency?.trim().toUpperCase() ?? "";
  if (code === "EUR") {
    return `${formatted} €`;
  }
  if (code === "USD") {
    return `${formatted} $`;
  }
  if (code === "GBP") {
    return `${formatted} £`;
  }
  return code.length > 0 ? `${formatted} ${code}` : formatted;
}

export function formatFetchedAtEs(isoDateTime: string | null): string | null {
  if (isoDateTime === null) {
    return null;
  }
  const isoDate = isoDateTime.slice(0, 10);
  const formatted = formatIsoDateShortEs(isoDate);
  return formatted === "—" ? null : formatted;
}

export function formatRankQuartile(rank: number | null): string {
  if (rank === null || !Number.isInteger(rank) || rank < 1 || rank > 100) {
    return "N/D";
  }
  const quartile =
    rank <= 25 ? "Q1" : rank <= 50 ? "Q2" : rank <= 75 ? "Q3" : "Q4";
  return `${quartile} · ${rank}%`;
}

export interface TerComparisonBadge {
  readonly label: string;
  readonly variant: "positive" | "warning" | "neutral";
}

export function formatTerComparisonDelta(
  terBps: number | null,
  categoryTerBps: number | null,
): TerComparisonBadge | null {
  if (terBps === null || categoryTerBps === null) {
    return null;
  }
  const diffBps = terBps - categoryTerBps;
  if (diffBps === 0) {
    return { label: "En línea", variant: "neutral" };
  }
  const formatted = formatBpsToPercent(diffBps, { showSign: true }).replace(
    "%",
    " pp",
  );
  return diffBps < 0
    ? { label: `${formatted} vs cat.`, variant: "positive" }
    : { label: `${formatted} vs cat.`, variant: "warning" };
}

function parseScaledDecimalBigInt(
  raw: string | null,
  scale: number,
): bigint | null {
  if (raw === null) {
    return null;
  }
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw.trim());
  if (match === null || match[1] === undefined) {
    return null;
  }
  const frac = (match[2] ?? "").slice(0, scale).padEnd(scale, "0");
  return BigInt(`${match[1]}${frac}`);
}

export function compute52WeekPositionPercent(
  lowText: string | null,
  highText: string | null,
  currentText: string | null,
): number | null {
  const low = parseScaledDecimalBigInt(lowText, 6);
  const high = parseScaledDecimalBigInt(highText, 6);
  const current = parseScaledDecimalBigInt(currentText, 6);
  if (low === null || high === null || current === null || high <= low) {
    return null;
  }
  const pct = Number(((current - low) * 100n) / (high - low));
  return Math.max(0, Math.min(100, pct));
}
