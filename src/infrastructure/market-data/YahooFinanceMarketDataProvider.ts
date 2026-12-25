import YahooFinance from "yahoo-finance2";
import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type {
  MarketDailyQuote,
  MarketDailySeries,
  MarketDailySeriesQuery,
  MarketDataProvider,
} from "@/domain/ports/MarketDataProvider";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_META_SYMBOL_LENGTH = 32;
const MAX_META_SHORT_NAME_LENGTH = 120;
const MAX_META_EXCHANGE_NAME_LENGTH = 40;
const MAX_META_CURRENCY_LENGTH = 12;

export interface YahooChartQuoteLike {
  readonly date: Date;
  readonly close?: number | null | undefined;
  readonly adjclose?: number | null | undefined;
}

export interface YahooChartMetaLike {
  readonly symbol?: string | null | undefined;
  readonly shortName?: string | null | undefined;
  readonly longName?: string | null | undefined;
  readonly exchangeName?: string | null | undefined;
  readonly fullExchangeName?: string | null | undefined;
  readonly currency?: string | null | undefined;
}

export interface YahooChartResponse {
  readonly meta?: YahooChartMetaLike | null | undefined;
  readonly quotes?: readonly YahooChartQuoteLike[] | null | undefined;
}

export interface YahooChartCallOptions {
  readonly period1: Date;
  readonly period2: Date;
  readonly interval: "1d";
}

export interface YahooChartModuleOptions {
  readonly fetchOptions?: RequestInit;
}

export interface YahooChartClient {
  chart(
    symbol: string,
    queryOptions: YahooChartCallOptions,
    moduleOptions?: YahooChartModuleOptions,
  ): Promise<YahooChartResponse>;
}

export interface YahooFinanceMarketDataProviderOptions {
  readonly client?: YahooChartClient | undefined;
  readonly timeoutMs?: number | undefined;
}

class MarketDataTimeoutSentinel extends Error {
  constructor() {
    super("MARKET_DATA_TIMEOUT");
    this.name = "MarketDataTimeoutSentinel";
  }
}

function normalizePositivePriceToText(
  raw: number | null | undefined,
): string | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    return null;
  }

  const fixed = raw.toFixed(6);
  const trimmed = fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
  return ClosePriceTextSchema.safeParse(trimmed).success ? trimmed : null;
}

function formatUtcIsoDate(date: unknown): string | null {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return null;
  }
  const iso = date.toISOString().slice(0, 10);
  return IsoDateSchema.safeParse(iso).success ? iso : null;
}

function normalizeOptionalString(
  value: string | null | undefined,
  maxLength: number,
): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

function extractNumericStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null) {
    return null;
  }
  const record = error as Record<string, unknown>;
  for (const key of ["status", "statusCode", "code"]) {
    const value = record[key];
    if (typeof value === "number" && Number.isInteger(value)) {
      return value;
    }
  }
  const response = record["response"];
  if (typeof response === "object" && response !== null) {
    const status = (response as Record<string, unknown>)["status"];
    if (typeof status === "number" && Number.isInteger(status)) {
      return status;
    }
  }
  return null;
}

function mapProviderError(
  error: unknown,
  symbol: string,
): ExternalMarketDataError {
  if (error instanceof ExternalMarketDataError) {
    return error;
  }

  const errorName = error instanceof Error ? error.name : "";
  const rawMessage = error instanceof Error ? error.message.toLowerCase() : "";
  const status = extractNumericStatus(error);

  if (
    error instanceof MarketDataTimeoutSentinel ||
    errorName === "AbortError" ||
    errorName === "TimeoutError" ||
    rawMessage.includes("timed out") ||
    rawMessage.includes("timeout")
  ) {
    return new ExternalMarketDataError(
      "MARKET_DATA_TIMEOUT",
      "Yahoo Finance no respondió a tiempo. Inténtalo de nuevo en unos segundos.",
      504,
      { symbol },
    );
  }

  if (
    status === 429 ||
    rawMessage.includes("429") ||
    rawMessage.includes("too many requests") ||
    rawMessage.includes("rate limit")
  ) {
    return new ExternalMarketDataError(
      "MARKET_DATA_RATE_LIMITED",
      "Yahoo Finance ha limitado temporalmente las consultas. Espera unos minutos antes de reintentar.",
      429,
      { symbol },
    );
  }

  if (
    status === 404 ||
    rawMessage.includes("404") ||
    rawMessage.includes("not found") ||
    rawMessage.includes("no data found") ||
    rawMessage.includes("delisted") ||
    rawMessage.includes("unknown symbol")
  ) {
    return new ExternalMarketDataError(
      "MARKET_DATA_NOT_FOUND",
      "No se ha encontrado el ticker indicado en Yahoo Finance.",
      404,
      { symbol },
    );
  }

  return new ExternalMarketDataError(
    "MARKET_DATA_UNAVAILABLE",
    "No se ha podido obtener la serie histórica desde Yahoo Finance en este momento.",
    502,
    { symbol },
  );
}

function createDefaultYahooChartClient(): YahooChartClient {
  const client = new YahooFinance();
  return {
    chart: (symbol, queryOptions, moduleOptions) =>
      moduleOptions?.fetchOptions !== undefined
        ? client.chart(symbol, queryOptions, {
            fetchOptions: moduleOptions.fetchOptions,
          })
        : client.chart(symbol, queryOptions),
  };
}

function validateDailySeriesQuery(query: MarketDailySeriesQuery): {
  readonly symbol: string;
  readonly period1: Date;
  readonly period2: Date;
} {
  const parsedSymbol = YahooTickerSchema.safeParse(query.symbol);
  if (!parsedSymbol.success) {
    throw new ValidationError(
      parsedSymbol.error.issues[0]?.message ??
        "Formato de ticker Yahoo no válido.",
      { field: "symbol" },
    );
  }

  if (
    !IsoDateSchema.safeParse(query.fromDate).success ||
    !IsoDateSchema.safeParse(query.toDate).success ||
    query.fromDate > query.toDate
  ) {
    throw new ValidationError(
      "El rango de fechas solicitado para Yahoo Finance no es válido.",
      { fromDate: query.fromDate, toDate: query.toDate },
    );
  }

  const period1 = new Date(`${query.fromDate}T00:00:00.000Z`);
  const period2 = new Date(`${query.toDate}T00:00:00.000Z`);
  // period2 inclusivo: avanzamos 1 día natural UTC para incluir las cotizaciones de toDate
  period2.setUTCDate(period2.getUTCDate() + 1);

  return { symbol: parsedSymbol.data, period1, period2 };
}

function mapChartMeta(
  rawMeta: YahooChartMetaLike | null | undefined,
  fallbackSymbol: string,
): MarketDailySeries["meta"] {
  const resolvedSymbol =
    normalizeOptionalString(
      rawMeta?.symbol,
      MAX_META_SYMBOL_LENGTH,
    )?.toUpperCase() ?? fallbackSymbol;
  const shortName =
    normalizeOptionalString(rawMeta?.shortName, MAX_META_SHORT_NAME_LENGTH) ??
    normalizeOptionalString(rawMeta?.longName, MAX_META_SHORT_NAME_LENGTH);
  const exchangeName =
    normalizeOptionalString(
      rawMeta?.exchangeName,
      MAX_META_EXCHANGE_NAME_LENGTH,
    ) ??
    normalizeOptionalString(
      rawMeta?.fullExchangeName,
      MAX_META_EXCHANGE_NAME_LENGTH,
    );
  const currency =
    normalizeOptionalString(
      rawMeta?.currency,
      MAX_META_CURRENCY_LENGTH,
    )?.toUpperCase() ?? null;

  return {
    symbol: resolvedSymbol,
    shortName,
    exchangeName,
    currency,
  };
}

function mapChartQuotes(
  rawQuotes: readonly YahooChartQuoteLike[] | null | undefined,
): MarketDailyQuote[] {
  const quotes: MarketDailyQuote[] = [];
  for (const rawQuote of rawQuotes ?? []) {
    const date = formatUtcIsoDate(rawQuote.date);
    if (date === null) {
      continue;
    }
    const closePrice =
      normalizePositivePriceToText(rawQuote.adjclose) ??
      normalizePositivePriceToText(rawQuote.close);
    if (closePrice === null) {
      continue;
    }
    quotes.push({ date, closePrice });
  }
  return quotes;
}

export class YahooFinanceMarketDataProvider implements MarketDataProvider {
  private readonly client: YahooChartClient;
  private readonly timeoutMs: number;

  constructor(options: YahooFinanceMarketDataProviderOptions = {}) {
    this.client = options.client ?? createDefaultYahooChartClient();
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async fetchDailySeries(
    query: MarketDailySeriesQuery,
  ): Promise<MarketDailySeries> {
    const { symbol, period1, period2 } = validateDailySeriesQuery(query);
    const abortController = new AbortController();
    let timerId: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timerId = setTimeout(() => {
        abortController.abort();
        reject(new MarketDataTimeoutSentinel());
      }, this.timeoutMs);
    });

    try {
      const requestPromise = this.client.chart(
        symbol,
        { period1, period2, interval: "1d" },
        { fetchOptions: { signal: abortController.signal } },
      );

      // Evita UnhandledPromiseRejection si gana el timeout y el fetch abortado rechaza después
      requestPromise.catch(() => undefined);

      const response = await Promise.race([requestPromise, timeoutPromise]);

      return {
        meta: mapChartMeta(response?.meta, symbol),
        quotes: mapChartQuotes(response?.quotes),
      };
    } catch (error) {
      throw mapProviderError(error, symbol);
    } finally {
      if (timerId !== undefined) {
        clearTimeout(timerId);
      }
    }
  }
}
