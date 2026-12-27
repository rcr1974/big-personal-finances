import { ValidationError } from "@/domain/errors/DomainError";
import type { MarketDividendAndSplitQuery } from "@/domain/ports/MarketDataProvider";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";
import type {
  DividendEvent,
  SplitEvent,
} from "@/shared/contracts/dividends.contract";
import {
  formatUtcIsoDate,
  normalizeOptionalString,
  normalizePositivePriceToText,
} from "./yahoo-chart.helpers";

const MAX_EVENTS_SPAN_YEARS = 30;
const MAX_SPLIT_RATIO_LENGTH = 32;
export const MAX_DIVIDEND_EVENTS = 2_000;
export const MAX_SPLIT_EVENTS = 200;

export interface YahooChartDividendLike {
  readonly date: Date;
  readonly amount?: number | null | undefined;
}

export interface YahooChartSplitLike {
  readonly date: Date;
  readonly numerator?: number | null | undefined;
  readonly denominator?: number | null | undefined;
  readonly splitRatio?: string | null | undefined;
}

export interface YahooChartEventsLike {
  readonly dividends?: readonly YahooChartDividendLike[] | null | undefined;
  readonly splits?: readonly YahooChartSplitLike[] | null | undefined;
}

export function validateDividendEventsQuery(
  query: MarketDividendAndSplitQuery,
): {
  readonly symbol: string;
  readonly fromDate: string;
  readonly toDate: string;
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
      "El rango de fechas solicitado para dividendos/splits no es válido.",
      { fromDate: query.fromDate, toDate: query.toDate },
    );
  }

  const fromYear = Number.parseInt(query.fromDate.slice(0, 4), 10);
  const toYear = Number.parseInt(query.toDate.slice(0, 4), 10);
  if (toYear - fromYear > MAX_EVENTS_SPAN_YEARS) {
    throw new ValidationError(
      `El rango máximo permitido para dividendos y splits es de ${MAX_EVENTS_SPAN_YEARS} años.`,
      { fromDate: query.fromDate, toDate: query.toDate },
    );
  }

  const period1 = new Date(`${query.fromDate}T00:00:00.000Z`);
  const period2 = new Date(`${query.toDate}T00:00:00.000Z`);
  period2.setUTCDate(period2.getUTCDate() + 1);

  return {
    symbol: parsedSymbol.data,
    fromDate: query.fromDate,
    toDate: query.toDate,
    period1,
    period2,
  };
}

export function mapChartDividends(
  rawDividends: readonly YahooChartDividendLike[] | null | undefined,
  fromDate: string,
  toDate: string,
): DividendEvent[] {
  const mapped: DividendEvent[] = [];

  for (const item of (rawDividends ?? []).slice(0, MAX_DIVIDEND_EVENTS)) {
    const date = formatUtcIsoDate(item.date);
    if (date === null || date < fromDate || date > toDate) {
      continue;
    }
    const amount = normalizePositivePriceToText(item.amount);
    if (amount === null) {
      continue;
    }
    mapped.push({ date, amount });
  }

  return mapped.sort((a, b) => a.date.localeCompare(b.date));
}

export function mapChartSplits(
  rawSplits: readonly YahooChartSplitLike[] | null | undefined,
  fromDate: string,
  toDate: string,
): SplitEvent[] {
  const mapped: SplitEvent[] = [];

  for (const item of (rawSplits ?? []).slice(0, MAX_SPLIT_EVENTS)) {
    const date = formatUtcIsoDate(item.date);
    if (date === null || date < fromDate || date > toDate) {
      continue;
    }
    if (
      typeof item.numerator !== "number" ||
      !Number.isFinite(item.numerator) ||
      item.numerator <= 0 ||
      typeof item.denominator !== "number" ||
      !Number.isFinite(item.denominator) ||
      item.denominator <= 0
    ) {
      continue;
    }
    const splitRatio =
      normalizeOptionalString(item.splitRatio, MAX_SPLIT_RATIO_LENGTH) ??
      `${item.numerator}:${item.denominator}`;
    mapped.push({
      date,
      numerator: item.numerator,
      denominator: item.denominator,
      splitRatio,
    });
  }

  return mapped.sort((a, b) => a.date.localeCompare(b.date));
}
