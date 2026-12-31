import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type {
  MarketDailyQuote,
  MarketDailySeries,
  MarketDailySeriesQuery,
  MarketPriceMode,
} from "@/domain/ports/MarketDataProvider";
import type { YahooChartEventsLike } from "./yahoo-events.helpers";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";
import { trimTrailingDecimalZeros } from "@/shared/formatters";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";

import {
  normalizeOptionalString,
  stripUnsafeControlAndBidiChars,
} from "./yahoo-text.helpers";

export { normalizeOptionalString, stripUnsafeControlAndBidiChars };

export const MAX_DAILY_SERIES_SPAN_YEARS = 50;
export const MAX_QUOTES = 20_000;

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
  readonly events?: YahooChartEventsLike | null | undefined;
}

export interface YahooChartCallOptions {
  readonly period1: Date;
  readonly period2: Date;
  readonly interval: "1d";
  readonly events?: string | undefined;
}

export interface YahooModuleOptions {
  readonly fetchOptions?: RequestInit;
}

export type YahooChartModuleOptions = YahooModuleOptions;

export class MarketDataTimeoutSentinel extends Error {
  constructor() {
    super("MARKET_DATA_TIMEOUT");
    this.name = "MarketDataTimeoutSentinel";
  }
}

export async function runWithTimeout<T>(
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const abortController = new AbortController();
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      abortController.abort();
      reject(new MarketDataTimeoutSentinel());
    }, timeoutMs);
  });

  try {
    const requestPromise = run(abortController.signal);
    // Evita UnhandledPromiseRejection si gana el timeout y el fetch abortado rechaza después
    requestPromise.catch(() => undefined);
    return await Promise.race([requestPromise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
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

function isTimeoutError(
  error: unknown,
  errorName: string,
  rawMessage: string,
): boolean {
  return (
    error instanceof MarketDataTimeoutSentinel ||
    errorName === "AbortError" ||
    errorName === "TimeoutError" ||
    rawMessage.includes("timed out") ||
    rawMessage.includes("timeout")
  );
}

function isRateLimitError(status: number | null, rawMessage: string): boolean {
  return (
    status === 429 ||
    rawMessage.includes("429") ||
    rawMessage.includes("too many requests") ||
    rawMessage.includes("rate limit")
  );
}

function isNotFoundError(status: number | null, rawMessage: string): boolean {
  return (
    status === 404 ||
    rawMessage.includes("404") ||
    rawMessage.includes("not found") ||
    rawMessage.includes("no data found") ||
    rawMessage.includes("delisted") ||
    rawMessage.includes("unknown symbol")
  );
}

export type YahooProviderErrorMode = "chart" | "search" | "summary" | "events";

export function mapProviderError(params: {
  readonly error: unknown;
  readonly mode: YahooProviderErrorMode;
  readonly details: Readonly<Record<string, string>>;
}): ExternalMarketDataError {
  if (params.error instanceof ExternalMarketDataError) {
    return params.error;
  }

  const errorName = params.error instanceof Error ? params.error.name : "";
  const rawMessage =
    params.error instanceof Error ? params.error.message.toLowerCase() : "";
  const status = extractNumericStatus(params.error);

  if (isTimeoutError(params.error, errorName, rawMessage)) {
    return new ExternalMarketDataError(
      "MARKET_DATA_TIMEOUT",
      "Yahoo Finance no respondió a tiempo. Inténtalo de nuevo en unos segundos.",
      504,
      params.details,
    );
  }

  if (isRateLimitError(status, rawMessage)) {
    return new ExternalMarketDataError(
      "MARKET_DATA_RATE_LIMITED",
      "Yahoo Finance ha limitado temporalmente las consultas. Espera unos minutos antes de reintentar.",
      429,
      params.details,
    );
  }

  if (params.mode !== "search" && isNotFoundError(status, rawMessage)) {
    return new ExternalMarketDataError(
      "MARKET_DATA_NOT_FOUND",
      "No se ha encontrado el ticker indicado en Yahoo Finance.",
      404,
      params.details,
    );
  }

  const unavailableByMode: Record<YahooProviderErrorMode, string> = {
    search:
      "No se ha podido realizar la búsqueda en Yahoo Finance en este momento.",
    chart:
      "No se ha podido obtener la serie histórica desde Yahoo Finance en este momento.",
    summary:
      "No se ha podido obtener la ficha enriquecida desde Yahoo Finance en este momento.",
    events:
      "No se ha podido obtener el historial de dividendos y splits desde Yahoo Finance en este momento.",
  };

  return new ExternalMarketDataError(
    "MARKET_DATA_UNAVAILABLE",
    unavailableByMode[params.mode],
    502,
    params.details,
  );
}

export function validateDailySeriesQuery(query: MarketDailySeriesQuery): {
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

  const fromYear = Number.parseInt(query.fromDate.slice(0, 4), 10);
  const toYear = Number.parseInt(query.toDate.slice(0, 4), 10);
  if (toYear - fromYear > MAX_DAILY_SERIES_SPAN_YEARS) {
    throw new ValidationError(
      `El rango máximo permitido para series diarias de Yahoo Finance es de ${MAX_DAILY_SERIES_SPAN_YEARS} años.`,
      { fromDate: query.fromDate, toDate: query.toDate },
    );
  }

  const period1 = new Date(`${query.fromDate}T00:00:00.000Z`);
  const period2 = new Date(`${query.toDate}T00:00:00.000Z`);
  // period2 inclusivo: avanzamos 1 día natural UTC para incluir las cotizaciones de toDate
  period2.setUTCDate(period2.getUTCDate() + 1);

  return { symbol: parsedSymbol.data, period1, period2 };
}

export function normalizePositivePriceToText(
  raw: number | null | undefined,
): string | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    return null;
  }

  const fixed = raw.toFixed(6);
  const trimmed = trimTrailingDecimalZeros(fixed);
  return ClosePriceTextSchema.safeParse(trimmed).success ? trimmed : null;
}

export function formatUtcIsoDate(date: unknown): string | null {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return null;
  }
  const iso = date.toISOString().slice(0, 10);
  return IsoDateSchema.safeParse(iso).success ? iso : null;
}

export function mapChartMeta(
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

export function mapChartQuotes(
  rawQuotes: readonly YahooChartQuoteLike[] | null | undefined,
  priceMode: MarketPriceMode = "adjusted",
): MarketDailyQuote[] {
  const quotes: MarketDailyQuote[] = [];
  const cappedQuotes = (rawQuotes ?? []).slice(0, MAX_QUOTES);
  for (const rawQuote of cappedQuotes) {
    const date = formatUtcIsoDate(rawQuote.date);
    if (date === null) {
      continue;
    }
    const closePrice =
      priceMode === "raw"
        ? (normalizePositivePriceToText(rawQuote.close) ??
          normalizePositivePriceToText(rawQuote.adjclose))
        : (normalizePositivePriceToText(rawQuote.adjclose) ??
          normalizePositivePriceToText(rawQuote.close));
    if (closePrice === null) {
      continue;
    }
    quotes.push({ date, closePrice });
  }
  return quotes;
}
