import type { MarketInstrumentXRayData } from "@/domain/ports/MarketDataProvider";
import {
  normalizeAssetAllocationToCap,
  normalizeHoldingsWeightsToCap,
  normalizeSectorWeightsToCap,
} from "@/domain/services/enrichment/xray-weight-normalizer";
import {
  XRaySectorSchema,
  type XRaySector,
} from "@/shared/contracts/enums.contract";
import type {
  XRayHoldingInput,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";
import { normalizeOptionalString } from "./yahoo-chart.helpers";
import {
  ratioToBoundedBps,
  type YahooQuoteSummaryResponse,
} from "./yahoo-summary.types";

const MAX_HOLDING_NAME_LENGTH = 120;
const MAX_HOLDING_SYMBOL_LENGTH = 24;
const MAX_TOP_HOLDINGS = 10;
export const MAX_RAW_HOLDINGS = 100;
export const MAX_RAW_SECTORS = 50;

type TopHoldingsPayload = NonNullable<YahooQuoteSummaryResponse["topHoldings"]>;

function positiveRatioToHundredths(
  raw: number | null | undefined,
): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    return null;
  }
  const hundredths = Math.round(raw * 100);
  return Number.isSafeInteger(hundredths) && hundredths > 0
    ? hundredths
    : null;
}

function mapOtherAssetBps(topHoldings: TopHoldingsPayload): number | null {
  const parts = [
    topHoldings.otherPosition,
    topHoldings.preferredPosition,
    topHoldings.convertiblePosition,
  ].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0,
  );

  if (parts.length === 0) {
    return null;
  }
  const sum = parts.reduce((acc, value) => acc + value, 0);
  return ratioToBoundedBps(sum, 10_000);
}

function mapAssetMix(
  th: TopHoldingsPayload | null | undefined,
): Pick<
  MarketInstrumentXRayData,
  "stockBps" | "bondBps" | "cashBps" | "otherBps"
> {
  if (!th) {
    return { stockBps: null, bondBps: null, cashBps: null, otherBps: null };
  }
  return normalizeAssetAllocationToCap({
    stockBps: ratioToBoundedBps(th.stockPosition, 10_000),
    bondBps: ratioToBoundedBps(th.bondPosition, 10_000),
    cashBps: ratioToBoundedBps(th.cashPosition, 10_000),
    otherBps: mapOtherAssetBps(th),
  });
}

function mapValuationMetrics(
  raw: YahooQuoteSummaryResponse | null | undefined,
): Pick<
  MarketInstrumentXRayData,
  | "peHundredths"
  | "pbHundredths"
  | "peCategoryHundredths"
  | "pbCategoryHundredths"
> {
  const eq = raw?.topHoldings?.equityHoldings;
  const rawPe = eq?.priceToEarnings ?? raw?.summaryDetail?.trailingPE;
  const rawPb = eq?.priceToBook ?? raw?.defaultKeyStatistics?.priceToBook;

  return {
    peHundredths: positiveRatioToHundredths(rawPe),
    pbHundredths: positiveRatioToHundredths(rawPb),
    peCategoryHundredths: positiveRatioToHundredths(eq?.priceToEarningsCat),
    pbCategoryHundredths: positiveRatioToHundredths(eq?.priceToBookCat),
  };
}

function mapSectorWeights(
  rawWeightings: readonly Record<string, unknown>[] | null | undefined,
): XRaySectorWeight[] {
  const bySector = new Map<XRaySector, number>();

  for (const entry of (rawWeightings ?? []).slice(0, MAX_RAW_SECTORS)) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    for (const [key, rawValue] of Object.entries(entry)) {
      const parsedSector = XRaySectorSchema.safeParse(key);
      if (!parsedSector.success || typeof rawValue !== "number") {
        continue;
      }
      const weightBps = ratioToBoundedBps(rawValue, 10_000);
      if (weightBps === null || weightBps <= 0) {
        continue;
      }
      const prev = bySector.get(parsedSector.data) ?? 0;
      bySector.set(parsedSector.data, Math.min(10_000, prev + weightBps));
    }
  }

  return normalizeSectorWeightsToCap(
    Array.from(bySector.entries()).map(([sector, weightBps]) => ({
      sector,
      weightBps,
    })),
  );
}

function mapTopHoldings(
  rawHoldings: TopHoldingsPayload["holdings"] | undefined,
): XRayHoldingInput[] {
  const mapped: XRayHoldingInput[] = [];

  for (const item of (rawHoldings ?? []).slice(0, MAX_RAW_HOLDINGS)) {
    const name = normalizeOptionalString(
      item.holdingName,
      MAX_HOLDING_NAME_LENGTH,
    );
    const weightBps = ratioToBoundedBps(item.holdingPercent, 10_000);
    if (name === null || weightBps === null || weightBps <= 0) {
      continue;
    }
    const symbol =
      normalizeOptionalString(
        item.symbol,
        MAX_HOLDING_SYMBOL_LENGTH,
      )?.toUpperCase() ?? null;
    mapped.push({ symbol, name, weightBps });
  }

  return normalizeHoldingsWeightsToCap(
    mapped
      .sort(
        (a, b) =>
          b.weightBps - a.weightBps || a.name.localeCompare(b.name, "es-ES"),
      )
      .slice(0, MAX_TOP_HOLDINGS),
  );
}

export function mapQuoteSummaryToXRay(
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketInstrumentXRayData {
  const th = raw?.topHoldings;
  return {
    ...mapAssetMix(th),
    ...mapValuationMetrics(raw),
    topHoldings: mapTopHoldings(th?.holdings),
    sectorWeights: mapSectorWeights(th?.sectorWeightings),
  };
}
