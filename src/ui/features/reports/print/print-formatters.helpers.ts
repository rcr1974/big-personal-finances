import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";
import type { ExecutiveBucketsSectionDto } from "@/shared/contracts/reports.contract";
import {
  formatBpsToPercent,
  formatYearMonthLong,
  formatYearMonthShort,
  MONTHS_SHORT,
} from "@/shared/formatters";

const PRINT_BUCKET_COMPACT_LABELS: Readonly<Record<PatrimonialBucket, string>> =
  {
    safety_liquidity: "Seguridad",
    defensive_income: "Renta defensiva",
    liquid_growth: "Crecimiento",
    alternatives_illiquid: "Alternativos",
  };

export function formatGeneratedDateEs(isoDatetime: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDatetime);
  if (match === null) {
    return isoDatetime;
  }
  const year = match[1] ?? "";
  const monthIdx = Number.parseInt(match[2] ?? "1", 10) - 1;
  const day = Number.parseInt(match[3] ?? "1", 10);
  const monthShort = MONTHS_SHORT[monthIdx]?.toLowerCase() ?? "";
  return `${day} ${monthShort} ${year}`;
}

export function formatPeriodRangeLong(
  fromMonth: string,
  toMonth: string,
): string {
  if (fromMonth === toMonth) {
    return formatYearMonthLong(fromMonth);
  }
  return `${formatYearMonthLong(fromMonth)} – ${formatYearMonthLong(toMonth)}`;
}

export function formatPeriodRangeShort(
  fromMonth: string,
  toMonth: string,
): string {
  if (fromMonth === toMonth) {
    return formatYearMonthShort(fromMonth);
  }
  return `${formatYearMonthShort(fromMonth)} – ${formatYearMonthShort(toMonth)}`;
}

export function isSameCalendarYear(
  points: readonly { readonly yearMonth: string }[],
): boolean {
  const firstYear = points[0]?.yearMonth.slice(0, 4);
  if (firstYear === undefined) {
    return true;
  }
  return points.every((point) => point.yearMonth.slice(0, 4) === firstYear);
}

export function formatChartMonthTick(
  yearMonth: string,
  sameYear: boolean,
): string {
  if (!sameYear) {
    return formatYearMonthShort(yearMonth);
  }
  const monthIdx = Number.parseInt(yearMonth.slice(5, 7), 10) - 1;
  return MONTHS_SHORT[monthIdx] ?? yearMonth;
}

export function formatDeviationPp(deviationBps: number): string {
  return formatBpsToPercent(deviationBps, {
    showSign: true,
    decimals: 1,
  }).replace(/%$/, "");
}

export function getPrintBucketCompactLabel(key: PatrimonialBucket): string {
  return PRINT_BUCKET_COMPACT_LABELS[key];
}

export function buildAccountBucketLabelMap(
  buckets: ExecutiveBucketsSectionDto,
): ReadonlyMap<string, string> {
  const map = new Map<string, string>();
  for (const bucket of buckets.buckets) {
    const label = PRINT_BUCKET_COMPACT_LABELS[bucket.bucketKey];
    for (const asset of bucket.assets) {
      if (asset.assetKind === "account") {
        map.set(asset.id, label);
      }
    }
  }
  return map;
}
