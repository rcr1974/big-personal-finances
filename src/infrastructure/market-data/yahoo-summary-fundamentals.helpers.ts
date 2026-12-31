import type { MarketFundExtendedSummaryData } from "@/domain/ports/MarketDataProvider";
import {
  MARKET_SHEET_MAX_MEDIAN_CAP_MILLIONS,
  MARKET_SHEET_MAX_RETURN_BPS,
  MARKET_SHEET_MAX_TURNOVER_BPS,
  MARKET_SHEET_MIN_RETURN_BPS,
  type MarketFundBondMetrics,
  type MarketFundBondRatings,
  type MarketFundEquityMetrics,
} from "@/shared/contracts/market-fund-sheet.contract";
import {
  formatUtcIsoDate,
  normalizeOptionalString,
  normalizePositivePriceToText,
} from "./yahoo-chart.helpers";
import {
  amountToBoundedMillions,
  boundedInteger,
  boundedRatioToHundredths,
  nonNegativeRoundedInt,
  ratioToBoundedBps,
  signedRatioToBoundedBps,
  type YahooQuoteSummaryEquityHoldingsLike,
  type YahooQuoteSummaryResponse,
} from "./yahoo-summary.types";

const MAX_EXCHANGE_NAME_LENGTH = 40;
const MAX_LEGAL_TYPE_LENGTH = 60;
const MAX_MANAGER_NAME_LENGTH = 120;
const MAX_CREDIT_QUALITY_LENGTH = 24;
const MAX_RAW_BOND_RATINGS = 50;

const POSITIVE_HUNDREDTHS_BOUNDS = {
  min: 1,
  max: 1_000_000,
  strictlyPositive: true,
} as const;
const NON_NEGATIVE_HUNDREDTHS_BOUNDS = {
  min: 0,
  max: 1_000_000,
} as const;

const BOND_RATING_KEY_MAP: ReadonlyMap<string, keyof MarketFundBondRatings> =
  new Map([
    ["aaa", "aaaBps"],
    ["aa", "aaBps"],
    ["a", "aBps"],
    ["bbb", "bbbBps"],
    ["bb", "bbBps"],
    ["b", "bBps"],
    ["below_b", "belowBBps"],
    ["us_government", "usGovernmentBps"],
    ["other", "otherBps"],
  ]);

export type MarketFundFundamentalsSummaryData = Omit<
  MarketFundExtendedSummaryData,
  "trailingReturns" | "performanceOverview" | "riskStats" | "quarterlyReturns"
>;

function hasAnyNonNull(record: Record<string, unknown>): boolean {
  return Object.values(record).some((value) => value !== null);
}

function firstMapped<TInput, TOutput>(
  candidates: readonly TInput[],
  mapper: (candidate: TInput) => TOutput | null,
): TOutput | null {
  for (const candidate of candidates) {
    const mapped = mapper(candidate);
    if (mapped !== null) {
      return mapped;
    }
  }
  return null;
}

function readObjectField(
  source: object | null | undefined,
  key: string,
): unknown {
  if (typeof source !== "object" || source === null) {
    return undefined;
  }
  return Reflect.get(source, key);
}

function readNumericField(
  source: object | null | undefined,
  keys: readonly string[],
): number | null {
  return firstMapped(keys, (key) => {
    const raw = readObjectField(source, key);
    return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
  });
}

function toPositiveHundredths(raw: number | null | undefined): number | null {
  return boundedRatioToHundredths(raw, POSITIVE_HUNDREDTHS_BOUNDS);
}

function toGrowthBps(raw: number | null | undefined): number | null {
  return signedRatioToBoundedBps(
    raw,
    MARKET_SHEET_MIN_RETURN_BPS,
    MARKET_SHEET_MAX_RETURN_BPS,
  );
}

function mapMetadataAndFees(raw: YahooQuoteSummaryResponse) {
  const fundProfile = raw.fundProfile;
  const fees = fundProfile?.feesExpensesInvestment;
  const feesCat = fundProfile?.feesExpensesInvestmentCat;
  const management = fundProfile?.managementInfo;
  const stats = raw.defaultKeyStatistics;

  // styleBoxUrl se ignora explícitamente para proteger CSP (img-src 'self' data:)
  return {
    exchangeName: normalizeOptionalString(
      raw.price?.exchangeName,
      MAX_EXCHANGE_NAME_LENGTH,
    ),
    legalType: firstMapped(
      [fundProfile?.legalType, stats?.legalType],
      (v) => normalizeOptionalString(v, MAX_LEGAL_TYPE_LENGTH),
    ),
    fundInceptionDate: formatUtcIsoDate(stats?.fundInceptionDate),
    categoryTerBps: ratioToBoundedBps(
      readNumericField(feesCat, [
        "annualReportExpenseRatio",
        "netExpRatio",
        "grossExpRatio",
      ]),
      10_000,
    ),
    annualHoldingsTurnoverBps: firstMapped(
      [fees?.annualHoldingsTurnover, stats?.annualHoldingsTurnover],
      (v) => ratioToBoundedBps(v, MARKET_SHEET_MAX_TURNOVER_BPS),
    ),
    managerName: normalizeOptionalString(
      management?.managerName,
      MAX_MANAGER_NAME_LENGTH,
    ),
    managerStartDate: formatUtcIsoDate(
      management?.startdate ?? management?.startDate,
    ),
  };
}

function mapMorningstarRatings(raw: YahooQuoteSummaryResponse) {
  const stats = raw.defaultKeyStatistics;
  const perf = raw.fundPerformance;
  return {
    morningstarOverallRating: boundedInteger(
      stats?.morningStarOverallRating,
      1,
      5,
    ),
    morningstarReturnRating: boundedInteger(
      perf?.performanceOverview?.morningStarReturnRating,
      1,
      5,
    ),
    morningstarRiskRating:
      boundedInteger(stats?.morningStarRiskRating, 1, 5) ??
      boundedInteger(perf?.riskOverviewStatistics?.riskRating, 1, 5),
  };
}

function mapMarketPriceAndLiquidity(raw: YahooQuoteSummaryResponse) {
  const price = raw.price;
  const detail = raw.summaryDetail;

  return {
    lastPriceText: firstMapped(
      [price?.regularMarketPrice, detail?.navPrice, detail?.previousClose],
      normalizePositivePriceToText,
    ),
    lastPriceDate: formatUtcIsoDate(price?.regularMarketTime),
    fiftyTwoWeekLowText: normalizePositivePriceToText(detail?.fiftyTwoWeekLow),
    fiftyTwoWeekHighText: normalizePositivePriceToText(
      detail?.fiftyTwoWeekHigh,
    ),
    fiftyDayAvgText: normalizePositivePriceToText(detail?.fiftyDayAverage),
    twoHundredDayAvgText: normalizePositivePriceToText(
      detail?.twoHundredDayAverage,
    ),
    averageVolume: firstMapped(
      [
        detail?.averageVolume,
        price?.averageDailyVolume3Month,
        detail?.averageVolume10days,
        price?.averageDailyVolume10Day,
      ],
      (v) => nonNegativeRoundedInt(v),
    ),
  };
}

function mapEquityMultiples(
  eq: YahooQuoteSummaryEquityHoldingsLike,
  raw: YahooQuoteSummaryResponse,
) {
  return {
    peHundredths: toPositiveHundredths(
      eq.priceToEarnings ?? raw.summaryDetail?.trailingPE,
    ),
    categoryPeHundredths: toPositiveHundredths(eq.priceToEarningsCat),
    pbHundredths: toPositiveHundredths(
      eq.priceToBook ?? raw.defaultKeyStatistics?.priceToBook,
    ),
    categoryPbHundredths: toPositiveHundredths(eq.priceToBookCat),
    psHundredths: toPositiveHundredths(
      eq.priceToSales ?? raw.summaryDetail?.priceToSalesTrailing12Months,
    ),
    categoryPsHundredths: toPositiveHundredths(eq.priceToSalesCat),
    pcfHundredths: toPositiveHundredths(eq.priceToCashflow),
    categoryPcfHundredths: toPositiveHundredths(eq.priceToCashflowCat),
  };
}

function mapEquityMetrics(
  raw: YahooQuoteSummaryResponse,
): MarketFundEquityMetrics | null {
  const eq: YahooQuoteSummaryEquityHoldingsLike =
    raw.topHoldings?.equityHoldings ?? {};

  const metrics: MarketFundEquityMetrics = {
    medianMarketCapMillions: amountToBoundedMillions(
      eq.medianMarketCap,
      MARKET_SHEET_MAX_MEDIAN_CAP_MILLIONS,
    ),
    categoryMedianMarketCapMillions: amountToBoundedMillions(
      eq.medianMarketCapCat,
      MARKET_SHEET_MAX_MEDIAN_CAP_MILLIONS,
    ),
    ...mapEquityMultiples(eq, raw),
    earningsGrowth3yBps: toGrowthBps(eq.threeYearEarningsGrowth),
    categoryEarningsGrowth3yBps: toGrowthBps(eq.threeYearEarningsGrowthCat),
  };

  return hasAnyNonNull(metrics) ? metrics : null;
}

function mapBondRatings(
  rawRatings: readonly Record<string, unknown>[] | null | undefined,
): MarketFundBondRatings {
  const ratings: Record<keyof MarketFundBondRatings, number | null> = {
    aaaBps: null,
    aaBps: null,
    aBps: null,
    bbbBps: null,
    bbBps: null,
    bBps: null,
    belowBBps: null,
    usGovernmentBps: null,
    otherBps: null,
  };

  for (const entry of (rawRatings ?? []).slice(0, MAX_RAW_BOND_RATINGS)) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    for (const [key, rawValue] of Object.entries(entry)) {
      const targetKey = BOND_RATING_KEY_MAP.get(key);
      if (targetKey === undefined || typeof rawValue !== "number") {
        continue;
      }
      const bps = ratioToBoundedBps(rawValue, 10_000);
      if (bps !== null) {
        ratings[targetKey] = bps;
      }
    }
  }

  return ratings;
}

function mapBondMetrics(
  raw: YahooQuoteSummaryResponse,
): MarketFundBondMetrics | null {
  const ratings = mapBondRatings(raw.topHoldings?.bondRatings);
  const bondHoldings = raw.topHoldings?.bondHoldings;

  const effectiveDurationHundredths = boundedRatioToHundredths(
    readNumericField(bondHoldings, ["duration", "effectiveDuration"]),
    NON_NEGATIVE_HUNDREDTHS_BOUNDS,
  );
  const effectiveMaturityHundredths = boundedRatioToHundredths(
    readNumericField(bondHoldings, ["maturity", "effectiveMaturity"]) ??
      raw.summaryDetail?.averageMaturity,
    NON_NEGATIVE_HUNDREDTHS_BOUNDS,
  );
  const creditQuality = normalizeOptionalString(
    readObjectField(bondHoldings, "creditQuality"),
    MAX_CREDIT_QUALITY_LENGTH,
  );

  if (
    !hasAnyNonNull(ratings) &&
    effectiveDurationHundredths === null &&
    effectiveMaturityHundredths === null &&
    creditQuality === null
  ) {
    return null;
  }

  return {
    ratings,
    effectiveDurationHundredths,
    effectiveMaturityHundredths,
    creditQuality,
  };
}

export function mapQuoteSummaryToFundamentals(
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketFundFundamentalsSummaryData {
  const safeRaw: YahooQuoteSummaryResponse = raw ?? {};
  return {
    ...mapMetadataAndFees(safeRaw),
    ...mapMorningstarRatings(safeRaw),
    ...mapMarketPriceAndLiquidity(safeRaw),
    equityMetrics: mapEquityMetrics(safeRaw),
    bondMetrics: mapBondMetrics(safeRaw),
  };
}
