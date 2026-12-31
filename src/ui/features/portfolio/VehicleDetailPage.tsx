import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { ApiClientError } from "@/ui/api/http-client";
import { useVehicleDetail } from "@/ui/api/portfolio.api";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { useVehicleDetailActions } from "@/ui/features/portfolio/useVehicleDetailActions";
import { getPortfolioErrorMessage } from "@/ui/features/portfolio/utils";
import { VehicleDetailDialogsHost } from "@/ui/features/portfolio/VehicleDetailDialogsHost";
import {
  VehicleDetailHeader,
  VehicleDetailNotFound,
} from "@/ui/features/portfolio/VehicleDetailHeader";
import { VehicleDetailTabsShell } from "@/ui/features/portfolio/VehicleDetailTabsShell";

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

          <VehicleDetailTabsShell
            vehicle={vehicle}
            detail={detail}
            range={range}
            onRangeChange={setRange}
            isArchived={isArchived}
            isLoading={detailQuery.isLoading}
            actionError={actions.actionError}
            onEditVehicle={actions.handleOpenEditVehicle}
            onCreateValuation={actions.handleOpenCreateValuation}
            onEditValuation={actions.handleOpenEditValuation}
            onRequestDeleteValuation={(valuation) => {
              actions.setActionError(null);
              actions.setDeleteTarget(valuation);
            }}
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
