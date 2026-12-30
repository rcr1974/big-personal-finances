import {
  Archive,
  ArchiveRestore,
  Briefcase,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  SearchX,
  Trash2,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  getVehicleTypeLabel,
} from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { getGainBadgeVariant } from "@/ui/features/portfolio/utils";
import { cn } from "@/ui/lib/utils";

interface PortfolioPositionRowProps {
  position: PortfolioPositionDto;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  isUnarchiving: boolean;
  onNavigateToDetail: (vehicleId: string) => void;
  onOpenValuation: (position: PortfolioPositionDto) => void;
  onOpenEdit: (vehicle: VehicleDto) => void;
  onUnarchive: (vehicle: VehicleDto) => void;
  onRequestArchive: (vehicle: VehicleDto) => void;
  onRequestDelete: (vehicle: VehicleDto) => void;
}

function getGainTextClass(cents: number): string {
  if (cents > 0) {
    return "text-positive-text";
  }
  if (cents < 0) {
    return "text-negative";
  }
  return "text-ink-primary";
}

function PortfolioPositionRow({
  position,
  catalogOptions,
  isUnarchiving,
  onNavigateToDetail,
  onOpenValuation,
  onOpenEdit,
  onUnarchive,
  onRequestArchive,
  onRequestDelete,
}: PortfolioPositionRowProps) {
  const { vehicle } = position;
  const isArchived = vehicle.archivedAt !== null;
  const mutedClass = isArchived ? "opacity-60" : undefined;

  return (
    <DataTableRow className={cn(isArchived && "bg-surface-subtle/20")}>
      <DataTableCell>
        <div className={cn("space-y-0.5", mutedClass)}>
          <div className="flex items-center gap-2">
            <Link
              to={`/portfolio/${vehicle.id}`}
              className="font-medium text-ink-primary transition-colors hover:text-brand"
            >
              {vehicle.name}
            </Link>
            {isArchived && <Badge variant="neutral">Archivado</Badge>}
          </div>
          {vehicle.isinOrTicker !== null && (
            <p className="font-mono text-xs text-ink-muted">
              {vehicle.isinOrTicker}
            </p>
          )}
        </div>
      </DataTableCell>

      <DataTableCell>
        <div className={cn("space-y-1", mutedClass)}>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="neutral">
              {getVehicleTypeLabel(vehicle.type, catalogOptions)}
            </Badge>
            {vehicle.kidRiskLevel !== null && (
              <Badge variant="brand" className="tabular-nums">
                KID {vehicle.kidRiskLevel}
              </Badge>
            )}
          </div>
          <p className="text-xs text-ink-muted">{vehicle.institution}</p>
        </div>
      </DataTableCell>

      <DataTableCell align="right">
        <span className={cn("tabular-nums text-ink-secondary", mutedClass)}>
          {formatCentsToEur(position.netContributedCents)}
        </span>
      </DataTableCell>

      <DataTableCell align="right">
        <div
          className={cn(
            "inline-flex items-center justify-end gap-1.5",
            mutedClass,
          )}
        >
          <span className="font-semibold tabular-nums text-ink-primary">
            {formatCentsToEur(position.currentValueCents)}
          </span>
          {position.isEstimated && (
            <Badge
              variant="warning"
              title="Valor estimado por arrastre desde el mes anterior"
            >
              Est.
            </Badge>
          )}
        </div>
      </DataTableCell>

      <DataTableCell align="right">
        <div
          className={cn(
            "inline-flex flex-wrap items-center justify-end gap-1.5",
            mutedClass,
          )}
        >
          <span
            className={cn(
              "font-medium tabular-nums",
              getGainTextClass(position.gainLossCents),
            )}
          >
            {formatCentsToEur(position.gainLossCents, { showSign: true })}
          </span>
          {position.gainLossRatio !== null && (
            <PercentBadge variant={getGainBadgeVariant(position.gainLossCents)}>
              {formatRatioToPercent(position.gainLossRatio, { showSign: true })}
            </PercentBadge>
          )}
        </div>
      </DataTableCell>

      <DataTableCell align="right">
        <span className={cn("tabular-nums text-ink-secondary", mutedClass)}>
          {position.weightRatio !== null
            ? formatRatioToPercent(position.weightRatio)
            : "—"}
        </span>
      </DataTableCell>

      <DataTableCell align="right">
        <div className="inline-flex items-center justify-end gap-1.5">
          {!isArchived && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Valorar ${vehicle.name}`}
              onClick={() => onOpenValuation(position)}
            >
              Valorar
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Acciones de ${vehicle.name}`}
                className="h-8 w-8"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onNavigateToDetail(vehicle.id)}>
                <ExternalLink className="h-3.5 w-3.5 text-ink-muted" />
                Ver ficha
              </DropdownMenuItem>

              <DropdownMenuItem onSelect={() => onOpenEdit(vehicle)}>
                <Pencil className="h-3.5 w-3.5 text-ink-muted" />
                Editar
              </DropdownMenuItem>

              {isArchived ? (
                <DropdownMenuItem
                  disabled={isUnarchiving}
                  onSelect={() => onUnarchive(vehicle)}
                >
                  <ArchiveRestore className="h-3.5 w-3.5 text-ink-muted" />
                  Reactivar
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => onRequestArchive(vehicle)}>
                  <Archive className="h-3.5 w-3.5 text-ink-muted" />
                  Archivar
                </DropdownMenuItem>
              )}

              <DropdownMenuSeparator />

              <DropdownMenuItem
                variant="destructive"
                disabled={vehicle.hasHistory}
                title={
                  vehicle.hasHistory
                    ? "No se puede eliminar un vehículo con historial. Llévalo a 0,00 € y archívalo."
                    : undefined
                }
                onSelect={() => {
                  if (!vehicle.hasHistory) {
                    onRequestDelete(vehicle);
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <div className="flex flex-col">
                  <span>Eliminar</span>
                  {vehicle.hasHistory && (
                    <span className="text-[11px] font-normal text-ink-muted">
                      Con historial — archívalo a 0,00 €
                    </span>
                  )}
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </DataTableCell>
    </DataTableRow>
  );
}

export interface PortfolioPositionsTableProps {
  positions: readonly PortfolioPositionDto[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  totalPositionsCount: number;
  activeCount: number;
  totalValueCents: number;
  includeArchived: boolean;
  hasActiveFilters: boolean;
  isLoading: boolean;
  isUnarchiving: boolean;
  onClearFilters: () => void;
  onOpenCreate: () => void;
  onNavigateToDetail: (vehicleId: string) => void;
  onOpenValuation: (position: PortfolioPositionDto) => void;
  onOpenEdit: (vehicle: VehicleDto) => void;
  onUnarchive: (vehicle: VehicleDto) => void;
  onRequestArchive: (vehicle: VehicleDto) => void;
  onRequestDelete: (vehicle: VehicleDto) => void;
}

export function PortfolioPositionsTable({
  positions,
  catalogOptions,
  totalPositionsCount,
  activeCount,
  totalValueCents,
  includeArchived,
  hasActiveFilters,
  isLoading,
  isUnarchiving,
  onClearFilters,
  onOpenCreate,
  onNavigateToDetail,
  onOpenValuation,
  onOpenEdit,
  onUnarchive,
  onRequestArchive,
  onRequestDelete,
}: PortfolioPositionsTableProps) {
  const badgeText = includeArchived
    ? `${totalPositionsCount} ${totalPositionsCount === 1 ? "vehículo" : "vehículos"}`
    : `${activeCount} ${activeCount === 1 ? "activo" : "activos"}`;

  return (
    <DataTableCard
      title="Posiciones en cartera"
      badge={
        <Badge variant="neutral" className="tabular-nums">
          {badgeText}
        </Badge>
      }
      headerRight="Pulsa en un vehículo para consultar su ficha histórica"
      isLoading={isLoading}
      skeletonRows={4}
      skeletonColumns={7}
      isEmpty={!isLoading && positions.length === 0}
      emptyState={
        hasActiveFilters && totalPositionsCount > 0 ? (
          <EmptyState
            icon={<SearchX className="h-5 w-5" />}
            title="Ningún vehículo coincide con los filtros"
            description="Prueba a ajustar la búsqueda, el tipo o la entidad para ver los vehículos de tu cartera."
            action={{
              label: "Limpiar filtros",
              onClick: onClearFilters,
            }}
          />
        ) : (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title="Aún no tienes vehículos en tu cartera"
            description={
              includeArchived
                ? "No existen vehículos activos ni archivados registrados en tu cartera."
                : "Añade tu primer fondo, ETF, acción o plan de pensiones para consolidar tus inversiones."
            }
            action={{
              label: "+ Añadir primer vehículo",
              onClick: onOpenCreate,
            }}
          />
        )
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-[13px] font-semibold text-ink-primary">
            Valor total de cartera
          </span>
          <div className="flex items-center gap-6">
            <span className="text-sm font-semibold tabular-nums text-ink-primary">
              {formatCentsToEur(totalValueCents)}
            </span>
            <span className="text-xs tabular-nums text-ink-muted">
              {positions.length}{" "}
              {positions.length === 1 ? "vehículo" : "vehículos"}
            </span>
          </div>
        </div>
      }
    >
      <DataTable>
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Vehículo</DataTableHead>
            <DataTableHead>Tipo / Entidad</DataTableHead>
            <DataTableHead align="right">Aportado neto</DataTableHead>
            <DataTableHead align="right">Valor actual</DataTableHead>
            <DataTableHead align="right">Ganancia</DataTableHead>
            <DataTableHead align="right">Peso</DataTableHead>
            <DataTableHead align="right">Acciones</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {positions.map((position) => (
            <PortfolioPositionRow
              key={position.vehicle.id}
              position={position}
              catalogOptions={catalogOptions}
              isUnarchiving={isUnarchiving}
              onNavigateToDetail={onNavigateToDetail}
              onOpenValuation={onOpenValuation}
              onOpenEdit={onOpenEdit}
              onUnarchive={onUnarchive}
              onRequestArchive={onRequestArchive}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
