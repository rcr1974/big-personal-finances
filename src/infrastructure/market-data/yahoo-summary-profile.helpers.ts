import type { MarketInstrumentProfileData } from "@/domain/ports/MarketDataProvider";
import {
  MAX_AUM_MILLIONS,
  MAX_DIVIDEND_YIELD_BPS,
} from "@/shared/contracts/watchlist-fields.contract";
import {
  normalizeOptionalString,
  stripUnsafeControlAndBidiChars,
} from "./yahoo-chart.helpers";
import {
  ratioToBoundedBps,
  type YahooQuoteSummaryResponse,
} from "./yahoo-summary.types";

const MAX_SHORT_NAME_LENGTH = 120;
const MAX_ASSET_MANAGER_LENGTH = 100;
const MAX_CATEGORY_LENGTH = 100;
const MAX_CURRENCY_LENGTH = 12;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_DESCRIPTION_SCAN_LENGTH = 20_000;

function amountToMillions(raw: number | null | undefined): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    return null;
  }
  const millions = Math.round(raw / 1_000_000);
  if (
    !Number.isSafeInteger(millions) ||
    millions < 0 ||
    millions > MAX_AUM_MILLIONS
  ) {
    return null;
  }
  return millions;
}

function sanitizeDescription(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const cleaned = stripUnsafeControlAndBidiChars(raw, {
    preserveNewlinesAndTabs: true,
    maxScanLength: MAX_DESCRIPTION_SCAN_LENGTH,
  });
  const trimmed = cleaned.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.length > MAX_DESCRIPTION_LENGTH
    ? trimmed.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd()
    : trimmed;
}

function firstNormalizedText(
  candidates: readonly unknown[],
  maxLength: number,
): string | null {
  for (const candidate of candidates) {
    const normalized = normalizeOptionalString(candidate, maxLength);
    if (normalized !== null) {
      return normalized;
    }
  }
  return null;
}

function firstValidBps(
  candidates: readonly (number | null | undefined)[],
  maxBps: number,
): number | null {
  for (const candidate of candidates) {
    const bps = ratioToBoundedBps(candidate, maxBps);
    if (bps !== null) {
      return bps;
    }
  }
  return null;
}

function firstValidMillions(
  candidates: readonly (number | null | undefined)[],
): number | null {
  for (const candidate of candidates) {
    const millions = amountToMillions(candidate);
    if (millions !== null) {
      return millions;
    }
  }
  return null;
}

function firstSanitizedDescription(
  candidates: readonly unknown[],
): string | null {
  for (const candidate of candidates) {
    const sanitized = sanitizeDescription(candidate);
    if (sanitized !== null) {
      return sanitized;
    }
  }
  return null;
}

function resolveProfileCurrency(raw: YahooQuoteSummaryResponse): string | null {
  const currency = firstNormalizedText(
    [raw.summaryDetail?.currency, raw.price?.currency],
    MAX_CURRENCY_LENGTH,
  );
  return currency !== null ? currency.toUpperCase() : null;
}

function resolveProfileShortName(
  raw: YahooQuoteSummaryResponse,
): string | null {
  return firstNormalizedText(
    [
      raw.price?.shortName,
      raw.price?.longName,
      raw.summaryProfile?.name,
      raw.assetProfile?.name,
    ],
    MAX_SHORT_NAME_LENGTH,
  );
}

function resolveProfileCategory(raw: YahooQuoteSummaryResponse): string | null {
  return firstNormalizedText(
    [
      raw.fundProfile?.categoryName,
      raw.fundPerformance?.fundCategoryName,
      raw.assetProfile?.sectorDisp,
      raw.assetProfile?.sector,
    ],
    MAX_CATEGORY_LENGTH,
  );
}

function resolveProfileFinancials(
  raw: YahooQuoteSummaryResponse,
  currency: string | null,
): Pick<
  MarketInstrumentProfileData,
  "terBps" | "aumMillions" | "aumCurrency" | "dividendYieldBps"
> {
  const fees = raw.fundProfile?.feesExpensesInvestment;
  const summaryDetail = raw.summaryDetail;

  const aumMillions = firstValidMillions([
    summaryDetail?.totalAssets,
    fees?.totalNetAssets,
    summaryDetail?.marketCap,
  ]);

  return {
    terBps: firstValidBps(
      [
        fees?.annualReportExpenseRatio,
        fees?.netExpRatio,
        fees?.grossExpRatio,
      ],
      10_000,
    ),
    aumMillions,
    aumCurrency: aumMillions !== null ? currency : null,
    dividendYieldBps: firstValidBps(
      [
        summaryDetail?.yield,
        summaryDetail?.dividendYield,
        summaryDetail?.trailingAnnualDividendYield,
      ],
      MAX_DIVIDEND_YIELD_BPS,
    ),
  };
}

function resolveProfileDescription(
  raw: YahooQuoteSummaryResponse,
): string | null {
  return firstSanitizedDescription([
    raw.summaryProfile?.longBusinessSummary,
    raw.assetProfile?.longBusinessSummary,
    raw.summaryProfile?.description,
    raw.assetProfile?.description,
  ]);
}

export function mapQuoteSummaryToProfile(
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketInstrumentProfileData {
  const safeRaw: YahooQuoteSummaryResponse = raw ?? {};
  const currency = resolveProfileCurrency(safeRaw);
  const financials = resolveProfileFinancials(safeRaw, currency);

  return {
    shortName: resolveProfileShortName(safeRaw),
    currency,
    assetManager: normalizeOptionalString(
      safeRaw.fundProfile?.family,
      MAX_ASSET_MANAGER_LENGTH,
    ),
    category: resolveProfileCategory(safeRaw),
    ...financials,
    description: resolveProfileDescription(safeRaw),
  };
}
