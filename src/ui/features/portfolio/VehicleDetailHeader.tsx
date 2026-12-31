import { ArrowLeft, FileSearch, Pencil, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
  formatYearMonthShort,
  getVehicleTypeLabel,
} from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  getGainBadgeVariant,
  getGainTone,
} from "@/ui/features/portfolio/utils";

export function VehicleDetailNotFound() {
  return (
    <section className="space-y-6">
      <nav aria-label="Ruta de navegación">
        <Link
          to="/portfolio"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          Cartera
        </Link>
      </nav>

      <div className="rounded-card border border-border bg-surface p-8 shadow-card">
        <EmptyState
          icon={<FileSearch className="h-5 w-5" />}
          title="Vehículo no encontrado"
          description="El vehículo que buscas no existe o ha sido eliminado de tu cartera."
          className="border-0 py-6 shadow-none"
        />
        <div className="mt-2 flex justify-center">
          <Link
            to="/portfolio"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-control bg-brand px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-brand-hover"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a cartera
          </Link>
        </div>
      </div>
    </section>
  );
}

function VehicleTitleMetadata({
  vehicle,
  catalogOptions,
}: {
  vehicle: VehicleDto;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
          {vehicle.name}
        </h1>
        <SectionHelpLink sectionId="portfolio" />
        <Badge variant="neutral">
          {getVehicleTypeLabel(vehicle.type, catalogOptions)}
        </Badge>
        {vehicle.archivedAt !== null && (
          <Badge variant="neutral">Archivado</Badge>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-secondary">
        {vehicle.isinOrTicker !== null && (
          <span className="font-mono text-xs text-ink-muted">
            {vehicle.isinOrTicker}
          </span>
        )}
        {vehicle.yahooTicker !== null && (
          <span className="rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
            Yahoo: {vehicle.yahooTicker}
          </span>
        )}
        <span>{vehicle.institution}</span>
        <span className="text-ink-muted">
          Inicio: {formatYearMonthShort(vehicle.startMonth)}
        </span>
        {vehicle.infoUnits !== null && vehicle.infoUnitPriceCents !== null && (
          <span className="tabular-nums text-ink-muted">
            Posición informativa: {vehicle.infoUnits} uds ·{" "}
            {formatCentsToEur(vehicle.infoUnitPriceCents)}
          </span>
        )}
      </div>
    </div>
  );
}

export interface VehicleDetailHeaderProps {
  position: PortfolioPositionDto | undefined;
  vehicle: VehicleDto | null;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  isArchived: boolean;
  isLoading: boolean;
  onEditVehicle: () => void;
  onCreateValuation: () => void;
}

export function VehicleDetailHeader({
  position,
  vehicle,
  catalogOptions,
  isArchived,
  isLoading,
  onEditVehicle,
  onCreateValuation,
}: VehicleDetailHeaderProps) {
  const gainLossCents = position?.gainLossCents ?? 0;
  const gainPercentLabel =
    position !== undefined && position.gainLossRatio !== null
      ? formatRatioToPercent(position.gainLossRatio, { showSign: true })
      : "—";
  const weightLabel =
    position !== undefined && position.weightRatio !== null
      ? formatRatioToPercent(position.weightRatio)
      : "—";

  const valueSubtitle =
    position === undefined
      ? undefined
      : position.lastValuationMonth !== null
        ? `Última valoración: ${formatYearMonthLong(position.lastValuationMonth)}`
        : `Valor inicial (${formatYearMonthShort(position.vehicle.startMonth)})`;

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        {isLoading || vehicle === null ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-72" />
            <Skeleton className="h-4 w-96" />
          </div>
        ) : (
          <VehicleTitleMetadata
            vehicle={vehicle}
            catalogOptions={catalogOptions}
          />
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            disabled={vehicle === null}
            onClick={onEditVehicle}
          >
            <Pencil className="h-4 w-4" />
            Editar vehículo
          </Button>
          <Button
            type="button"
            disabled={vehicle === null || isArchived}
            title={
              isArchived
                ? "Reactiva el vehículo para registrar valoraciones"
                : undefined
            }
            onClick={onCreateValuation}
          >
            <Plus className="h-4 w-4" />
            Registrar valoración
          </Button>
        </div>
      </header>

      {isArchived && (
        <InlineBanner
          variant="info"
          title="Vehículo archivado"
          message="Las valoraciones están en modo solo lectura mientras el vehículo permanezca archivado. Reactívalo desde Cartera para modificarlas."
        />
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <KpiCard
          title="Valor actual"
          value={formatCentsToEur(position?.currentValueCents ?? 0)}
          badge={
            position?.isEstimated === true ? (
              <Badge variant="warning">Estimado</Badge>
            ) : undefined
          }
          subtitle={valueSubtitle}
          isLoading={isLoading}
        />

        <KpiCard
          title="Aportado neto"
          value={formatCentsToEur(position?.netContributedCents ?? 0)}
          subtitle={`Peso en cartera: ${weightLabel}`}
          isLoading={isLoading}
        />

        <KpiCard
          title="Ganancia / Rentabilidad"
          value={formatCentsToEur(gainLossCents, { showSign: true })}
          tone={getGainTone(gainLossCents)}
          badge={
            <PercentBadge variant={getGainBadgeVariant(gainLossCents)}>
              {gainPercentLabel}
            </PercentBadge>
          }
          subtitle="Plusvalía o minusvalía sobre capital aportado"
          isLoading={isLoading}
        />
      </div>
    </>
  );
}
