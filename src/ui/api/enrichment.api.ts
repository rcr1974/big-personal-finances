import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type GetInstrumentDividendsResponseDto,
  GetInstrumentDividendsResponseSchema,
  type RefreshInstrumentDividendsInput,
} from "@/shared/contracts/dividends.contract";
import type {
  MarketDataScope,
  XRayOverlapMode,
} from "@/shared/contracts/enums.contract";
import {
  type GetInstrumentXRayResponseDto,
  GetInstrumentXRayResponseSchema,
  type RefreshInstrumentXRayBatchInput,
  type RefreshInstrumentXRayBatchResponseDto,
  RefreshInstrumentXRayBatchResponseSchema,
  type RefreshInstrumentXRayInput,
  type XRayOverlapResponseDto,
  XRayOverlapResponseSchema,
} from "@/shared/contracts/xray.contract";
import { apiFetch } from "@/ui/api/http-client";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

export interface UseEnrichmentQueryOptions {
  readonly enabled?: boolean;
}

export interface XRayOverlapQueryParams {
  readonly mode?: XRayOverlapMode | undefined;
  readonly instrumentIds?: readonly string[] | undefined;
}

function getScopeRootKey(scope: MarketDataScope) {
  return scope === "analysis" ? instrumentsKeys.all : watchlistKeys.all;
}

function getScopeBasePath(scope: MarketDataScope): string {
  return scope === "analysis" ? "/api/instruments" : "/api/watchlist";
}

function buildXRayOverlapQueryString(
  scope: MarketDataScope,
  params?: XRayOverlapQueryParams,
): string {
  const search = new URLSearchParams();
  const effectiveMode =
    scope === "watchlist" ? "equal" : (params?.mode ?? undefined);
  if (effectiveMode !== undefined) {
    search.set("mode", effectiveMode);
  }
  if (
    params?.instrumentIds !== undefined &&
    params.instrumentIds.length > 0
  ) {
    search.set("instrumentIds", params.instrumentIds.join(","));
  }
  const qs = search.toString();
  return qs.length > 0 ? `?${qs}` : "";
}

export const enrichmentKeys = {
  xray: (scope: MarketDataScope, id: string) =>
    [...getScopeRootKey(scope), "xray", id] as const,
  xrayOverlapPrefix: (scope: MarketDataScope) =>
    [...getScopeRootKey(scope), "xray-overlap"] as const,
  xrayOverlap: (
    scope: MarketDataScope,
    params: XRayOverlapQueryParams = {},
  ) => [...getScopeRootKey(scope), "xray-overlap", params] as const,
  dividends: (scope: MarketDataScope, id: string) =>
    [...getScopeRootKey(scope), "dividends", id] as const,
};

async function invalidateScopeMetadataIfTickerSaved(
  queryClient: QueryClient,
  scope: MarketDataScope,
  instrumentId: string,
  saveYahooTicker: boolean | undefined,
): Promise<void> {
  if (saveYahooTicker === false) {
    return;
  }

  if (scope === "analysis") {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: instrumentsKeys.list() }),
      queryClient.invalidateQueries({
        queryKey: ["instruments", "detail", instrumentId],
      }),
    ]);
    return;
  }

  await Promise.all([
    queryClient.invalidateQueries({ queryKey: watchlistKeys.list() }),
    queryClient.invalidateQueries({
      queryKey: ["watchlist", "detail", instrumentId],
    }),
  ]);
}

export function useInstrumentXRay(
  scope: MarketDataScope,
  id: string | undefined,
  options?: UseEnrichmentQueryOptions,
) {
  const resolvedId = id ?? "";
  return useQuery<GetInstrumentXRayResponseDto>({
    queryKey: enrichmentKeys.xray(scope, resolvedId),
    queryFn: () =>
      apiFetch(
        `${getScopeBasePath(scope)}/${encodeURIComponent(resolvedId)}/xray`,
        GetInstrumentXRayResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && resolvedId.length > 0,
  });
}

export function useRefreshInstrumentXRay() {
  const queryClient = useQueryClient();

  return useMutation<
    GetInstrumentXRayResponseDto,
    Error,
    RefreshInstrumentXRayInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/market-data/yahoo/xray/refresh",
        GetInstrumentXRayResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async (data, variables) => {
      if (variables.scope === "vehicle") {
        return;
      }
      const xrayKey = enrichmentKeys.xray(
        variables.scope,
        variables.instrumentId,
      );
      queryClient.setQueryData(xrayKey, data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: xrayKey }),
        queryClient.invalidateQueries({
          queryKey: enrichmentKeys.xrayOverlapPrefix(variables.scope),
        }),
        invalidateScopeMetadataIfTickerSaved(
          queryClient,
          variables.scope,
          variables.instrumentId,
          variables.saveYahooTicker,
        ),
      ]);
    },
  });
}

export function useXRayOverlap(
  scope: MarketDataScope,
  params?: XRayOverlapQueryParams,
  options?: UseEnrichmentQueryOptions,
) {
  const normalizedParams: XRayOverlapQueryParams = {
    mode: scope === "watchlist" ? "equal" : params?.mode,
    instrumentIds:
      params?.instrumentIds !== undefined && params.instrumentIds.length > 0
        ? params.instrumentIds
        : undefined,
  };

  return useQuery<XRayOverlapResponseDto>({
    queryKey: enrichmentKeys.xrayOverlap(scope, normalizedParams),
    queryFn: () =>
      apiFetch(
        `${getScopeBasePath(scope)}/xray-overlap${buildXRayOverlapQueryString(scope, normalizedParams)}`,
        XRayOverlapResponseSchema,
      ),
    enabled: options?.enabled ?? true,
  });
}

export function useRefreshXRayBatch() {
  const queryClient = useQueryClient();

  return useMutation<
    RefreshInstrumentXRayBatchResponseDto,
    Error,
    RefreshInstrumentXRayBatchInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/market-data/yahoo/xray/refresh-batch",
        RefreshInstrumentXRayBatchResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async (_data, variables) => {
      const invalidations: Promise<void>[] = [
        queryClient.invalidateQueries({
          queryKey: enrichmentKeys.xrayOverlapPrefix(variables.scope),
        }),
        ...variables.items.map((item) =>
          queryClient.invalidateQueries({
            queryKey: enrichmentKeys.xray(variables.scope, item.instrumentId),
          }),
        ),
      ];

      if (variables.saveYahooTickers === true) {
        for (const item of variables.items) {
          invalidations.push(
            invalidateScopeMetadataIfTickerSaved(
              queryClient,
              variables.scope,
              item.instrumentId,
              true,
            ),
          );
        }
      }

      await Promise.all(invalidations);
    },
  });
}

export function useInstrumentDividends(
  scope: MarketDataScope,
  id: string | undefined,
  options?: UseEnrichmentQueryOptions,
) {
  const resolvedId = id ?? "";
  return useQuery<GetInstrumentDividendsResponseDto>({
    queryKey: enrichmentKeys.dividends(scope, resolvedId),
    queryFn: () =>
      apiFetch(
        `${getScopeBasePath(scope)}/${encodeURIComponent(resolvedId)}/dividends`,
        GetInstrumentDividendsResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && resolvedId.length > 0,
  });
}

export function useRefreshInstrumentDividends() {
  const queryClient = useQueryClient();

  return useMutation<
    GetInstrumentDividendsResponseDto,
    Error,
    RefreshInstrumentDividendsInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/market-data/yahoo/dividends/refresh",
        GetInstrumentDividendsResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async (data, variables) => {
      const dividendsKey = enrichmentKeys.dividends(
        variables.scope,
        variables.instrumentId,
      );
      queryClient.setQueryData(dividendsKey, data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: dividendsKey }),
        invalidateScopeMetadataIfTickerSaved(
          queryClient,
          variables.scope,
          variables.instrumentId,
          variables.saveYahooTicker,
        ),
      ]);
    },
  });
}
