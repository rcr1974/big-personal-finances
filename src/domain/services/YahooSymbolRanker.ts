import type { RawMarketSymbolCandidate } from "@/domain/ports/MarketDataProvider";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import {
  YahooSearchQuoteTypeSchema,
  type YahooSearchQuoteType,
} from "@/shared/contracts/enums.contract";
import type { YahooSymbolCandidateDto } from "@/shared/contracts/market-data-search.contract";

const PRIORITY_EUROPEAN_SUFFIXES = new Set([
  ".DE",
  ".AS",
  ".MC",
  ".PA",
  ".MI",
  ".F",
]);

const SECONDARY_EUROPEAN_SUFFIXES = new Set([
  ".BR",
  ".VI",
  ".IR",
  ".SW",
  ".L",
  ".LS",
]);

const PRIORITY_EUROPEAN_BONUS = 40;
const SECONDARY_EUROPEAN_BONUS = 15;
const EUR_CURRENCY_BONUS = 100;
const DEFAULT_MAX_RANKED_CANDIDATES = 10;

const QUOTE_TYPE_BONUS: Readonly<Record<YahooSearchQuoteType, number>> = {
  ETF: 12,
  MUTUALFUND: 12,
  EQUITY: 8,
  INDEX: 8,
};

interface RankedCandidateEntry {
  readonly dto: YahooSymbolCandidateDto;
  readonly rankingScore: number;
  readonly yahooScore: number;
}

export function extractExchangeSuffix(symbol: string): string | null {
  const dotIndex = symbol.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === symbol.length - 1) {
    return null;
  }
  return symbol.slice(dotIndex).toUpperCase();
}

export function isEuropeanExchangeSymbol(symbol: string): boolean {
  const suffix = extractExchangeSuffix(symbol);
  if (suffix === null) {
    return false;
  }
  return (
    PRIORITY_EUROPEAN_SUFFIXES.has(suffix) ||
    SECONDARY_EUROPEAN_SUFFIXES.has(suffix)
  );
}

function computeExchangeBonus(symbol: string): number {
  const suffix = extractExchangeSuffix(symbol);
  if (suffix === null) {
    return 0;
  }
  if (PRIORITY_EUROPEAN_SUFFIXES.has(suffix)) {
    return PRIORITY_EUROPEAN_BONUS;
  }
  if (SECONDARY_EUROPEAN_SUFFIXES.has(suffix)) {
    return SECONDARY_EUROPEAN_BONUS;
  }
  return 0;
}

function computeRankingScore(params: {
  readonly symbol: string;
  readonly quoteType: YahooSearchQuoteType;
  readonly currency: string | null;
}): number {
  const currencyBonus = params.currency === "EUR" ? EUR_CURRENCY_BONUS : 0;
  const exchangeBonus = computeExchangeBonus(params.symbol);
  const quoteTypeBonus = QUOTE_TYPE_BONUS[params.quoteType];
  return currencyBonus + exchangeBonus + quoteTypeBonus;
}

function normalizeNullableField(
  value: string | null,
  maxLength: number,
): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

function normalizeCandidate(
  raw: RawMarketSymbolCandidate,
): RankedCandidateEntry | null {
  const parsedSymbol = YahooTickerSchema.safeParse(raw.symbol);
  if (!parsedSymbol.success) {
    return null;
  }
  const parsedQuoteType = YahooSearchQuoteTypeSchema.safeParse(raw.quoteType);
  if (!parsedQuoteType.success) {
    return null;
  }
  const name = normalizeNullableField(raw.name, 160);
  if (name === null) {
    return null;
  }

  const symbol = parsedSymbol.data;
  const currency =
    normalizeNullableField(raw.currency, 12)?.toUpperCase() ?? null;
  const quoteType = parsedQuoteType.data;

  const dto: YahooSymbolCandidateDto = {
    symbol,
    name,
    exchange: normalizeNullableField(raw.exchange, 40),
    exchangeDisplay: normalizeNullableField(raw.exchangeDisplay, 80),
    quoteType,
    currency,
    isEur: currency === "EUR",
    isEuropeanExchange: isEuropeanExchangeSymbol(symbol),
  };

  return {
    dto,
    rankingScore: computeRankingScore({ symbol, quoteType, currency }),
    yahooScore: Number.isFinite(raw.score) ? raw.score : 0,
  };
}

function compareRankedEntries(
  left: RankedCandidateEntry,
  right: RankedCandidateEntry,
): number {
  if (left.rankingScore !== right.rankingScore) {
    return right.rankingScore - left.rankingScore;
  }
  if (left.yahooScore !== right.yahooScore) {
    return right.yahooScore - left.yahooScore;
  }
  return left.dto.symbol.localeCompare(right.dto.symbol, "en");
}

export const YahooSymbolRanker = {
  rankCandidates(
    candidates: readonly RawMarketSymbolCandidate[],
    maxResults = DEFAULT_MAX_RANKED_CANDIDATES,
  ): YahooSymbolCandidateDto[] {
    if (maxResults <= 0 || candidates.length === 0) {
      return [];
    }

    const bestBySymbol = new Map<string, RankedCandidateEntry>();

    for (const raw of candidates) {
      const normalized = normalizeCandidate(raw);
      if (normalized === null) {
        continue;
      }

      const existing = bestBySymbol.get(normalized.dto.symbol);
      if (
        existing === undefined ||
        compareRankedEntries(normalized, existing) < 0
      ) {
        bestBySymbol.set(normalized.dto.symbol, normalized);
      }
    }

    return Array.from(bestBySymbol.values())
      .sort(compareRankedEntries)
      .slice(0, maxResults)
      .map((entry) => entry.dto);
  },
} as const;
