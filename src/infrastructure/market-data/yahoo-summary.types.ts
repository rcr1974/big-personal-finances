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

export interface YahooQuoteSummaryResponse {
  readonly price?:
    | {
        readonly shortName?: string | null | undefined;
        readonly longName?: string | null | undefined;
        readonly currency?: string | null | undefined;
      }
    | null
    | undefined;
  readonly fundProfile?:
    | {
        readonly family?: string | null | undefined;
        readonly categoryName?: string | null | undefined;
        readonly feesExpensesInvestment?:
          | {
              readonly annualReportExpenseRatio?: number | null | undefined;
              readonly netExpRatio?: number | null | undefined;
              readonly grossExpRatio?: number | null | undefined;
              readonly totalNetAssets?: number | null | undefined;
            }
          | null
          | undefined;
      }
    | null
    | undefined;
  readonly fundPerformance?:
    | { readonly fundCategoryName?: string | null | undefined }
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
    | { readonly priceToBook?: number | null | undefined }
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
          | {
              readonly priceToEarnings?: number | null | undefined;
              readonly priceToBook?: number | null | undefined;
              readonly priceToEarningsCat?: number | null | undefined;
              readonly priceToBookCat?: number | null | undefined;
            }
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

export function ratioToBoundedBps(
  raw: number | null | undefined,
  maxBps: number,
): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    return null;
  }
  const bps = Math.round(raw * 10_000);
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > maxBps) {
    return null;
  }
  return bps;
}
