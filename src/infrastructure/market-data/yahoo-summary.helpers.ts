import { ValidationError } from "@/domain/errors/DomainError";
import type {
  MarketInstrumentProfileData,
  MarketInstrumentSummary,
  MarketInstrumentXRayData,
} from "@/domain/ports/MarketDataProvider";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import {
  XRaySectorSchema,
  type XRaySector,
} from "@/shared/contracts/enums.contract";
import {
  MAX_AUM_MILLIONS,
  MAX_DIVIDEND_YIELD_BPS,
} from "@/shared/contracts/watchlist-fields.contract";
import type {
  XRayHolding,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";
import { normalizeOptionalString } from "./yahoo-chart.helpers";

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

const MAX_SHORT_NAME_LENGTH = 120;
const MAX_ASSET_MANAGER_LENGTH = 100;
const MAX_CATEGORY_LENGTH = 100;
const MAX_CURRENCY_LENGTH = 12;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_HOLDING_NAME_LENGTH = 120;
const MAX_HOLDING_SYMBOL_LENGTH = 24;
const MAX_TOP_HOLDINGS = 10;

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

function ratioToBoundedBps(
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

function sanitizeDescription(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  let cleaned = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code === 0x09 || code === 0x0a || (code >= 0x20 && code !== 0x7f)) {
      cleaned += raw[i] ?? "";
    }
  }
  const trimmed = cleaned.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.length > MAX_DESCRIPTION_LENGTH
    ? trimmed.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd()
    : trimmed;
}

function mapOtherAssetBps(
  topHoldings: NonNullable<YahooQuoteSummaryResponse["topHoldings"]>,
): number | null {
  const parts = [
    topHoldings.otherPosition,
    topHoldings.preferredPosition,
    topHoldings.convertiblePosition,
  ].filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0);

  if (parts.length === 0) {
    return null;
  }
  const sum = parts.reduce((acc, value) => acc + value, 0);
  return ratioToBoundedBps(sum, 10_000);
}

function mapSectorWeights(
  rawWeightings: readonly Record<string, unknown>[] | null | undefined,
): XRaySectorWeight[] {
  const bySector = new Map<XRaySector, number>();

  for (const entry of rawWeightings ?? []) {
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

  return Array.from(bySector.entries())
    .map(([sector, weightBps]) => ({ sector, weightBps }))
    .sort((a, b) => b.weightBps - a.weightBps || a.sector.localeCompare(b.sector));
}

function mapTopHoldings(
  rawHoldings:
    | NonNullable<YahooQuoteSummaryResponse["topHoldings"]>["holdings"]
    | undefined,
): XRayHolding[] {
  const mapped: XRayHolding[] = [];

  for (const item of rawHoldings ?? []) {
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

  return mapped
    .sort(
      (a, b) =>
        b.weightBps - a.weightBps || a.name.localeCompare(b.name, "es-ES"),
    )
    .slice(0, MAX_TOP_HOLDINGS);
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

function resolveProfileIdentity(
  raw: YahooQuoteSummaryResponse,
): Pick<
  MarketInstrumentProfileData,
  "shortName" | "currency" | "assetManager" | "category"
> {
  const price = raw.price ?? undefined;
  const fundProfile = raw.fundProfile ?? undefined;
  const summaryDetail = raw.summaryDetail ?? undefined;
  const assetProfile = raw.assetProfile ?? undefined;
  const summaryProfile = raw.summaryProfile ?? undefined;
  const fundPerformance = raw.fundPerformance ?? undefined;

  const currency =
    firstNormalizedText(
      [summaryDetail?.currency, price?.currency],
      MAX_CURRENCY_LENGTH,
    )?.toUpperCase() ?? null;

  return {
    shortName: firstNormalizedText(
      [
        price?.shortName,
        price?.longName,
        summaryProfile?.name,
        assetProfile?.name,
      ],
      MAX_SHORT_NAME_LENGTH,
    ),
    currency,
    assetManager: normalizeOptionalString(
      fundProfile?.family,
      MAX_ASSET_MANAGER_LENGTH,
    ),
    category: firstNormalizedText(
      [
        fundProfile?.categoryName,
        fundPerformance?.fundCategoryName,
        assetProfile?.sectorDisp,
        assetProfile?.sector,
      ],
      MAX_CATEGORY_LENGTH,
    ),
  };
}

function resolveProfileFinancials(
  raw: YahooQuoteSummaryResponse,
  currency: string | null,
): Pick<
  MarketInstrumentProfileData,
  "terBps" | "aumMillions" | "aumCurrency" | "dividendYieldBps"
> {
  const fees = raw.fundProfile?.feesExpensesInvestment ?? undefined;
  const summaryDetail = raw.summaryDetail ?? undefined;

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
  const summaryProfile = raw.summaryProfile ?? undefined;
  const assetProfile = raw.assetProfile ?? undefined;
  return firstSanitizedDescription([
    summaryProfile?.longBusinessSummary,
    assetProfile?.longBusinessSummary,
    summaryProfile?.description,
    assetProfile?.description,
  ]);
}

export function mapQuoteSummaryToProfile(
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketInstrumentProfileData {
  const safeRaw: YahooQuoteSummaryResponse = raw ?? {};
  const identity = resolveProfileIdentity(safeRaw);
  const financials = resolveProfileFinancials(safeRaw, identity.currency);

  return {
    ...identity,
    ...financials,
    description: resolveProfileDescription(safeRaw),
  };
}

export function mapQuoteSummaryToXRay(
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketInstrumentXRayData {
  const th = raw?.topHoldings;
  const eq = th?.equityHoldings;

  return {
    stockBps: th ? ratioToBoundedBps(th.stockPosition, 10_000) : null,
    bondBps: th ? ratioToBoundedBps(th.bondPosition, 10_000) : null,
    cashBps: th ? ratioToBoundedBps(th.cashPosition, 10_000) : null,
    otherBps: th ? mapOtherAssetBps(th) : null,
    peHundredths: positiveRatioToHundredths(
      eq?.priceToEarnings ?? raw?.summaryDetail?.trailingPE,
    ),
    pbHundredths: positiveRatioToHundredths(
      eq?.priceToBook ?? raw?.defaultKeyStatistics?.priceToBook,
    ),
    peCategoryHundredths: positiveRatioToHundredths(eq?.priceToEarningsCat),
    pbCategoryHundredths: positiveRatioToHundredths(eq?.priceToBookCat),
    topHoldings: mapTopHoldings(th?.holdings),
    sectorWeights: mapSectorWeights(th?.sectorWeightings),
  };
}

export function mapQuoteSummaryResponse(
  symbol: string,
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketInstrumentSummary {
  return {
    symbol,
    profile: mapQuoteSummaryToProfile(raw),
    xray: mapQuoteSummaryToXRay(raw),
  };
}
