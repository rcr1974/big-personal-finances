import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { StressTestVehicleImpactDto } from "@/shared/contracts/stress-test.contract";
import { formatCentsToEur } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { Button } from "@/ui/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { SensitivityTableFilters } from "@/ui/features/stress-test/SensitivityTableFilters";
import { SensitivityVehicleRow } from "@/ui/features/stress-test/SensitivityVehicleRow";
import {
  SENSITIVITY_SORT_OPTIONS,
  type SensitivitySortKey,
  type StressBucketFilter,
  type StressSourceFilter,
} from "@/ui/features/stress-test/stress-test.helpers";

export interface SensitivityVehiclesTableProps {
  readonly vehicles: readonly StressTestVehicleImpactDto[];
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  readonly hasUnassignedVehicles: boolean;
  readonly bucketFilter: StressBucketFilter;
  readonly sourceFilter: StressSourceFilter;
  readonly sortBy: SensitivitySortKey;
  readonly cashAccountsTotalCents: number;
  readonly analyzedPortfolioCents: number;
  readonly excludedZeroValueVehiclesCount: number;
  readonly onBucketFilterChange: (filter: StressBucketFilter) => void;
  readonly onSourceFilterChange: (filter: StressSourceFilter) => void;
  readonly onSortByChange: (sortBy: SensitivitySortKey) => void;
  readonly onResetFilters: () => void;
  readonly onConfigureVehicle: (vehicle: StressTestVehicleImpactDto) => void;
}

export function SensitivityVehiclesTable({
  vehicles,
  catalogOptions,
  hasUnassignedVehicles,
  bucketFilter,
  sourceFilter,
  sortBy,
  cashAccountsTotalCents,
  analyzedPortfolioCents,
  excludedZeroValueVehiclesCount,
  onBucketFilterChange,
  onSourceFilterChange,
  onSortByChange,
  onResetFilters,
  onConfigureVehicle,
}: SensitivityVehiclesTableProps) {
  const hasActiveFilters = bucketFilter !== "all" || sourceFilter !== "all";

  return (
    <DataTableCard
      title="Desglose vehículo a vehículo — Sensibilidad frente a MSCI World EUR"
      subtitle="Detecta qué vehículos individuales concentran el riesgo dentro de cada cubo"
      headerRight={
        <div className="flex items-center gap-2">
          <span className="text-xs text-ink-muted">Ordenado por:</span>
          <Select
            value={sortBy}
            onValueChange={(value) => onSortByChange(value as SensitivitySortKey)}
          >
            <SelectTrigger aria-label="Ordenar vehículos" className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SENSITIVITY_SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary tabular-nums">
          <span>
            Cuentas y efectivo (0,0% caída): {formatCentsToEur(cashAccountsTotalCents)}
            {excludedZeroValueVehiclesCount > 0 &&
              ` · ${excludedZeroValueVehiclesCount} vehículo(s) con valor 0,00 € excluidos`}
          </span>
          <span className="font-semibold text-ink-primary">
            Total patrimonio analizado: {formatCentsToEur(analyzedPortfolioCents)}
          </span>
        </div>
      }
    >
      <SensitivityTableFilters
        hasUnassignedVehicles={hasUnassignedVehicles}
        bucketFilter={bucketFilter}
        sourceFilter={sourceFilter}
        onBucketFilterChange={onBucketFilterChange}
        onSourceFilterChange={onSourceFilterChange}
      />
      <DataTable>
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Vehículo</DataTableHead>
            <DataTableHead align="right">Valor actual</DataTableHead>
            <DataTableHead>Fuente</DataTableHead>
            <DataTableHead>Downside Capture · R² · Muestra</DataTableHead>
            <DataTableHead align="right">Caída est.</DataTableHead>
            <DataTableHead align="right">Pérdida est.</DataTableHead>
            <DataTableHead align="right">Peso</DataTableHead>
            <DataTableHead align="right">Acción</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {vehicles.length === 0 ? (
            <DataTableRow hoverable={false}>
              <DataTableCell colSpan={8} className="py-10 text-center">
                <p className="text-[13px] text-ink-secondary">
                  {hasActiveFilters
                    ? "Ningún vehículo coincide con los filtros seleccionados."
                    : "No hay vehículos activos con valor positivo en este escenario."}
                </p>
                {hasActiveFilters && (
                  <Button type="button" variant="secondary" size="sm" onClick={onResetFilters} className="mt-3">
                    Limpiar filtros
                  </Button>
                )}
              </DataTableCell>
            </DataTableRow>
          ) : (
            vehicles.map((vehicle) => (
              <SensitivityVehicleRow
                key={vehicle.vehicleId}
                vehicle={vehicle}
                catalogOptions={catalogOptions}
                onConfigureVehicle={onConfigureVehicle}
              />
            ))
          )}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
