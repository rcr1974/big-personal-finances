import {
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
  XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";
import {
  type GetInstrumentXRayResponseDto,
  GetInstrumentXRayResponseSchema,
  type ListKnownXRayHoldingsResponseDto,
  ListKnownXRayHoldingsResponseSchema,
  type PreviewYahooXRayInput,
  type PreviewYahooXRayResponseDto,
  PreviewYahooXRayResponseSchema,
  type RefreshInstrumentXRayBatchInput,
  type RefreshInstrumentXRayBatchResponseDto,
  RefreshInstrumentXRayBatchResponseSchema,
  type RefreshInstrumentXRayInput,
  type SaveManualXRayCompositionInput,
  type XRayOverlapResponseDto,
  XRayOverlapResponseSchema,
} from "@/shared/contracts/xray.contract";
import {
  buildXRayOverlapQueryString,
  enrichmentKeys,
  getMarketDataScopeBasePath,
  getXRayScopeBasePath,
  invalidateScopeMetadataIfTickerSaved,
  invalidateXRayCrossScopeQueries,
  type XRayOverlapQueryParams,
} from "@/ui/api/enrichment.helpers";
import { apiFetch } from "@/ui/api/http-client";

export { enrichmentKeys, type XRayOverlapQueryParams };

export interface UseEnrichmentQueryOptions {
  readonly enabled?: boolean;
}

export interface SaveManualXRayCompositionVariables {
  readonly scope: XRaySnapshotScope;
  readonly targetId: string;
  readonly input: SaveManualXRayCompositionInput;
}

const KNOWN_HOLDINGS_STALE_TIME_MS = 60_000;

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
        `${getXRayScopeBasePath(scope)}/${encodeURIComponent(resolvedId)}/xray`,
        GetInstrumentXRayResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && resolvedId.length > 0,
  });
}

export function useVehicleXRay(
  vehicleId: string | undefined,
  options?: UseEnrichmentQueryOptions,
) {
  const resolvedId = vehicleId ?? "";
  return useQuery<GetInstrumentXRayResponseDto>({
    queryKey: enrichmentKeys.xray("vehicle", resolvedId),
    queryFn: () =>
      apiFetch(
        `/api/vehicles/${encodeURIComponent(resolvedId)}/xray`,
        GetInstrumentXRayResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && resolvedId.length > 0,
  });
}

export function usePreviewYahooXRay() {
  return useMutation<PreviewYahooXRayResponseDto, Error, PreviewYahooXRayInput>(
    {
      mutationFn: (input) =>
        apiFetch(
          "/api/market-data/yahoo/xray/preview",
          PreviewYahooXRayResponseSchema,
          {
            method: "POST",
            body: JSON.stringify(input),
          },
        ),
    },
  );
}

export function useSaveManualXRayComposition() {
  const queryClient = useQueryClient();

  return useMutation<
    GetInstrumentXRayResponseDto,
    Error,
    SaveManualXRayCompositionVariables
  >({
    mutationFn: ({ scope, targetId, input }) =>
      apiFetch(
        `${getXRayScopeBasePath(scope)}/${encodeURIComponent(targetId)}/xray`,
        GetInstrumentXRayResponseSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async (data, variables) => {
      queryClient.setQueryData(
        enrichmentKeys.xray(variables.scope, variables.targetId),
        data,
      );
      await invalidateXRayCrossScopeQueries(
        queryClient,
        variables.scope,
        variables.targetId,
      );
    },
  });
}

export function useKnownXRayHoldings(options?: UseEnrichmentQueryOptions) {
  return useQuery<ListKnownXRayHoldingsResponseDto>({
    queryKey: enrichmentKeys.knownXRayHoldings(),
    queryFn: () =>
      apiFetch(
        "/api/instruments/xray-known-holdings",
        ListKnownXRayHoldingsResponseSchema,
      ),
    enabled: options?.enabled ?? true,
    staleTime: KNOWN_HOLDINGS_STALE_TIME_MS,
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
        invalidateXRayCrossScopeQueries(
          queryClient,
          variables.scope,
          variables.instrumentId,
        ),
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
        `${getMarketDataScopeBasePath(scope)}/xray-overlap${buildXRayOverlapQueryString(scope, normalizedParams)}`,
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
        queryClient.invalidateQueries({
          queryKey: enrichmentKeys.knownXRayHoldings(),
        }),
        ...variables.items.map((item) =>
          queryClient.invalidateQueries({
            queryKey: enrichmentKeys.xray(variables.scope, item.instrumentId),
          }),
        ),
      ];

      if (variables.scope === "analysis") {
        invalidations.push(
          queryClient.invalidateQueries({
            queryKey: enrichmentKeys.vehicleXRayPrefix(),
          }),
        );
      }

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
        `${getMarketDataScopeBasePath(scope)}/${encodeURIComponent(resolvedId)}/dividends`,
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
