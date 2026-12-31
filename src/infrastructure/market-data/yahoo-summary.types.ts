import { ValidationError } from "@/domain/errors/DomainError";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";

export const QUOTE_SUMMARY_MODULES = [
  "price",
  "fundProfile",
  "summaryDetail",
  "summaryProfile",
  "assetProfile",
  "fundPerformance",
  "topHoldings",
  "defaultKeyStatistics",
] as const;

export type YahooQuoteSummaryModule = (typeof QUOTE_SUMMARY_MODULES)[number];

export interface YahooQuoteSummaryCallOptions {
  readonly modules: YahooQuoteSummaryModule[];
}

export interface YahooQuoteSummaryPeriodRangeLike {
  readonly ytd?: number | null | undefined;
  readonly oneMonth?: number | null | undefined;
  readonly threeMonth?: number | null | undefined;
  readonly oneYear?: number | null | undefined;
  readonly threeYear?: number | null | undefined;
  readonly fiveYear?: number | null | undefined;
  readonly tenYear?: number | null | undefined;
}

export interface YahooQuoteSummaryTrailingReturnsLike
  extends YahooQuoteSummaryPeriodRangeLike {
  readonly lastBullMkt?: number | null | undefined;
  readonly lastBearMkt?: number | null | undefined;
}

export interface YahooQuoteSummaryPerformanceOverviewLike {
  readonly morningStarReturnRating?: number | null | undefined;
  readonly numYearsUp?: number | null | undefined;
  readonly numYearsDown?: number | null | undefined;
  readonly bestOneYrTotalReturn?: number | null | undefined;
  readonly worstOneYrTotalReturn?: number | null | undefined;
  readonly bestThreeYrTotalReturn?: number | null | undefined;
  readonly worstThreeYrTotalReturn?: number | null | undefined;
}

export interface YahooQuoteSummaryRiskRowLike {
  readonly year?: string | null | undefined;
  readonly alpha?: number | null | undefined;
  readonly beta?: number | null | undefined;
  readonly rSquared?: number | null | undefined;
  readonly stdDev?: number | null | undefined;
  readonly sharpeRatio?: number | null | undefined;
  readonly treynorRatio?: number | null | undefined;
  readonly meanAnnualReturn?: number | null | undefined;
}

export interface YahooQuoteSummaryQuarterlyRowLike {
  readonly year?: number | null | undefined;
  readonly q1?: number | null | undefined;
  readonly q2?: number | null | undefined;
  readonly q3?: number | null | undefined;
  readonly q4?: number | null | undefined;
}

export interface YahooQuoteSummaryFeesLike {
  readonly annualReportExpenseRatio?: number | null | undefined;
  readonly netExpRatio?: number | null | undefined;
  readonly grossExpRatio?: number | null | undefined;
  readonly totalNetAssets?: number | null | undefined;
  readonly annualHoldingsTurnover?: number | null | undefined;
}

export interface YahooQuoteSummaryEquityHoldingsLike {
  readonly medianMarketCap?: number | null | undefined;
  readonly medianMarketCapCat?: number | null | undefined;
  readonly priceToEarnings?: number | null | undefined;
  readonly priceToBook?: number | null | undefined;
  readonly priceToSales?: number | null | undefined;
  readonly priceToCashflow?: number | null | undefined;
  readonly priceToEarningsCat?: number | null | undefined;
  readonly priceToBookCat?: number | null | undefined;
  readonly priceToSalesCat?: number | null | undefined;
  readonly priceToCashflowCat?: number | null | undefined;
  readonly threeYearEarningsGrowth?: number | null | undefined;
  readonly threeYearEarningsGrowthCat?: number | null | undefined;
}

export interface YahooQuoteSummaryResponse {
  readonly price?:
    | {
        readonly shortName?: string | null | undefined;
        readonly longName?: string | null | undefined;
        readonly currency?: string | null | undefined;
        readonly exchangeName?: string | null | undefined;
        readonly regularMarketPrice?: number | null | undefined;
        readonly regularMarketTime?: Date | null | undefined;
        readonly averageDailyVolume3Month?: number | null | undefined;
        readonly averageDailyVolume10Day?: number | null | undefined;
      }
    | null
    | undefined;
  readonly fundProfile?:
    | {
        readonly family?: string | null | undefined;
        readonly categoryName?: string | null | undefined;
        readonly legalType?: string | null | undefined;
        readonly styleBoxUrl?: string | null | undefined;
        readonly feesExpensesInvestment?:
          | YahooQuoteSummaryFeesLike
          | null
          | undefined;
        readonly feesExpensesInvestmentCat?:
          | YahooQuoteSummaryFeesLike
          | Readonly<Record<string, unknown>>
          | null
          | undefined;
        readonly managementInfo?:
          | {
              readonly managerName?: string | null | undefined;
              readonly startdate?: Date | null | undefined;
              readonly startDate?: Date | null | undefined;
            }
          | null
          | undefined;
      }
    | null
    | undefined;
  readonly fundPerformance?:
    | {
        readonly fundCategoryName?: string | null | undefined;
        readonly trailingReturns?:
          | YahooQuoteSummaryTrailingReturnsLike
          | null
          | undefined;
        readonly trailingReturnsNav?:
          | YahooQuoteSummaryTrailingReturnsLike
          | null
          | undefined;
        readonly trailingReturnsCat?:
          | YahooQuoteSummaryTrailingReturnsLike
          | null
          | undefined;
        readonly rankInCategory?:
          | YahooQuoteSummaryPeriodRangeLike
          | null
          | undefined;
        readonly performanceOverview?:
          | YahooQuoteSummaryPerformanceOverviewLike
          | null
          | undefined;
        readonly riskOverviewStatistics?:
          | {
              readonly riskStatistics?:
                | readonly YahooQuoteSummaryRiskRowLike[]
                | null
                | undefined;
              readonly riskRating?: number | null | undefined;
            }
          | null
          | undefined;
        readonly riskOverviewStatisticsCat?:
          | {
              readonly riskStatisticsCat?:
                | readonly YahooQuoteSummaryRiskRowLike[]
                | null
                | undefined;
            }
          | null
          | undefined;
        readonly pastQuarterlyReturns?:
          | {
              readonly returns?:
                | readonly YahooQuoteSummaryQuarterlyRowLike[]
                | null
                | undefined;
            }
          | null
          | undefined;
      }
    | null
    | undefined;
  readonly summaryDetail?:
    | {
        readonly currency?: string | null | undefined;
        readonly totalAssets?: number | null | undefined;
        readonly marketCap?: number | null | undefined;
        readonly yield?: number | null | undefined;
        readonly dividendYield?: number | null | undefined;
        readonly trailingAnnualDividendYield?: number | null | undefined;
        readonly trailingPE?: number | null | undefined;
        readonly priceToSalesTrailing12Months?: number | null | undefined;
        readonly fiftyTwoWeekLow?: number | null | undefined;
        readonly fiftyTwoWeekHigh?: number | null | undefined;
        readonly fiftyDayAverage?: number | null | undefined;
        readonly twoHundredDayAverage?: number | null | undefined;
        readonly averageVolume?: number | null | undefined;
        readonly averageVolume10days?: number | null | undefined;
        readonly navPrice?: number | null | undefined;
        readonly previousClose?: number | null | undefined;
        readonly averageMaturity?: number | null | undefined;
      }
    | null
    | undefined;
  readonly summaryProfile?:
    | {
        readonly name?: string | null | undefined;
        readonly longBusinessSummary?: string | null | undefined;
        readonly description?: string | null | undefined;
      }
    | null
    | undefined;
  readonly assetProfile?:
    | {
        readonly name?: string | null | undefined;
        readonly sectorDisp?: string | null | undefined;
        readonly sector?: string | null | undefined;
        readonly longBusinessSummary?: string | null | undefined;
        readonly description?: string | null | undefined;
      }
    | null
    | undefined;
  readonly defaultKeyStatistics?:
    | {
        readonly priceToBook?: number | null | undefined;
        readonly legalType?: string | null | undefined;
        readonly fundInceptionDate?: Date | null | undefined;
        readonly annualHoldingsTurnover?: number | null | undefined;
        readonly morningStarOverallRating?: number | null | undefined;
        readonly morningStarRiskRating?: number | null | undefined;
      }
    | null
    | undefined;
  readonly topHoldings?:
    | {
        readonly stockPosition?: number | null | undefined;
        readonly bondPosition?: number | null | undefined;
        readonly cashPosition?: number | null | undefined;
        readonly otherPosition?: number | null | undefined;
        readonly preferredPosition?: number | null | undefined;
        readonly convertiblePosition?: number | null | undefined;
        readonly equityHoldings?:
          | YahooQuoteSummaryEquityHoldingsLike
          | null
          | undefined;
        readonly bondHoldings?: object | null | undefined;
        readonly bondRatings?:
          | readonly Record<string, unknown>[]
          | null
          | undefined;
        readonly sectorWeightings?:
          | readonly Record<string, unknown>[]
          | null
          | undefined;
        readonly holdings?:
          | readonly {
              readonly symbol?: string | null | undefined;
              readonly holdingName?: string | null | undefined;
              readonly holdingPercent?: number | null | undefined;
            }[]
          | null
          | undefined;
      }
    | null
    | undefined;
}

export function validateSummarySymbol(rawSymbol: string): string {
  const parsed = YahooTickerSchema.safeParse(rawSymbol);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Formato de ticker Yahoo no válido.",
      { field: "symbol" },
    );
  }
  return parsed.data;
}

export {
  amountToBoundedMillions,
  boundedInteger,
  boundedRatioToHundredths,
  nonNegativeRoundedInt,
  percentPointsToBoundedBps,
  ratioToBoundedBps,
  signedRatioToBoundedBps,
  type HundredthsBounds,
} from "./yahoo-summary-number.helpers";
