import type { MarketFundExtendedSummaryData } from "@/domain/ports/MarketDataProvider";
import { AnalysisYearSchema } from "@/shared/contracts/instruments.contract";
import {
  MARKET_SHEET_MAX_RETURN_BPS,
  MARKET_SHEET_MIN_RETURN_BPS,
  MAX_MARKET_FUND_QUARTERLY_RETURNS,
  MAX_MARKET_FUND_RISK_STATS,
  MarketSheetRiskPeriodSchema,
  type MarketFundPerformanceOverview,
  type MarketFundQuarterlyReturn,
  type MarketFundRiskStat,
  type MarketFundTrailingRank,
  type MarketFundTrailingReturns,
  type MarketFundTrailingReturnWindow,
  type MarketSheetRiskPeriod,
} from "@/shared/contracts/market-fund-sheet.contract";
import {
  boundedInteger,
  boundedRatioToHundredths,
  percentPointsToBoundedBps,
  signedRatioToBoundedBps,
  type YahooQuoteSummaryPerformanceOverviewLike,
  type YahooQuoteSummaryPeriodRangeLike,
  type YahooQuoteSummaryQuarterlyRowLike,
  type YahooQuoteSummaryResponse,
  type YahooQuoteSummaryRiskRowLike,
  type YahooQuoteSummaryTrailingReturnsLike,
} from "./yahoo-summary.types";

const MAX_RAW_RISK_ROWS = 20;
const MAX_RAW_QUARTERLY_ROWS = 100;
const MAX_YEARS_COUNT = 200;
const SIGNED_HUNDREDTHS_BOUNDS = { min: -1_000_000, max: 1_000_000 } as const;
const RISK_PERIOD_ORDER: readonly MarketSheetRiskPeriod[] = ["3y", "5y", "10y"];

export type MarketFundPerformanceSummaryData = Pick<
  MarketFundExtendedSummaryData,
  "trailingReturns" | "performanceOverview" | "riskStats" | "quarterlyReturns"
>;

function hasAnyNonNull(record: Record<string, unknown>): boolean {
  return Object.values(record).some((value) => value !== null);
}

function toReturnBps(raw: number | null | undefined): number | null {
  return signedRatioToBoundedBps(
    raw,
    MARKET_SHEET_MIN_RETURN_BPS,
    MARKET_SHEET_MAX_RETURN_BPS,
  );
}

function mapTrailingReturnWindow(
  raw: YahooQuoteSummaryTrailingReturnsLike | null | undefined,
): MarketFundTrailingReturnWindow {
  return {
    ytdBps: toReturnBps(raw?.ytd),
    oneMonthBps: toReturnBps(raw?.oneMonth),
    threeMonthBps: toReturnBps(raw?.threeMonth),
    oneYearBps: toReturnBps(raw?.oneYear),
    threeYearBps: toReturnBps(raw?.threeYear),
    fiveYearBps: toReturnBps(raw?.fiveYear),
    tenYearBps: toReturnBps(raw?.tenYear),
    lastBullMktBps: toReturnBps(raw?.lastBullMkt),
    lastBearMktBps: toReturnBps(raw?.lastBearMkt),
  };
}

function mapTrailingRank(
  raw: YahooQuoteSummaryPeriodRangeLike | null | undefined,
): MarketFundTrailingRank {
  return {
    ytd: boundedInteger(raw?.ytd, 1, 100),
    oneMonth: boundedInteger(raw?.oneMonth, 1, 100),
    threeMonth: boundedInteger(raw?.threeMonth, 1, 100),
    oneYear: boundedInteger(raw?.oneYear, 1, 100),
    threeYear: boundedInteger(raw?.threeYear, 1, 100),
    fiveYear: boundedInteger(raw?.fiveYear, 1, 100),
    tenYear: boundedInteger(raw?.tenYear, 1, 100),
  };
}

function mapTrailingReturns(
  perf: YahooQuoteSummaryResponse["fundPerformance"],
): MarketFundTrailingReturns | null {
  if (!perf) {
    return null;
  }
  const fundWindow = mapTrailingReturnWindow(
    perf.trailingReturns ?? perf.trailingReturnsNav,
  );
  const categoryWindow = mapTrailingReturnWindow(perf.trailingReturnsCat);
  const rankInCategory = mapTrailingRank(perf.rankInCategory);

  if (
    !hasAnyNonNull(fundWindow) &&
    !hasAnyNonNull(categoryWindow) &&
    !hasAnyNonNull(rankInCategory)
  ) {
    return null;
  }

  return {
    fund: fundWindow,
    category: categoryWindow,
    rankInCategory,
  };
}

function mapPerformanceOverview(
  raw: YahooQuoteSummaryPerformanceOverviewLike | null | undefined,
): MarketFundPerformanceOverview | null {
  if (!raw) {
    return null;
  }
  const mapped: MarketFundPerformanceOverview = {
    numYearsUp: boundedInteger(raw.numYearsUp, 0, MAX_YEARS_COUNT),
    numYearsDown: boundedInteger(raw.numYearsDown, 0, MAX_YEARS_COUNT),
    bestOneYrBps: toReturnBps(raw.bestOneYrTotalReturn),
    worstOneYrBps: toReturnBps(raw.worstOneYrTotalReturn),
    bestThreeYrBps: toReturnBps(raw.bestThreeYrTotalReturn),
    worstThreeYrBps: toReturnBps(raw.worstThreeYrTotalReturn),
  };
  return hasAnyNonNull(mapped) ? mapped : null;
}

function indexRiskRowsByPeriod(
  rows: readonly YahooQuoteSummaryRiskRowLike[] | null | undefined,
): Map<MarketSheetRiskPeriod, YahooQuoteSummaryRiskRowLike> {
  const byPeriod = new Map<MarketSheetRiskPeriod, YahooQuoteSummaryRiskRowLike>();
  for (const row of (rows ?? []).slice(0, MAX_RAW_RISK_ROWS)) {
    const rawPeriod =
      typeof row.year === "string" ? row.year.trim().toLowerCase() : "";
    const parsedPeriod = MarketSheetRiskPeriodSchema.safeParse(rawPeriod);
    if (!parsedPeriod.success || byPeriod.has(parsedPeriod.data)) {
      continue;
    }
    byPeriod.set(parsedPeriod.data, row);
  }
  return byPeriod;
}

function buildRiskStatForPeriod(
  period: MarketSheetRiskPeriod,
  fundRow: YahooQuoteSummaryRiskRowLike | undefined,
  catRow: YahooQuoteSummaryRiskRowLike | undefined,
): MarketFundRiskStat | null {
  const metrics = {
    alphaBps: percentPointsToBoundedBps(
      fundRow?.alpha,
      MARKET_SHEET_MIN_RETURN_BPS,
      MARKET_SHEET_MAX_RETURN_BPS,
    ),
    categoryAlphaBps: percentPointsToBoundedBps(
      catRow?.alpha,
      MARKET_SHEET_MIN_RETURN_BPS,
      MARKET_SHEET_MAX_RETURN_BPS,
    ),
    betaHundredths: boundedRatioToHundredths(
      fundRow?.beta,
      SIGNED_HUNDREDTHS_BOUNDS,
    ),
    categoryBetaHundredths: boundedRatioToHundredths(
      catRow?.beta,
      SIGNED_HUNDREDTHS_BOUNDS,
    ),
    rSquaredBps: percentPointsToBoundedBps(fundRow?.rSquared, 0, 10_000),
    categoryRSquaredBps: percentPointsToBoundedBps(catRow?.rSquared, 0, 10_000),
    stdDevBps: percentPointsToBoundedBps(
      fundRow?.stdDev,
      0,
      MARKET_SHEET_MAX_RETURN_BPS,
    ),
    categoryStdDevBps: percentPointsToBoundedBps(
      catRow?.stdDev,
      0,
      MARKET_SHEET_MAX_RETURN_BPS,
    ),
    sharpeHundredths: boundedRatioToHundredths(
      fundRow?.sharpeRatio,
      SIGNED_HUNDREDTHS_BOUNDS,
    ),
    categorySharpeHundredths: boundedRatioToHundredths(
      catRow?.sharpeRatio,
      SIGNED_HUNDREDTHS_BOUNDS,
    ),
    treynorHundredths: boundedRatioToHundredths(
      fundRow?.treynorRatio,
      SIGNED_HUNDREDTHS_BOUNDS,
    ),
    categoryTreynorHundredths: boundedRatioToHundredths(
      catRow?.treynorRatio,
      SIGNED_HUNDREDTHS_BOUNDS,
    ),
    meanAnnualReturnBps: percentPointsToBoundedBps(
      fundRow?.meanAnnualReturn,
      MARKET_SHEET_MIN_RETURN_BPS,
      MARKET_SHEET_MAX_RETURN_BPS,
    ),
    categoryMeanAnnualReturnBps: percentPointsToBoundedBps(
      catRow?.meanAnnualReturn,
      MARKET_SHEET_MIN_RETURN_BPS,
      MARKET_SHEET_MAX_RETURN_BPS,
    ),
  };

  if (!hasAnyNonNull(metrics)) {
    return null;
  }
  return { period, ...metrics };
}

function mapRiskStats(
  perf: YahooQuoteSummaryResponse["fundPerformance"],
): MarketFundRiskStat[] {
  const fundByPeriod = indexRiskRowsByPeriod(
    perf?.riskOverviewStatistics?.riskStatistics,
  );
  const catByPeriod = indexRiskRowsByPeriod(
    perf?.riskOverviewStatisticsCat?.riskStatisticsCat,
  );
  const results: MarketFundRiskStat[] = [];

  for (const period of RISK_PERIOD_ORDER) {
    const fundRow = fundByPeriod.get(period);
    const catRow = catByPeriod.get(period);
    if (!fundRow && !catRow) {
      continue;
    }
    const stat = buildRiskStatForPeriod(period, fundRow, catRow);
    if (stat !== null) {
      results.push(stat);
    }
  }

  return results.slice(0, MAX_MARKET_FUND_RISK_STATS);
}

function mapQuarterlyReturns(
  rows: readonly YahooQuoteSummaryQuarterlyRowLike[] | null | undefined,
): MarketFundQuarterlyReturn[] {
  const byYear = new Map<number, MarketFundQuarterlyReturn>();

  for (const row of (rows ?? []).slice(0, MAX_RAW_QUARTERLY_ROWS)) {
    const parsedYear = AnalysisYearSchema.safeParse(row.year);
    if (!parsedYear.success || byYear.has(parsedYear.data)) {
      continue;
    }
    const quarters = {
      q1Bps: toReturnBps(row.q1),
      q2Bps: toReturnBps(row.q2),
      q3Bps: toReturnBps(row.q3),
      q4Bps: toReturnBps(row.q4),
    };
    if (!hasAnyNonNull(quarters)) {
      continue;
    }
    byYear.set(parsedYear.data, { year: parsedYear.data, ...quarters });
  }

  return Array.from(byYear.values())
    .sort((a, b) => b.year - a.year)
    .slice(0, MAX_MARKET_FUND_QUARTERLY_RETURNS);
}

export function mapQuoteSummaryToPerformance(
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketFundPerformanceSummaryData {
  const perf = raw?.fundPerformance;
  return {
    trailingReturns: mapTrailingReturns(perf),
    performanceOverview: mapPerformanceOverview(perf?.performanceOverview),
    riskStats: mapRiskStats(perf),
    quarterlyReturns: mapQuarterlyReturns(perf?.pastQuarterlyReturns?.returns),
  };
}
