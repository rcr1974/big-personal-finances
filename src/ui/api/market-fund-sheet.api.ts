import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import {
  type GetMarketFundSheetResponseDto,
  GetMarketFundSheetResponseSchema,
  type SyncMarketFundSheetInput,
  type SyncMarketFundSheetResponseDto,
  SyncMarketFundSheetResponseSchema,
} from "@/shared/contracts/market-fund-sheet.contract";
import { enrichmentKeys } from "@/ui/api/enrichment.helpers";
import { apiFetch } from "@/ui/api/http-client";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

export function normalizeMarketFundSheetTicker(
  ticker: string | null | undefined,
): string {
  if (ticker === null || ticker === undefined) {
    return "";
  }
  return ticker.trim().toUpperCase();
}

export const marketFundSheetKeys = {
  all: ["market-fund-sheet"] as const,
  byTicker: (ticker: string) =>
    ["market-fund-sheet", normalizeMarketFundSheetTicker(ticker)] as const,
};

interface FundSheetSyncStoreSnapshot {
  readonly syncingTickers: ReadonlySet<string>;
  readonly errorsByTicker: ReadonlyMap<string, string>;
}

const inFlightSyncs = new Map<string, Promise<SyncMarketFundSheetResponseDto>>();
const storeListeners = new Set<() => void>();
let storeSnapshot: FundSheetSyncStoreSnapshot = {
  syncingTickers: new Set<string>(),
  errorsByTicker: new Map<string, string>(),
};

function notifyStoreListeners(): void {
  for (const listener of storeListeners) {
    listener();
  }
}

function subscribeFundSheetSyncStore(listener: () => void): () => void {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

function getFundSheetSyncSnapshot(): FundSheetSyncStoreSnapshot {
  return storeSnapshot;
}

function setTickerSyncingState(ticker: string, isSyncing: boolean): void {
  const nextTickers = new Set(storeSnapshot.syncingTickers);
  const nextErrors = new Map(storeSnapshot.errorsByTicker);
  if (isSyncing) {
    nextTickers.add(ticker);
    nextErrors.delete(ticker);
  } else {
    nextTickers.delete(ticker);
  }
  storeSnapshot = {
    syncingTickers: nextTickers,
    errorsByTicker: nextErrors,
  };
  notifyStoreListeners();
}

function setTickerBackgroundError(ticker: string, message: string): void {
  const nextErrors = new Map(storeSnapshot.errorsByTicker);
  nextErrors.set(ticker, message);
  storeSnapshot = {
    syncingTickers: storeSnapshot.syncingTickers,
    errorsByTicker: nextErrors,
  };
  notifyStoreListeners();
}

export function resetMarketFundSheetSyncStateForTests(): void {
  inFlightSyncs.clear();
  storeSnapshot = {
    syncingTickers: new Set<string>(),
    errorsByTicker: new Map<string, string>(),
  };
  notifyStoreListeners();
}

async function invalidateMarketFundSheetConsumers(
  queryClient: QueryClient,
  normalizedTicker: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: marketFundSheetKeys.byTicker(normalizedTicker),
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
      queryKey: enrichmentKeys.xrayOverlapPrefix("watchlist"),
    }),
    queryClient.invalidateQueries({
      queryKey: enrichmentKeys.knownXRayHoldings(),
    }),
    queryClient.invalidateQueries({
      queryKey: [...instrumentsKeys.all, "dividends"],
    }),
    queryClient.invalidateQueries({
      queryKey: [...watchlistKeys.all, "dividends"],
    }),
    queryClient.invalidateQueries({ queryKey: instrumentsKeys.all }),
    queryClient.invalidateQueries({ queryKey: watchlistKeys.all }),
    queryClient.invalidateQueries({ queryKey: vehiclesKeys.all }),
    queryClient.invalidateQueries({ queryKey: portfolioKeys.all }),
  ]);
}

function executeDeduplicatedFundSheetSync(
  queryClient: QueryClient,
  input: SyncMarketFundSheetInput,
): Promise<SyncMarketFundSheetResponseDto> {
  const normalizedTicker = normalizeMarketFundSheetTicker(input.yahooTicker);
  const parsedTicker = YahooTickerSchema.safeParse(normalizedTicker);
  if (!parsedTicker.success) {
    return Promise.reject(
      new Error("El ticker de Yahoo Finance no tiene un formato válido."),
    );
  }

  const existing = inFlightSyncs.get(parsedTicker.data);
  if (existing !== undefined) {
    return existing;
  }

  const payload = {
    yahooTicker: parsedTicker.data,
    forceRefresh: input.forceRefresh ?? false,
  };

  setTickerSyncingState(parsedTicker.data, true);

  const requestPromise = apiFetch(
    "/api/market-data/yahoo/fund-sheet/sync",
    SyncMarketFundSheetResponseSchema,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  )
    .then(async (response) => {
      await invalidateMarketFundSheetConsumers(queryClient, parsedTicker.data);
      return response;
    })
    .catch(async (error: unknown) => {
      const message =
        error instanceof Error
          ? error.message
          : "No se pudo sincronizar la ficha desde Yahoo Finance.";
      setTickerBackgroundError(parsedTicker.data, message);
      await queryClient.invalidateQueries({
        queryKey: marketFundSheetKeys.byTicker(parsedTicker.data),
      });
      throw error;
    })
    .finally(() => {
      inFlightSyncs.delete(parsedTicker.data);
      setTickerSyncingState(parsedTicker.data, false);
    });

  inFlightSyncs.set(parsedTicker.data, requestPromise);
  return requestPromise;
}

export interface UseMarketFundSheetOptions {
  readonly enabled?: boolean;
}

export function useMarketFundSheet(
  yahooTicker: string | null | undefined,
  options?: UseMarketFundSheetOptions,
) {
  const normalizedTicker = normalizeMarketFundSheetTicker(yahooTicker);
  return useQuery<GetMarketFundSheetResponseDto>({
    queryKey: marketFundSheetKeys.byTicker(normalizedTicker),
    queryFn: () =>
      apiFetch(
        `/api/market-data/fund-sheet/${encodeURIComponent(normalizedTicker)}`,
        GetMarketFundSheetResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && normalizedTicker.length > 0,
  });
}

export function useIsMarketFundSheetSyncing(
  yahooTicker: string | null | undefined,
): boolean {
  const normalizedTicker = normalizeMarketFundSheetTicker(yahooTicker);
  const snapshot = useSyncExternalStore(
    subscribeFundSheetSyncStore,
    getFundSheetSyncSnapshot,
    getFundSheetSyncSnapshot,
  );
  return (
    normalizedTicker.length > 0 && snapshot.syncingTickers.has(normalizedTicker)
  );
}

export function useMarketFundSheetBackgroundError(
  yahooTicker: string | null | undefined,
): string | null {
  const normalizedTicker = normalizeMarketFundSheetTicker(yahooTicker);
  const snapshot = useSyncExternalStore(
    subscribeFundSheetSyncStore,
    getFundSheetSyncSnapshot,
    getFundSheetSyncSnapshot,
  );
  if (normalizedTicker.length === 0) {
    return null;
  }
  return snapshot.errorsByTicker.get(normalizedTicker) ?? null;
}

export function useSyncMarketFundSheet() {
  const queryClient = useQueryClient();

  return useMutation<
    SyncMarketFundSheetResponseDto,
    Error,
    SyncMarketFundSheetInput
  >({
    mutationFn: (input) => executeDeduplicatedFundSheetSync(queryClient, input),
  });
}

export interface TriggerBackgroundFundSheetSyncOptions {
  readonly yahooTicker: string | null | undefined;
  readonly previousYahooTicker?: string | null | undefined;
  readonly forceRefresh?: boolean;
  readonly silentToast?: boolean;
}

export function useBackgroundFundSheetSync() {
  const queryClient = useQueryClient();
  const snapshot = useSyncExternalStore(
    subscribeFundSheetSyncStore,
    getFundSheetSyncSnapshot,
    getFundSheetSyncSnapshot,
  );

  const isTickerSyncing = useCallback(
    (ticker: string | null | undefined): boolean => {
      const normalized = normalizeMarketFundSheetTicker(ticker);
      return normalized.length > 0 && snapshot.syncingTickers.has(normalized);
    },
    [snapshot.syncingTickers],
  );

  const triggerBackgroundSync = useCallback(
    async ({
      yahooTicker,
      previousYahooTicker,
      forceRefresh = false,
      silentToast = false,
    }: TriggerBackgroundFundSheetSyncOptions): Promise<SyncMarketFundSheetResponseDto | null> => {
      const normalizedNext = normalizeMarketFundSheetTicker(yahooTicker);
      if (normalizedNext.length === 0) {
        return null;
      }

      const normalizedPrev =
        normalizeMarketFundSheetTicker(previousYahooTicker);
      if (!forceRefresh && normalizedPrev === normalizedNext) {
        return null;
      }

      const toastId = silentToast
        ? undefined
        : toast.loading(
            `Sincronizando ficha de ${normalizedNext} desde Yahoo Finance…`,
          );

      try {
        const result = await executeDeduplicatedFundSheetSync(queryClient, {
          yahooTicker: normalizedNext,
          forceRefresh,
        });
        if (toastId !== undefined) {
          toast.success(
            result.reusedCache
              ? `Ficha de ${normalizedNext} lista desde caché local.`
              : `Ficha de ${normalizedNext} sincronizada desde Yahoo Finance.`,
            { id: toastId },
          );
        }
        return result;
      } catch (error: unknown) {
        if (toastId !== undefined) {
          const message =
            error instanceof Error
              ? error.message
              : "No se pudo sincronizar la ficha desde Yahoo Finance.";
          toast.error(`Error al sincronizar ${normalizedNext}`, {
            id: toastId,
            description: message,
          });
        }
        return null;
      }
    },
    [queryClient],
  );

  return {
    triggerBackgroundSync,
    syncingTickers: snapshot.syncingTickers,
    isTickerSyncing,
  };
}
