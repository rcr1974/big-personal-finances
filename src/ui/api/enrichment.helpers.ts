import type { QueryClient } from "@tanstack/react-query";
import type {
  MarketDataScope,
  XRayOverlapMode,
  XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

export interface XRayOverlapQueryParams {
  readonly mode?: XRayOverlapMode | undefined;
  readonly instrumentIds?: readonly string[] | undefined;
}

export function getXRayScopeRootKey(scope: XRaySnapshotScope) {
  if (scope === "vehicle") {
    return vehiclesKeys.all;
  }
  return scope === "analysis" ? instrumentsKeys.all : watchlistKeys.all;
}

export function getMarketDataScopeRootKey(scope: MarketDataScope) {
  return scope === "analysis" ? instrumentsKeys.all : watchlistKeys.all;
}

export function getXRayScopeBasePath(scope: XRaySnapshotScope): string {
  if (scope === "vehicle") {
    return "/api/vehicles";
  }
  return scope === "analysis" ? "/api/instruments" : "/api/watchlist";
}

export function getMarketDataScopeBasePath(scope: MarketDataScope): string {
  return scope === "analysis" ? "/api/instruments" : "/api/watchlist";
}

export function buildXRayOverlapQueryString(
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
  vehicleXRayPrefix: () => [...vehiclesKeys.all, "xray"] as const,
  analysisXRayPrefix: () => [...instrumentsKeys.all, "xray"] as const,
  xray: (scope: XRaySnapshotScope, id: string) =>
    [...getXRayScopeRootKey(scope), "xray", id] as const,
  xrayOverlapPrefix: (scope: MarketDataScope) =>
    [...getMarketDataScopeRootKey(scope), "xray-overlap"] as const,
  xrayOverlap: (
    scope: MarketDataScope,
    params: XRayOverlapQueryParams = {},
  ) => [...getMarketDataScopeRootKey(scope), "xray-overlap", params] as const,
  knownXRayHoldings: () =>
    [...instrumentsKeys.all, "xray-known-holdings"] as const,
  dividends: (scope: MarketDataScope, id: string) =>
    [...getMarketDataScopeRootKey(scope), "dividends", id] as const,
};

export async function invalidateXRayCrossScopeQueries(
  queryClient: QueryClient,
  scope: XRaySnapshotScope,
  targetId: string,
): Promise<void> {
  if (scope === "watchlist") {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: enrichmentKeys.xray("watchlist", targetId),
      }),
      queryClient.invalidateQueries({
        queryKey: enrichmentKeys.xrayOverlapPrefix("watchlist"),
      }),
      queryClient.invalidateQueries({
        queryKey: enrichmentKeys.knownXRayHoldings(),
      }),
    ]);
    return;
  }

  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: enrichmentKeys.xray(scope, targetId),
    }),
    queryClient.invalidateQueries({
      queryKey: enrichmentKeys.vehicleXRayPrefix(),
    }),
    queryClient.invalidateQueries({
      queryKey: enrichmentKeys.analysisXRayPrefix(),
    }),
    queryClient.invalidateQueries({
      queryKey: enrichmentKeys.xrayOverlapPrefix("analysis"),
    }),
    queryClient.invalidateQueries({
      queryKey: portfolioKeys.all,
    }),
    queryClient.invalidateQueries({
      queryKey: enrichmentKeys.knownXRayHoldings(),
    }),
  ]);
}

export async function invalidateScopeMetadataIfTickerSaved(
  queryClient: QueryClient,
  scope: XRaySnapshotScope,
  targetId: string,
  saveYahooTicker: boolean | undefined,
): Promise<void> {
  if (saveYahooTicker === false) {
    return;
  }

  if (scope === "vehicle") {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: vehiclesKeys.all }),
      queryClient.invalidateQueries({ queryKey: portfolioKeys.all }),
    ]);
    return;
  }

  if (scope === "analysis") {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: instrumentsKeys.list() }),
      queryClient.invalidateQueries({
        queryKey: ["instruments", "detail", targetId],
      }),
    ]);
    return;
  }

  await Promise.all([
    queryClient.invalidateQueries({ queryKey: watchlistKeys.list() }),
    queryClient.invalidateQueries({
      queryKey: ["watchlist", "detail", targetId],
    }),
  ]);
}
