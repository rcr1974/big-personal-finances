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
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import {
  type GetInstrumentXRayResponseDto,
  GetInstrumentXRayResponseSchema,
  type RefreshInstrumentXRayInput,
} from "@/shared/contracts/xray.contract";
import { apiFetch } from "@/ui/api/http-client";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

export interface UseEnrichmentQueryOptions {
  readonly enabled?: boolean;
}

function getScopeRootKey(scope: MarketDataScope) {
  return scope === "analysis" ? instrumentsKeys.all : watchlistKeys.all;
}

function getScopeBasePath(scope: MarketDataScope): string {
  return scope === "analysis" ? "/api/instruments" : "/api/watchlist";
}

export const enrichmentKeys = {
  xray: (scope: MarketDataScope, id: string) =>
    [...getScopeRootKey(scope), "xray", id] as const,
  xrayOverlapPrefix: (scope: MarketDataScope) =>
    [...getScopeRootKey(scope), "xray-overlap"] as const,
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
