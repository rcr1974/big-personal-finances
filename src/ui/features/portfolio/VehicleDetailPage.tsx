import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { ApiClientError } from "@/ui/api/http-client";
import { useVehicleDetail } from "@/ui/api/portfolio.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { useVehicleDetailActions } from "@/ui/features/portfolio/useVehicleDetailActions";
import { getPortfolioErrorMessage } from "@/ui/features/portfolio/utils";
import { ValuationDrawer } from "@/ui/features/portfolio/ValuationDrawer";
import {
  VehicleDetailHeader,
  VehicleDetailNotFound,
} from "@/ui/features/portfolio/VehicleDetailHeader";
import { VehicleDrawer } from "@/ui/features/portfolio/VehicleDrawer";
import { VehicleHistoryChart } from "@/ui/features/portfolio/VehicleHistoryChart";
import { VehicleLinkedTransactionsTable } from "@/ui/features/portfolio/VehicleLinkedTransactionsTable";
import { VehicleValuationsTable } from "@/ui/features/portfolio/VehicleValuationsTable";
import { VehicleXRayCompositionCard } from "@/ui/features/portfolio/xray/VehicleXRayCompositionCard";

interface VehicleDetailDialogsHostProps {
  vehicle: VehicleDto | null;
  position: PortfolioPositionDto | undefined;
  asOfMonth: string | undefined;
  catalogOptions: ListCatalogOptionsResponseDto | undefined;
  actions: ReturnType<typeof useVehicleDetailActions>;
}

function VehicleDetailDialogsHost({
  vehicle,
  position,
  asOfMonth,
  catalogOptions,
  actions,
}: VehicleDetailDialogsHostProps) {
  return (
    <>
      <ValuationDrawer
        open={actions.valuationDrawerOpen}
        onOpenChange={actions.handleValuationDrawerOpenChange}
        vehicle={vehicle}
        initialValuation={actions.editingValuation}
        {...(position !== undefined
          ? {
              netContributedCents: position.netContributedCents,
              currentValueCents: position.currentValueCents,
            }
          : {})}
        {...(asOfMonth !== undefined ? { defaultYearMonth: asOfMonth } : {})}
        onSubmit={actions.handleValuationSubmit}
        isSubmitting={actions.isSavingValuation}
        submitError={actions.valuationError}
      />

      <VehicleDrawer
        open={actions.vehicleDrawerOpen}
        onOpenChange={actions.handleVehicleDrawerOpenChange}
        vehicle={vehicle}
        catalogOptions={catalogOptions}
        onSubmit={actions.handleVehicleSubmit}
        isSubmitting={actions.isUpdatingVehicle}
        submitError={actions.vehicleDrawerError}
      />

      <ConfirmDialog
        open={actions.deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            actions.setDeleteTarget(null);
          }
        }}
        title={
          actions.deleteTarget !== null
            ? `¿Eliminar valoración de ${formatYearMonthLong(actions.deleteTarget.yearMonth)}?`
            : "Eliminar valoración"
        }
        description="El mes pasará a calcularse automáticamente por arrastre desde la valoración anterior (o el valor inicial del vehículo)."
        confirmLabel="Eliminar valoración"
        variant="destructive"
        isLoading={actions.isDeletingValuation}
        onConfirm={actions.handleConfirmDeleteValuation}
      />
    </>
  );
}

export function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [range, setRange] = useState<ChartRange>("1y");

  const detailQuery = useVehicleDetail(id, range);
  const catalogQuery = useCatalogOptions();
  const detail = detailQuery.data;
  const position = detail?.position;
  const vehicle = position?.vehicle ?? null;
  const isArchived = vehicle !== null && vehicle.archivedAt !== null;

  const actions = useVehicleDetailActions(vehicle);

  const isNotFoundError =
    detailQuery.isError &&
    detailQuery.error instanceof ApiClientError &&
    detailQuery.error.status === 404;

  if (isNotFoundError) {
    return <VehicleDetailNotFound />;
  }

  return (
    <section className="space-y-6">
      <nav
        aria-label="Ruta de navegación"
        className="flex flex-wrap items-center gap-2 text-[13px] text-ink-muted"
      >
        <Link
          to="/portfolio"
          className="inline-flex items-center gap-1.5 font-medium text-ink-secondary transition-colors hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          Cartera
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-ink-primary">
          {vehicle?.name ?? "Detalle del vehículo"}
        </span>
      </nav>

      {detailQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar la ficha del vehículo"
          message={getPortfolioErrorMessage(
            detailQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void detailQuery.refetch();
          }}
        />
      ) : (
        <>
          <VehicleDetailHeader
            position={position}
            vehicle={vehicle}
            catalogOptions={catalogQuery.data}
            isArchived={isArchived}
            isLoading={detailQuery.isLoading}
            onEditVehicle={actions.handleOpenEditVehicle}
            onCreateValuation={actions.handleOpenCreateValuation}
          />

          <VehicleHistoryChart
            points={detail?.vehicleHistory ?? []}
            range={range}
            onRangeChange={setRange}
            isLoading={detailQuery.isLoading}
          />

          <VehicleXRayCompositionCard
            vehicle={vehicle}
            isVehicleLoading={detailQuery.isLoading}
            isArchived={isArchived}
          />

          {actions.actionError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo completar la acción"
              message={actions.actionError}
            />
          )}

          <VehicleValuationsTable
            valuations={detail?.valuations ?? []}
            isArchived={isArchived}
            isLoading={detailQuery.isLoading}
            onCreateValuation={actions.handleOpenCreateValuation}
            onEditValuation={actions.handleOpenEditValuation}
            onRequestDeleteValuation={(valuation) => {
              actions.setActionError(null);
              actions.setDeleteTarget(valuation);
            }}
          />

          <VehicleLinkedTransactionsTable
            transactions={detail?.transactions ?? []}
            isLoading={detailQuery.isLoading}
          />
        </>
      )}

      <VehicleDetailDialogsHost
        vehicle={vehicle}
        position={position}
        asOfMonth={detail?.asOfMonth}
        catalogOptions={catalogQuery.data}
        actions={actions}
      />
    </section>
  );
}
