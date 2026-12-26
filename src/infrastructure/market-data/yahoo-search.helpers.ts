import { ValidationError } from "@/domain/errors/DomainError";
import type {
  MarketSymbolSearchQuery,
  RawMarketSymbolCandidate,
} from "@/domain/ports/MarketDataProvider";
import { YahooSymbolRanker } from "@/domain/services/YahooSymbolRanker";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import { YahooSearchQuoteTypeSchema } from "@/shared/contracts/enums.contract";
import { YahooSearchQuerySchema } from "@/shared/contracts/market-data-search.contract";
import {
  normalizeOptionalString,
  runWithTimeout,
  type YahooModuleOptions,
} from "./yahoo-chart.helpers";

export const DEFAULT_SEARCH_TIMEOUT_MS = 10_000;
export const MAX_QUOTE_ENRICH_TIMEOUT_MS = 4_000;
export const SEARCH_QUOTES_COUNT = 15;
export const MAX_QUOTE_ENRICH_CANDIDATES = 8;

const MAX_CANDIDATE_NAME_LENGTH = 160;
const MAX_CANDIDATE_EXCHANGE_LENGTH = 40;
const MAX_CANDIDATE_EXCHANGE_DISPLAY_LENGTH = 80;
const MAX_CANDIDATE_CURRENCY_LENGTH = 12;

export interface YahooSearchCallOptions {
  readonly quotesCount: number;
  readonly newsCount: number;
}

export interface YahooSearchQuoteLike {
  readonly symbol?: unknown;
  readonly isYahooFinance?: unknown;
  readonly quoteType?: unknown;
  readonly shortname?: unknown;
  readonly longname?: unknown;
  readonly exchange?: unknown;
  readonly exchDisp?: unknown;
  readonly score?: unknown;
}

export interface YahooSearchResponse {
  readonly quotes?: readonly YahooSearchQuoteLike[] | null | undefined;
}

export interface YahooQuoteItemLike {
  readonly symbol?: string | null | undefined;
  readonly currency?: string | null | undefined;
}

export type YahooQuoteBatchFn = (
  symbols: string[],
  moduleOptions?: YahooModuleOptions,
) => Promise<readonly YahooQuoteItemLike[]>;

export function validateSearchQuery(query: MarketSymbolSearchQuery): string {
  const parsed = YahooSearchQuerySchema.safeParse({ q: query.query });
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ??
        "Consulta de búsqueda no válida para Yahoo Finance.",
      { field: "q" },
    );
  }
  return parsed.data.q;
}

function toRawCandidate(
  raw: YahooSearchQuoteLike,
): RawMarketSymbolCandidate | null {
  if (raw.isYahooFinance !== true) {
    return null;
  }
  const parsedSymbol = YahooTickerSchema.safeParse(raw.symbol);
  if (!parsedSymbol.success) {
    return null;
  }
  const parsedQuoteType = YahooSearchQuoteTypeSchema.safeParse(raw.quoteType);
  if (!parsedQuoteType.success) {
    return null;
  }

  const symbol = parsedSymbol.data;
  const name =
    normalizeOptionalString(raw.longname, MAX_CANDIDATE_NAME_LENGTH) ??
    normalizeOptionalString(raw.shortname, MAX_CANDIDATE_NAME_LENGTH) ??
    symbol;

  return {
    symbol,
    name,
    exchange: normalizeOptionalString(
      raw.exchange,
      MAX_CANDIDATE_EXCHANGE_LENGTH,
    ),
    exchangeDisplay: normalizeOptionalString(
      raw.exchDisp,
      MAX_CANDIDATE_EXCHANGE_DISPLAY_LENGTH,
    ),
    quoteType: parsedQuoteType.data,
    currency: null,
    score:
      typeof raw.score === "number" && Number.isFinite(raw.score)
        ? raw.score
        : 0,
  };
}

export function filterAndNormalizeSearchQuotes(
  rawQuotes: readonly YahooSearchQuoteLike[] | null | undefined,
): RawMarketSymbolCandidate[] {
  const bySymbol = new Map<string, RawMarketSymbolCandidate>();

  for (const raw of rawQuotes ?? []) {
    const candidate = toRawCandidate(raw);
    if (candidate === null) {
      continue;
    }
    const existing = bySymbol.get(candidate.symbol);
    if (existing === undefined || candidate.score > existing.score) {
      bySymbol.set(candidate.symbol, candidate);
    }
  }

  return Array.from(bySymbol.values());
}

export async function enrichCandidatesWithQuoteCurrencies(params: {
  readonly quoteFn: YahooQuoteBatchFn | undefined;
  readonly candidates: readonly RawMarketSymbolCandidate[];
  readonly remainingTimeoutMs: number;
}): Promise<{
  readonly candidates: readonly RawMarketSymbolCandidate[];
  readonly currencyEnriched: boolean;
}> {
  if (params.candidates.length === 0) {
    return { candidates: [], currencyEnriched: true };
  }

  if (params.quoteFn === undefined || params.remainingTimeoutMs <= 0) {
    return { candidates: params.candidates, currencyEnriched: false };
  }

  const topSymbols = YahooSymbolRanker.rankCandidates(
    params.candidates,
    MAX_QUOTE_ENRICH_CANDIDATES,
  ).map((candidate) => candidate.symbol);

  const quoteTimeoutMs = Math.min(
    MAX_QUOTE_ENRICH_TIMEOUT_MS,
    params.remainingTimeoutMs,
  );

  try {
    const quoteFn = params.quoteFn;
    const quoteItems = await runWithTimeout(quoteTimeoutMs, (signal) =>
      quoteFn(topSymbols, { fetchOptions: { signal } }),
    );

    const currencyBySymbol = new Map<string, string>();
    for (const item of quoteItems ?? []) {
      const symbol = normalizeOptionalString(item.symbol, 32)?.toUpperCase();
      const currency = normalizeOptionalString(
        item.currency,
        MAX_CANDIDATE_CURRENCY_LENGTH,
      )?.toUpperCase();
      if (symbol !== undefined && symbol !== null && currency !== null && currency !== undefined) {
        currencyBySymbol.set(symbol, currency);
      }
    }

    const enriched = params.candidates.map((candidate) => ({
      ...candidate,
      currency: currencyBySymbol.get(candidate.symbol) ?? candidate.currency,
    }));

    return { candidates: enriched, currencyEnriched: true };
  } catch {
    // Degradación explícita de Spec 18 §2.2: fallo/timeout/429 en quote() no aborta la búsqueda
    return { candidates: params.candidates, currencyEnriched: false };
  }
}
