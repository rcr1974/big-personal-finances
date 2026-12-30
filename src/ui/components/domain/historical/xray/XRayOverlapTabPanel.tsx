import { Layers } from "lucide-react";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import type { XRayOverlapResponseDto } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard } from "@/ui/components/KpiCard";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { XRayCompositionEditorDrawer } from "@/ui/components/domain/historical/xray/editor/XRayCompositionEditorDrawer";
import { useXRayOverlapController } from "@/ui/components/domain/historical/xray/useXRayOverlapController";
import type { XRayOverlapCandidateOption } from "@/ui/components/domain/historical/xray/xray-overlap.helpers";
import { XRayAggregatedSectorsCard } from "@/ui/components/domain/historical/xray/XRayAggregatedSectorsCard";
import { XRayOverlapCoverageStrip } from "@/ui/components/domain/historical/xray/XRayOverlapCoverageStrip";
import { XRayOverlapHoldingsTable } from "@/ui/components/domain/historical/xray/XRayOverlapHoldingsTable";
import { XRayOverlapToolbar } from "@/ui/components/domain/historical/xray/XRayOverlapToolbar";
import { XRayPairOverlapTable } from "@/ui/components/domain/historical/xray/XRayPairOverlapTable";
import { Skeleton } from "@/ui/components/ui/skeleton";

export interface XRayOverlapTabPanelProps {
  readonly scope: MarketDataScope;
  readonly instruments: readonly XRayOverlapCandidateOption[];
}

function XRayOverlapLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando análisis de solapamiento X-Ray"
      className="space-y-6"
    >
      <Skeleton className="h-14 rounded-card" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <KpiCard title="" value="" isLoading />
        <KpiCard title="" value="" isLoading />
        <KpiCard title="" value="" isLoading />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <TableSkeleton rows={5} columns={4} />
        </div>
        <div className="lg:col-span-5">
          <Skeleton className="h-72 rounded-card" />
        </div>
      </div>
    </div>
  );
}

function XRayOverlapKpiRow({
  data,
}: {
  readonly data: XRayOverlapResponseDto;
}) {
  const isWeighted = data.mode === "portfolio_weighted";
  const coveredCount = data.coveredInstruments.length;
  const totalEvaluated = coveredCount + data.excludedInstruments.length;
  const entityLabel = isWeighted ? "vehículos" : "instrumentos";

  const coverageSubtitle =
    isWeighted && data.coveredPortfolioValueCents !== null
      ? `${formatCentsToEur(data.coveredPortfolioValueCents)} analizados · ${coveredCount} ${coveredCount === 1 ? "vehículo" : "vehículos"}`
      : `${coveredCount} de ${totalEvaluated} ${entityLabel} con desglose`;

  const companiesLabel =
    data.overlappingCompaniesCount === 1
      ? "1 compañía"
      : `${data.overlappingCompaniesCount} compañías`;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <KpiCard
        title={
          isWeighted
            ? "Cobertura X-Ray sobre cartera"
            : "Cobertura X-Ray seleccionada"
        }
        value={formatBpsToPercent(data.coverageBps)}
        subtitle={coverageSubtitle}
      />
      <KpiCard
        title="Empresas solapadas"
        value={companiesLabel}
        subtitle={`Presentes en 2 o más ${entityLabel}`}
      />
      <KpiCard
        title="Concentración Top 5 combinada"
        value={formatBpsToPercent(data.top5CombinedWeightBps)}
        subtitle={
          isWeighted
            ? "Peso efectivo conjunto en cartera cubierta"
            : "Peso medio conjunto en comparativa equitativa"
        }
      />
    </div>
  );
}

export function XRayOverlapTabPanel({
  scope,
  instruments,
}: XRayOverlapTabPanelProps) {
  const ctrl = useXRayOverlapController({ scope, instruments });

  if (ctrl.isInitialLoading) {
    return <XRayOverlapLoadingSkeleton />;
  }

  if (ctrl.loadError !== null && ctrl.data === undefined) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudo cargar el análisis de solapamiento X-Ray"
        message={ctrl.loadError}
        onRetry={() => {
          void ctrl.overlapQuery.refetch();
        }}
      />
    );
  }

  const data = ctrl.data;

  return (
    <div className="space-y-6">
      <XRayOverlapToolbar
        scope={scope}
        mode={ctrl.effectiveMode}
        onChangeMode={ctrl.setAnalysisMode}
        instruments={instruments}
        selectedSet={ctrl.activeSelectedSet}
        isSelectionCustomized={ctrl.isSelectionCustomized}
        data={data}
        refreshableCount={ctrl.refreshableCount}
        isRefreshing={ctrl.isRefreshing}
        onToggleInstrument={ctrl.handleToggleInstrument}
        onRestoreSelection={ctrl.handleRestoreSelection}
        onRefreshBatch={ctrl.handleRefreshBatch}
      />

      {ctrl.refreshError !== null && (
        <InlineBanner
          variant="error"
          title="Error al actualizar snapshots X-Ray"
          message={ctrl.refreshError}
        />
      )}

      {data !== undefined &&
        (data.coveredInstruments.length > 0 ||
          data.excludedInstruments.length > 0) && (
          <XRayOverlapCoverageStrip
            data={data}
            onEditInstrument={ctrl.handleOpenEditor}
          />
        )}

      {data === undefined || data.coveredInstruments.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="Sin desglose X-Ray disponible para analizar"
          description={
            ctrl.refreshableCount > 0
              ? "Actualiza los snapshots X-Ray bajo demanda desde Yahoo Finance o añade la composición manualmente pulsando en un vehículo superior."
              : "Asocia un ticker de Yahoo Finance o añade la composición manualmente en tus vehículos para analizar solapamientos."
          }
          {...(ctrl.refreshableCount > 0
            ? {
                action: {
                  label: ctrl.isRefreshing
                    ? "Actualizando X-Ray..."
                    : "Actualizar X-Ray desde Yahoo",
                  onClick: ctrl.handleRefreshBatch,
                },
              }
            : {})}
        />
      ) : (
        <>
          <XRayOverlapKpiRow data={data} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <XRayOverlapHoldingsTable
                scope={scope}
                holdings={data.holdings}
                totalHoldingsCount={data.totalHoldingsCount}
                coveredCount={data.coveredInstruments.length}
              />
            </div>
            <div className="lg:col-span-5">
              <XRayAggregatedSectorsCard
                aggregatedSectors={data.aggregatedSectors}
                mode={data.mode}
              />
            </div>
          </div>

          <XRayPairOverlapTable
            scope={scope}
            pairOverlaps={data.pairOverlaps}
          />
        </>
      )}

      {ctrl.editingTarget !== null && ctrl.editorData !== undefined && (
        <XRayCompositionEditorDrawer
          open={ctrl.isEditorReady}
          onOpenChange={(open) => {
            if (!open) {
              ctrl.handleCloseEditor();
            }
          }}
          scope={scope}
          targetId={ctrl.editingTarget.instrumentId}
          instrumentName={ctrl.editorData.instrumentName}
          yahooTicker={
            ctrl.editorData.yahooTicker ??
            ctrl.editorData.snapshot?.yahooTicker ??
            ctrl.editingTarget.yahooTicker
          }
          snapshot={ctrl.editorData.snapshot}
        />
      )}
    </div>
  );
}
