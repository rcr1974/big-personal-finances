import {
  normalizeMarketFundSheetTicker,
  useIsMarketFundSheetSyncing,
  useMarketFundSheet,
  useMarketFundSheetBackgroundError,
  useSyncMarketFundSheet,
} from "@/ui/api/market-fund-sheet.api";
import { InlineBanner } from "@/ui/components/InlineBanner";
import {
  MarketFundSheetContent,
  type MarketFundSheetHiddenBlocks,
} from "@/ui/components/domain/market-sheet/MarketFundSheetContent";
import {
  MarketFundSheetNoTickerState,
  MarketFundSheetSkeleton,
  MarketFundSheetUnsyncedState,
} from "@/ui/components/domain/market-sheet/MarketFundSheetStates";

export type { MarketFundSheetHiddenBlocks };
export type MarketFundSheetScope = "vehicle" | "analysis" | "watchlist";

export interface MarketFundSheetViewProps {
  readonly yahooTicker: string | null;
  readonly scope: MarketFundSheetScope;
  readonly targetId: string;
  readonly instrumentName?: string | null | undefined;
  readonly isArchived?: boolean | undefined;
  readonly hiddenBlocks?: MarketFundSheetHiddenBlocks | undefined;
  readonly onEditTicker?: (() => void) | undefined;
}

interface ScopedMutationState {
  readonly isPendingForTicker: boolean;
  readonly errorMessage: string | null;
  readonly warnings: readonly string[];
}

function resolveScopedMutationState(
  normalizedTicker: string,
  syncMutation: ReturnType<typeof useSyncMarketFundSheet>,
): ScopedMutationState {
  const mutationTicker = normalizeMarketFundSheetTicker(
    syncMutation.variables?.yahooTicker,
  );
  if (mutationTicker.length === 0 || mutationTicker !== normalizedTicker) {
    return { isPendingForTicker: false, errorMessage: null, warnings: [] };
  }
  return {
    isPendingForTicker: syncMutation.isPending,
    errorMessage: syncMutation.error?.message ?? null,
    warnings: syncMutation.data?.warnings ?? [],
  };
}

export function MarketFundSheetView({
  yahooTicker,
  instrumentName,
  isArchived = false,
  hiddenBlocks,
  onEditTicker,
}: MarketFundSheetViewProps) {
  const normalizedTicker = normalizeMarketFundSheetTicker(yahooTicker);
  const sheetQuery = useMarketFundSheet(normalizedTicker);
  const syncMutation = useSyncMarketFundSheet();
  const isStoreSyncing = useIsMarketFundSheetSyncing(normalizedTicker);
  const backgroundError = useMarketFundSheetBackgroundError(normalizedTicker);

  if (normalizedTicker.length === 0) {
    return <MarketFundSheetNoTickerState onEditTicker={onEditTicker} />;
  }

  const scopedMutation = resolveScopedMutationState(
    normalizedTicker,
    syncMutation,
  );
  const isSyncing = isStoreSyncing || scopedMutation.isPendingForTicker;
  const triggerSync = () => {
    syncMutation.mutate({ yahooTicker: normalizedTicker, forceRefresh: true });
  };

  if (sheetQuery.isLoading) {
    return <MarketFundSheetSkeleton />;
  }

  if (sheetQuery.isError) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudo cargar la ficha de mercado"
        message={sheetQuery.error.message}
        onRetry={() => {
          void sheetQuery.refetch();
        }}
      />
    );
  }

  const data = sheetQuery.data;
  const liveSyncError =
    scopedMutation.errorMessage ??
    backgroundError ??
    data?.sheet?.syncError ??
    null;

  if (data === undefined || !data.exists || data.sheet === null) {
    return (
      <MarketFundSheetUnsyncedState
        yahooTicker={normalizedTicker}
        isSyncing={isSyncing}
        syncError={liveSyncError}
        onSync={triggerSync}
      />
    );
  }

  return (
    <MarketFundSheetContent
      data={data}
      sheet={data.sheet}
      instrumentName={instrumentName}
      isArchived={isArchived}
      isSyncing={isSyncing}
      liveSyncError={liveSyncError}
      warnings={scopedMutation.warnings}
      hiddenBlocks={hiddenBlocks}
      onRefresh={triggerSync}
    />
  );
}
