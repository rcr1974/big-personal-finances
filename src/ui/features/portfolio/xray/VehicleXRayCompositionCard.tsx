import { Pencil, PieChart, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import type { InstrumentXRaySnapshotDto } from "@/shared/contracts/xray.contract";
import {
  useRefreshInstrumentXRay,
  useVehicleXRay,
} from "@/ui/api/enrichment.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { XRayCompositionEditorDrawer } from "@/ui/components/domain/historical/xray/editor/XRayCompositionEditorDrawer";
import { formatUpdatedAtDateEs } from "@/ui/components/domain/historical/xray/xray-formatters";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { getPortfolioErrorMessage } from "@/ui/features/portfolio/utils";
import {
  buildHybridCoverageMeta,
  isSnapshotEffectivelyEmpty,
} from "./vehicle-xray.helpers";
import { VehicleXRayHoldingsTable } from "./VehicleXRayHoldingsTable";
import { VehicleXRaySummaryBand } from "./VehicleXRaySummaryBand";

export interface VehicleXRayCompositionCardProps {
  readonly vehicle: VehicleDto | null;
  readonly isVehicleLoading: boolean;
  readonly isArchived: boolean;
}

function VehicleXRayLoadingSkeleton() {
  return (
    <section
      role="status"
      aria-label="Cargando composición del vehículo"
      className="space-y-4 rounded-card border border-border bg-surface p-6 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-5 w-60" />
          <Skeleton className="h-3.5 w-36" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-8 w-36" />
        </div>
      </div>
      <Skeleton className="h-20 w-full rounded-control" />
      <div className="space-y-2.5">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
    </section>
  );
}

interface CardHeaderProps {
  readonly snapshot: InstrumentXRaySnapshotDto | null;
  readonly isEmpty: boolean;
  readonly effectiveTicker: string | null;
  readonly isArchived: boolean;
  readonly isRefreshing: boolean;
  readonly onRefreshYahoo: () => void;
  readonly onOpenEditor: () => void;
}

function VehicleXRayCardHeader({
  snapshot,
  isEmpty,
  effectiveTicker,
  isArchived,
  isRefreshing,
  onRefreshYahoo,
  onOpenEditor,
}: CardHeaderProps) {
  const coverageMeta =
    snapshot !== null
      ? buildHybridCoverageMeta(
          snapshot.coverageStatus,
          snapshot.compositionOrigin,
        )
      : null;
  const updatedLabel =
    snapshot !== null
      ? formatUpdatedAtDateEs(snapshot.updatedAt ?? snapshot.fetchedAt)
      : null;

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            Composición del vehículo (X-Ray)
          </h2>
          {coverageMeta !== null && (
            <Badge variant={coverageMeta.badgeVariant} className="gap-1.5">
              <span
                aria-hidden="true"
                className={`inline-block h-1.5 w-1.5 rounded-full ${coverageMeta.dotClassName}`}
              />
              {coverageMeta.label}
            </Badge>
          )}
        </div>
        {updatedLabel !== null && (
          <p className="text-xs text-ink-muted tabular-nums">
            Actualizado el {updatedLabel}
          </p>
        )}
      </div>

      {!isEmpty && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={effectiveTicker === null || isRefreshing || isArchived}
            title={
              effectiveTicker === null
                ? "Configura un ticker de Yahoo Finance en «Editar vehículo» para actualizar automáticamente."
                : undefined
            }
            onClick={onRefreshYahoo}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            {isRefreshing ? "Actualizando..." : "Actualizar desde Yahoo"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isArchived}
            onClick={onOpenEditor}
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar composición
          </Button>
        </div>
      )}
    </div>
  );
}

interface EmptyCardBodyProps {
  readonly yahooTicker: string | null;
  readonly isArchived: boolean;
  readonly isRefreshing: boolean;
  readonly onOpenEditor: () => void;
  readonly onRefreshYahoo: () => void;
}

function VehicleXRayEmptyBody({
  yahooTicker,
  isArchived,
  isRefreshing,
  onOpenEditor,
  onRefreshYahoo,
}: EmptyCardBodyProps) {
  return (
    <div className="space-y-3">
      <EmptyState
        icon={<PieChart className="h-5 w-5" />}
        title="Sin composición X-Ray registrada todavía"
        description={
          yahooTicker !== null
            ? `Añade las posiciones manualmente o precárgalas desde Yahoo Finance (${yahooTicker}) para analizar el solapamiento de tu cartera.`
            : "Registra manualmente las posiciones, reparto de activos o sectores de este vehículo (ideal para fondos UCITS, planes de pensiones o acciones directas)."
        }
        {...(!isArchived
          ? {
              action: {
                label: "Añadir composición manual",
                onClick: onOpenEditor,
              },
            }
          : {})}
      />
      {yahooTicker !== null && !isArchived && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isRefreshing}
            onClick={onRefreshYahoo}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            {isRefreshing ? "Consultando Yahoo..." : "Obtener de Yahoo"}
          </Button>
        </div>
      )}
    </div>
  );
}

export function VehicleXRayCompositionCard({
  vehicle,
  isVehicleLoading,
  isArchived,
}: VehicleXRayCompositionCardProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const xrayQuery = useVehicleXRay(vehicle?.id, { enabled: vehicle !== null });
  const refreshMutation = useRefreshInstrumentXRay();

  if (isVehicleLoading || xrayQuery.isLoading) {
    return <VehicleXRayLoadingSkeleton />;
  }

  if (xrayQuery.isError) {
    return (
      <section className="rounded-card border border-border bg-surface p-6 shadow-card">
        <InlineBanner
          variant="error"
          title="No se pudo cargar la composición del vehículo"
          message={getPortfolioErrorMessage(
            xrayQuery.error,
            "No se pudo consultar la composición X-Ray.",
          )}
          onRetry={() => {
            void xrayQuery.refetch();
          }}
        />
      </section>
    );
  }

  if (vehicle === null) {
    return null;
  }

  const snapshot = xrayQuery.data?.snapshot ?? null;
  const effectiveTicker =
    vehicle.yahooTicker ??
    xrayQuery.data?.yahooTicker ??
    snapshot?.yahooTicker ??
    null;
  const isEmpty = isSnapshotEffectivelyEmpty(snapshot);

  async function handleRefreshFromYahoo(): Promise<void> {
    if (vehicle === null || effectiveTicker === null) {
      return;
    }
    setRefreshError(null);
    try {
      await refreshMutation.mutateAsync({
        scope: "vehicle",
        instrumentId: vehicle.id,
        yahooTicker: effectiveTicker,
        saveYahooTicker: false,
        resetManual: false,
      });
      toast.success(
        "Composición actualizada desde Yahoo Finance conservando tus datos manuales.",
      );
    } catch (error) {
      const message = getPortfolioErrorMessage(
        error,
        "No se pudo actualizar la composición desde Yahoo Finance.",
      );
      setRefreshError(message);
      toast.error(message);
    }
  }

  return (
    <>
      <section className="space-y-5 rounded-card border border-border bg-surface p-6 shadow-card">
        <VehicleXRayCardHeader
          snapshot={snapshot}
          isEmpty={isEmpty}
          effectiveTicker={effectiveTicker}
          isArchived={isArchived}
          isRefreshing={refreshMutation.isPending}
          onRefreshYahoo={() => void handleRefreshFromYahoo()}
          onOpenEditor={() => setEditorOpen(true)}
        />

        {refreshError !== null && (
          <InlineBanner
            variant="error"
            title="No se pudo actualizar desde Yahoo Finance"
            message={refreshError}
          />
        )}

        {isEmpty || snapshot === null ? (
          <VehicleXRayEmptyBody
            yahooTicker={effectiveTicker}
            isArchived={isArchived}
            isRefreshing={refreshMutation.isPending}
            onOpenEditor={() => setEditorOpen(true)}
            onRefreshYahoo={() => void handleRefreshFromYahoo()}
          />
        ) : (
          <>
            {snapshot.hasWeightOverflow && (
              <InlineBanner
                variant="warning"
                title="La suma de posiciones supera el 100,00%"
                message="Tras fusionar los datos de Yahoo Finance con tus posiciones manuales, la suma supera el 100,00%. Pulsa «Editar composición» para ajustar los pesos."
              />
            )}
            <VehicleXRaySummaryBand snapshot={snapshot} />
            <VehicleXRayHoldingsTable
              topHoldings={snapshot.topHoldings}
              isArchived={isArchived}
              onOpenEditor={() => setEditorOpen(true)}
            />
          </>
        )}
      </section>

      <XRayCompositionEditorDrawer
        open={editorOpen}
        onOpenChange={setEditorOpen}
        scope="vehicle"
        targetId={vehicle.id}
        instrumentName={vehicle.name}
        yahooTicker={effectiveTicker}
        snapshot={snapshot}
      />
    </>
  );
}
