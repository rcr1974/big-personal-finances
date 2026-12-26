import type { Context } from "hono";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  QuantitativeAnalyticsQuerySchema,
  WatchlistQuantitativeAnalyticsQuerySchema,
  type QuantitativeAnalyticsQuery,
  type WatchlistQuantitativeAnalyticsQuery,
} from "@/shared/contracts/quantitative-analytics.contract";

export function nonEmptyQueryParam(
  value: string | undefined,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseQuantitativeAnalyticsQuery(
  c: Context<AppEnv>,
): QuantitativeAnalyticsQuery {
  return QuantitativeAnalyticsQuerySchema.parse({
    fromYear: nonEmptyQueryParam(c.req.query("fromYear")),
    toYear: nonEmptyQueryParam(c.req.query("toYear")),
    benchmarkId: nonEmptyQueryParam(c.req.query("benchmarkId")),
    riskFreeRateBps: nonEmptyQueryParam(c.req.query("riskFreeRateBps")),
  });
}

export function parseWatchlistQuantitativeAnalyticsQuery(
  c: Context<AppEnv>,
): WatchlistQuantitativeAnalyticsQuery {
  return WatchlistQuantitativeAnalyticsQuerySchema.parse({
    fromYear: nonEmptyQueryParam(c.req.query("fromYear")),
    toYear: nonEmptyQueryParam(c.req.query("toYear")),
    benchmarkId: nonEmptyQueryParam(c.req.query("benchmarkId")),
    riskFreeRateBps: nonEmptyQueryParam(c.req.query("riskFreeRateBps")),
    type: nonEmptyQueryParam(c.req.query("type")),
    tag: nonEmptyQueryParam(c.req.query("tag")),
    portfolioFilter: nonEmptyQueryParam(c.req.query("portfolioFilter")),
  });
}
