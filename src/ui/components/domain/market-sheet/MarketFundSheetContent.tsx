import type {
  GetMarketFundSheetResponseDto,
  MarketFundSheetDto,
} from "@/shared/contracts/market-fund-sheet.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MarketFundMonthlyHistorySection } from "@/ui/components/domain/market-sheet/MarketFundMonthlyHistorySection";
import { MarketFundOverviewCards } from "@/ui/components/domain/market-sheet/MarketFundOverviewCards";
import { MarketFundPerformanceRiskSection } from "@/ui/components/domain/market-sheet/MarketFundPerformanceRiskSection";
import { MarketFundSheetHeader } from "@/ui/components/domain/market-sheet/MarketFundSheetHeader";
import { MarketFundValuationAndBondsSection } from "@/ui/components/domain/market-sheet/MarketFundValuationAndBondsSection";

export interface MarketFundSheetHiddenBlocks {
  readonly monthlyHistory?: boolean;
  readonly performanceRisk?: boolean;
  readonly valuationAndBonds?: boolean;
}

export interface MarketFundSheetContentProps {
  readonly data: GetMarketFundSheetResponseDto;
  readonly sheet: MarketFundSheetDto;
  readonly instrumentName?: string | null | undefined;
  readonly isArchived: boolean;
  readonly isSyncing: boolean;
  readonly liveSyncError: string | null;
  readonly warnings: readonly string[];
  readonly hiddenBlocks?: MarketFundSheetHiddenBlocks | undefined;
  readonly onRefresh: () => void;
}

export function MarketFundSheetContent({
  data,
  sheet,
  instrumentName,
  isArchived,
  isSyncing,
  liveSyncError,
  warnings,
  hiddenBlocks,
  onRefresh,
}: MarketFundSheetContentProps) {
  return (
    <div className="space-y-6">
      <MarketFundSheetHeader
        sheet={sheet}
        fallbackName={instrumentName}
        isSyncing={isSyncing}
        syncError={liveSyncError}
        isArchived={isArchived}
        onRefresh={onRefresh}
      />

      {liveSyncError !== null && !isSyncing && (
        <InlineBanner
          variant="error"
          title="No se pudo actualizar desde Yahoo Finance"
          message={liveSyncError}
          onRetry={onRefresh}
        />
      )}

      {warnings.length > 0 && (
        <InlineBanner
          variant="warning"
          title="Sincronización completada con avisos"
          message={warnings.join(" · ")}
        />
      )}

      <MarketFundOverviewCards sheet={sheet} />

      {!hiddenBlocks?.performanceRisk && (
        <MarketFundPerformanceRiskSection
          trailingReturns={sheet.trailingReturns}
          performanceOverview={sheet.performanceOverview}
          riskStats={sheet.riskStats}
        />
      )}

      {!hiddenBlocks?.monthlyHistory && (
        <MarketFundMonthlyHistorySection
          yearRows={data.yearRows}
          coverageSummary={data.coverageSummary}
        />
      )}

      {!hiddenBlocks?.valuationAndBonds && (
        <MarketFundValuationAndBondsSection
          equityMetrics={sheet.equityMetrics}
          bondMetrics={sheet.bondMetrics}
          currency={sheet.currency}
        />
      )}
    </div>
  );
}
