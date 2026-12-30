import { Info, PieChart, RefreshCw } from "lucide-react";
import type { GetInstrumentXRayResponseDto } from "@/shared/contracts/xray.contract";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { EnrichmentTickerPrompt } from "@/ui/components/domain/historical/EnrichmentTickerPrompt";
import { XRayAssetAllocationCard } from "@/ui/components/domain/historical/xray/XRayAssetAllocationCard";
import { XRaySectorWeightsChart } from "@/ui/components/domain/historical/xray/XRaySectorWeightsChart";
import { XRayTopHoldingsTable } from "@/ui/components/domain/historical/xray/XRayTopHoldingsTable";
import { XRayValuationCard } from "@/ui/components/domain/historical/xray/XRayValuationCard";
import {
  formatUpdatedAtDateEs,
  XRAY_COVERAGE_META,
} from "@/ui/components/domain/historical/xray/xray-formatters";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";

export interface InstrumentXRayDetailViewProps {
  readonly data: GetInstrumentXRayResponseDto | undefined;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly isRefreshing: boolean;
  readonly refreshError: string | null;
  readonly isin?: string | null | undefined;
  readonly onRetry: () => void;
  readonly onRefresh: (yahooTicker: string) => void;
}

function XRayLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando radiografía X-Ray"
      className="space-y-6"
    >
      <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-card">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-44" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-44 rounded-card" />
        <Skeleton className="h-44 rounded-card" />
        <Skeleton className="h-80 rounded-card" />
        <Skeleton className="h-80 rounded-card" />
      </div>
    </div>
  );
}

function XRayNoSnapshotState({
  instrumentName,
  yahooTicker,
  isin,
  isRefreshing,
  refreshError,
  onRefresh,
}: {
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
  readonly isin?: string | null | undefined;
  readonly isRefreshing: boolean;
  readonly refreshError: string | null;
  readonly onRefresh: (ticker: string) => void;
}) {
  return (
    <div className="space-y-4">
      {refreshError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo consultar el X-Ray en Yahoo Finance"
          message={refreshError}
        />
      )}
      <EmptyState
        icon={<PieChart className="h-5 w-5" />}
        title="Todavía no hay radiografía X-Ray guardada"
        description={
          yahooTicker !== null
            ? `Consulta bajo demanda en Yahoo Finance (${yahooTicker}) el reparto por clase de activo, valoración, sectores y Top 10 posiciones.`
            : "Asocia un ticker de Yahoo Finance a este instrumento para consultar su radiografía X-Ray bajo demanda."
        }
        {...(yahooTicker !== null
          ? {
              action: {
                label: isRefreshing
                  ? "Consultando Yahoo..."
                  : "Consultar X-Ray en Yahoo",
                onClick: () => onRefresh(yahooTicker),
              },
            }
          : {})}
      />
      {yahooTicker === null && (
        <div className="rounded-card border border-border bg-surface p-6 shadow-card">
          <EnrichmentTickerPrompt
            instrumentName={instrumentName}
            isin={isin}
            submitLabel={
              isRefreshing
                ? "Consultando Yahoo..."
                : "Guardar y consultar X-Ray"
            }
            isSubmitting={isRefreshing}
            onSubmitTicker={onRefresh}
          />
        </div>
      )}
    </div>
  );
}

function XRayUnavailableEducationalCard() {
  return (
    <section className="rounded-card border border-border bg-surface p-8 text-center shadow-card">
      <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-card bg-surface-subtle text-ink-muted">
        <Info className="h-5 w-5" />
      </div>
      <h2 className="font-display text-base font-semibold text-ink-primary">
        Yahoo Finance no publica desglose X-Ray para este instrumento
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-[13px] leading-relaxed text-ink-secondary">
        Es habitual en fondos de inversión UCITS europeos que Yahoo Finance no
        ofrezca sus posiciones subyacentes, pesos sectoriales ni ratios
        agregados. Si el fondo replica un índice, puedes comparar un ETF
        equivalente en Análisis o Watchlist.
      </p>
    </section>
  );
}

export function InstrumentXRayDetailView({
  data,
  isLoading,
  error,
  isRefreshing,
  refreshError,
  isin,
  onRetry,
  onRefresh,
}: InstrumentXRayDetailViewProps) {
  if (isLoading) {
    return <XRayLoadingSkeleton />;
  }

  if (error !== null && data === undefined) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudo cargar la radiografía X-Ray"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (data === undefined) {
    return null;
  }

  const { snapshot, yahooTicker, instrumentName } = data;
  if (snapshot === null) {
    return (
      <XRayNoSnapshotState
        instrumentName={instrumentName}
        yahooTicker={yahooTicker}
        isin={isin}
        isRefreshing={isRefreshing}
        refreshError={refreshError}
        onRefresh={onRefresh}
      />
    );
  }

  const coverageMeta = XRAY_COVERAGE_META[snapshot.coverageStatus];
  const updatedLabel = formatUpdatedAtDateEs(snapshot.fetchedAt);
  const refreshTicker = yahooTicker ?? snapshot.yahooTicker;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-card">
        <Badge variant={coverageMeta.badgeVariant} className="gap-1.5">
          <span
            aria-hidden="true"
            className={`inline-block h-1.5 w-1.5 rounded-full ${coverageMeta.dotClassName}`}
          />
          {coverageMeta.label}
        </Badge>
        {updatedLabel !== null && (
          <span className="text-xs text-ink-secondary tabular-nums">
            Actualizado el {updatedLabel}
          </span>
        )}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isRefreshing || refreshTicker === null}
          onClick={() => {
            if (refreshTicker !== null) {
              onRefresh(refreshTicker);
            }
          }}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
          />
          {isRefreshing ? "Actualizando..." : "Actualizar desde Yahoo"}
        </Button>
      </div>

      {refreshError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo actualizar la radiografía desde Yahoo Finance"
          message={refreshError}
        />
      )}

      {snapshot.coverageStatus === "unavailable" ? (
        <XRayUnavailableEducationalCard />
      ) : (
        <>
          {snapshot.coverageStatus === "partial" && (
            <InlineBanner
              variant="warning"
              title="Cobertura X-Ray parcial"
              message="Yahoo Finance solo publica parte del desglose para este instrumento (habitual en fondos UCITS europeos sin Top 10 de posiciones). Se muestran los bloques disponibles."
            />
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <XRayAssetAllocationCard allocation={snapshot.assetAllocation} />
            <XRayValuationCard valuation={snapshot.valuation} />
            <XRaySectorWeightsChart sectorWeights={snapshot.sectorWeights} />
            <XRayTopHoldingsTable topHoldings={snapshot.topHoldings} />
          </div>
        </>
      )}
    </div>
  );
}
