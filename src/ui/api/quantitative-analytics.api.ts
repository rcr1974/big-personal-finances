import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  InstrumentType,
  WatchlistPortfolioFilter,
} from "@/shared/contracts/enums.contract";
import {
  type QuantitativeComparisonAnalyticsResponseDto,
  QuantitativeComparisonAnalyticsResponseSchema,
  type QuantitativeDetailAnalyticsResponseDto,
  QuantitativeDetailAnalyticsResponseSchema,
} from "@/shared/contracts/quantitative-analytics.contract";
import { apiFetch } from "@/ui/api/http-client";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

export interface QuantitativeAnalyticsQueryParams {
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly benchmarkId?: string | undefined;
  readonly riskFreeRateBps?: number | undefined;
}

export interface WatchlistQuantitativeAnalyticsQueryParams
  extends QuantitativeAnalyticsQueryParams {
  readonly type?: InstrumentType | undefined;
  readonly tag?: string | undefined;
  readonly portfolioFilter?: WatchlistPortfolioFilter | undefined;
}

export interface UseQuantitativeAnalyticsOptions {
  readonly enabled?: boolean;
  readonly keepPrevious?: boolean;
}

export const quantitativeAnalyticsKeys = {
  analysisComparison: (query: QuantitativeAnalyticsQueryParams) =>
    [...instrumentsKeys.all, "analytics", "comparison", query] as const,
  analysisDetail: (id: string, query: QuantitativeAnalyticsQueryParams) =>
    [...instrumentsKeys.all, "analytics", "detail", id, query] as const,
  watchlistComparison: (query: WatchlistQuantitativeAnalyticsQueryParams) =>
    [...watchlistKeys.all, "analytics", "comparison", query] as const,
  watchlistDetail: (id: string, query: QuantitativeAnalyticsQueryParams) =>
    [...watchlistKeys.all, "analytics", "detail", id, query] as const,
};

function appendBaseAnalyticsParams(
  params: URLSearchParams,
  query: QuantitativeAnalyticsQueryParams,
): void {
  if (query.fromYear !== undefined) {
    params.set("fromYear", String(query.fromYear));
  }
  if (query.toYear !== undefined) {
    params.set("toYear", String(query.toYear));
  }
  if (query.benchmarkId !== undefined && query.benchmarkId.trim().length > 0) {
    params.set("benchmarkId", query.benchmarkId.trim());
  }
  if (query.riskFreeRateBps !== undefined) {
    params.set("riskFreeRateBps", String(query.riskFreeRateBps));
  }
}

function buildAnalyticsUrl(
  basePath: string,
  query: QuantitativeAnalyticsQueryParams,
): string {
  const params = new URLSearchParams();
  appendBaseAnalyticsParams(params, query);
  const qs = params.toString();
  return qs.length > 0 ? `${basePath}?${qs}` : basePath;
}

function buildWatchlistAnalyticsUrl(
  query: WatchlistQuantitativeAnalyticsQueryParams,
): string {
  const params = new URLSearchParams();
  appendBaseAnalyticsParams(params, query);
  if (query.type !== undefined) {
    params.set("type", query.type);
  }
  if (query.tag !== undefined && query.tag.trim().length > 0) {
    params.set("tag", query.tag.trim());
  }
  if (query.portfolioFilter !== undefined) {
    params.set("portfolioFilter", query.portfolioFilter);
  }
  const qs = params.toString();
  return qs.length > 0
    ? `/api/watchlist/analytics?${qs}`
    : "/api/watchlist/analytics";
}

export function useInstrumentQuantitativeAnalytics(
  query: QuantitativeAnalyticsQueryParams,
  options?: UseQuantitativeAnalyticsOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  return useQuery<QuantitativeComparisonAnalyticsResponseDto>({
    queryKey: quantitativeAnalyticsKeys.analysisComparison(query),
    queryFn: () =>
      apiFetch(
        buildAnalyticsUrl("/api/instruments/analytics", query),
        QuantitativeComparisonAnalyticsResponseSchema,
      ),
    enabled: options?.enabled ?? true,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export function useInstrumentDetailAnalytics(
  id: string | undefined,
  query: QuantitativeAnalyticsQueryParams,
  options?: UseQuantitativeAnalyticsOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  const resolvedId = id ?? "";
  return useQuery<QuantitativeDetailAnalyticsResponseDto>({
    queryKey: quantitativeAnalyticsKeys.analysisDetail(resolvedId, query),
    queryFn: () =>
      apiFetch(
        buildAnalyticsUrl(
          `/api/instruments/${encodeURIComponent(resolvedId)}/analytics`,
          query,
        ),
        QuantitativeDetailAnalyticsResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && resolvedId.length > 0,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export function useWatchlistQuantitativeAnalytics(
  query: WatchlistQuantitativeAnalyticsQueryParams,
  options?: UseQuantitativeAnalyticsOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  return useQuery<QuantitativeComparisonAnalyticsResponseDto>({
    queryKey: quantitativeAnalyticsKeys.watchlistComparison(query),
    queryFn: () =>
      apiFetch(
        buildWatchlistAnalyticsUrl(query),
        QuantitativeComparisonAnalyticsResponseSchema,
      ),
    enabled: options?.enabled ?? true,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export function useWatchlistDetailAnalytics(
  id: string | undefined,
  query: QuantitativeAnalyticsQueryParams,
  options?: UseQuantitativeAnalyticsOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  const resolvedId = id ?? "";
  return useQuery<QuantitativeDetailAnalyticsResponseDto>({
    queryKey: quantitativeAnalyticsKeys.watchlistDetail(resolvedId, query),
    queryFn: () =>
      apiFetch(
        buildAnalyticsUrl(
          `/api/watchlist/${encodeURIComponent(resolvedId)}/analytics`,
          query,
        ),
        QuantitativeDetailAnalyticsResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && resolvedId.length > 0,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}
