import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  StressTestCrisisReplayResultDto,
  StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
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
import { CrisisVehicleRow } from "@/ui/features/stress-test/crisis/CrisisVehicleRow";
import { CrisisVehiclesTableFooter } from "@/ui/features/stress-test/crisis/CrisisVehiclesTableFooter";
import {
  countVehiclesByBucket,
  formatEpisodeWindow,
} from "@/ui/features/stress-test/crisis/crisis-replay.helpers";
import {
  SENSITIVITY_SORT_OPTIONS,
  type SensitivitySortKey,
  type StressBucketFilter,
  type StressSourceFilter,
} from "@/ui/features/stress-test/stress-test.helpers";

export interface CrisisVehiclesTableProps {
  readonly crisisReplay: StressTestCrisisReplayResultDto;
  readonly filteredVehicles: readonly StressTestVehicleImpactDto[];
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  readonly hasUnassignedVehicles: boolean;
  readonly bucketFilter: StressBucketFilter;
  readonly sourceFilter: StressSourceFilter;
  readonly sortBy: SensitivitySortKey;
  readonly excludedZeroValueVehiclesCount: number;
  readonly onBucketFilterChange: (filter: StressBucketFilter) => void;
  readonly onSourceFilterChange: (filter: StressSourceFilter) => void;
  readonly onSortByChange: (sortBy: SensitivitySortKey) => void;
  readonly onResetFilters: () => void;
  readonly onConfigureVehicle: (vehicle: StressTestVehicleImpactDto) => void;
}

export function CrisisVehiclesTable({
  crisisReplay,
  filteredVehicles,
  catalogOptions,
  hasUnassignedVehicles,
  bucketFilter,
  sourceFilter,
  sortBy,
  excludedZeroValueVehiclesCount,
  onBucketFilterChange,
  onSourceFilterChange,
  onSortByChange,
  onResetFilters,
  onConfigureVehicle,
}: CrisisVehiclesTableProps) {
  const { activeEpisode } = crisisReplay;
  const hasActiveFilters = bucketFilter !== "all" || sourceFilter !== "all";
  const bucketCounts = countVehiclesByBucket(crisisReplay.vehicles);
  const totalVehicles = crisisReplay.vehicles.length;
  const vehiclesLabel =
    totalVehicles === 1 ? "1 vehículo activo" : `${totalVehicles} vehículos activos`;

  return (
    <DataTableCard
      title={`Impacto vehículo a vehículo en ${activeEpisode.name}`}
      subtitle={`Detalle de cada vehículo en la ventana ${formatEpisodeWindow(activeEpisode.peakMonth, activeEpisode.troughMonth)} · ${vehiclesLabel}`}
      headerRight={
        <div className="flex items-center gap-2">
          <span className="text-xs text-ink-muted">Ordenado por:</span>
          <Select
            value={sortBy}
            onValueChange={(value) => onSortByChange(value as SensitivitySortKey)}
          >
            <SelectTrigger aria-label="Ordenar vehículos en crisis" className="h-8 w-44 text-xs">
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
        excludedZeroValueVehiclesCount > 0 ? (
          <p className="text-xs text-ink-muted">
            {excludedZeroValueVehiclesCount} vehículo(s) con valor 0,00 € excluidos del cálculo.
          </p>
        ) : undefined
      }
    >
      <SensitivityTableFilters
        hasUnassignedVehicles={hasUnassignedVehicles}
        bucketFilter={bucketFilter}
        sourceFilter={sourceFilter}
        bucketCounts={bucketCounts}
        onBucketFilterChange={onBucketFilterChange}
        onSourceFilterChange={onSourceFilterChange}
      />

      <DataTable aria-label={`Impacto vehículo a vehículo en ${activeEpisode.name}`}>
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Vehículo</DataTableHead>
            <DataTableHead align="right">Valor actual</DataTableHead>
            <DataTableHead>Fuente en este episodio</DataTableHead>
            <DataTableHead align="right">Caída</DataTableHead>
            <DataTableHead align="right">Pérdida estimada</DataTableHead>
            <DataTableHead align="right">Valor en el valle</DataTableHead>
            <DataTableHead align="right">Peso pérdida</DataTableHead>
            <DataTableHead align="right">Acción</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {filteredVehicles.length === 0 ? (
            <DataTableRow hoverable={false}>
              <DataTableCell colSpan={8} className="py-10 text-center">
                <p className="text-[13px] text-ink-secondary">
                  {hasActiveFilters
                    ? "Ningún vehículo coincide con los filtros seleccionados."
                    : "No hay vehículos activos con valor positivo en este episodio."}
                </p>
                {hasActiveFilters && (
                  <Button type="button" variant="secondary" size="sm" onClick={onResetFilters} className="mt-3">
                    Limpiar filtros
                  </Button>
                )}
              </DataTableCell>
            </DataTableRow>
          ) : (
            filteredVehicles.map((vehicle) => (
              <CrisisVehicleRow
                key={vehicle.vehicleId}
                vehicle={vehicle}
                catalogOptions={catalogOptions}
                onConfigureVehicle={onConfigureVehicle}
              />
            ))
          )}
        </DataTableBody>
        <CrisisVehiclesTableFooter crisisReplay={crisisReplay} />
      </DataTable>
    </DataTableCard>
  );
}
