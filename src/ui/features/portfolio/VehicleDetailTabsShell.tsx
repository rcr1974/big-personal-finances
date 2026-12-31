import { RefreshCw } from "lucide-react";
import { useState } from "react";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import type {
  GetVehicleDetailResponseDto,
  ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { useIsMarketFundSheetSyncing } from "@/ui/api/market-fund-sheet.api";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MarketFundSheetSkeleton } from "@/ui/components/domain/market-sheet/MarketFundSheetStates";
import { MarketFundSheetView } from "@/ui/components/domain/market-sheet/MarketFundSheetView";
import { Badge } from "@/ui/components/ui/badge";
import { VehicleHistoryChart } from "@/ui/features/portfolio/VehicleHistoryChart";
import { VehicleLinkedTransactionsTable } from "@/ui/features/portfolio/VehicleLinkedTransactionsTable";
import { VehicleValuationsTable } from "@/ui/features/portfolio/VehicleValuationsTable";
import { VehicleXRayCompositionCard } from "@/ui/features/portfolio/xray/VehicleXRayCompositionCard";
import { cn } from "@/ui/lib/utils";

type VehicleDetailTab = "position" | "fund_sheet";

const VEHICLE_DETAIL_TABS: readonly {
  readonly id: VehicleDetailTab;
  readonly label: string;
}[] = [
  { id: "position", label: "Mi posición" },
  { id: "fund_sheet", label: "Ficha del fondo" },
];

export interface VehicleDetailTabsShellProps {
  readonly vehicle: VehicleDto | null;
  readonly detail: GetVehicleDetailResponseDto | undefined;
  readonly range: ChartRange;
  readonly onRangeChange: (nextRange: ChartRange) => void;
  readonly isArchived: boolean;
  readonly isLoading: boolean;
  readonly actionError: string | null;
  readonly onEditVehicle: () => void;
  readonly onCreateValuation: () => void;
  readonly onEditValuation: (valuation: ValuationDto) => void;
  readonly onRequestDeleteValuation: (valuation: ValuationDto) => void;
}

export function VehicleDetailTabsShell({
  vehicle,
  detail,
  range,
  onRangeChange,
  isArchived,
  isLoading,
  actionError,
  onEditVehicle,
  onCreateValuation,
  onEditValuation,
  onRequestDeleteValuation,
}: VehicleDetailTabsShellProps) {
  const [activeTab, setActiveTab] = useState<VehicleDetailTab>("position");
  const isSheetSyncing = useIsMarketFundSheetSyncing(vehicle?.yahooTicker);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-2.5 shadow-card">
        <div
          role="tablist"
          aria-label="Vistas del detalle del vehículo"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
        >
          {VEHICLE_DETAIL_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                activeTab === tab.id
                  ? "bg-brand-soft font-semibold text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isSheetSyncing && (
          <Badge variant="brand" className="gap-1.5">
            <RefreshCw className="h-3 w-3 animate-spin" />
            Sincronizando ficha desde Yahoo Finance…
          </Badge>
        )}
      </div>

      {activeTab === "position" ? (
        <>
          <VehicleHistoryChart
            points={detail?.vehicleHistory ?? []}
            range={range}
            onRangeChange={onRangeChange}
            isLoading={isLoading}
          />

          {actionError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo completar la acción"
              message={actionError}
            />
          )}

          <VehicleValuationsTable
            valuations={detail?.valuations ?? []}
            isArchived={isArchived}
            isLoading={isLoading}
            onCreateValuation={onCreateValuation}
            onEditValuation={onEditValuation}
            onRequestDeleteValuation={onRequestDeleteValuation}
          />

          <VehicleLinkedTransactionsTable
            transactions={detail?.transactions ?? []}
            isLoading={isLoading}
          />
        </>
      ) : (
        <div className="space-y-6">
          {isLoading && vehicle === null ? (
            <MarketFundSheetSkeleton />
          ) : (
            <MarketFundSheetView
              yahooTicker={vehicle?.yahooTicker ?? null}
              scope="vehicle"
              targetId={vehicle?.id ?? ""}
              instrumentName={vehicle?.name}
              isArchived={isArchived}
              onEditTicker={vehicle !== null ? onEditVehicle : undefined}
            />
          )}

          <VehicleXRayCompositionCard
            vehicle={vehicle}
            isVehicleLoading={isLoading}
            isArchived={isArchived}
          />
        </div>
      )}
    </div>
  );
}
