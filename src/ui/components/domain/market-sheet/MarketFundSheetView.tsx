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

  const isSyncing = isStoreSyncing || syncMutation.isPending;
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
    syncMutation.error?.message ??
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
      warnings={syncMutation.data?.warnings ?? []}
      hiddenBlocks={hiddenBlocks}
      onRefresh={triggerSync}
    />
  );
}
