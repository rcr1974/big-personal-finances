import { Search } from "lucide-react";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { VehicleType } from "@/shared/contracts/enums.contract";
import {
  getSelectableCatalogOptions,
  getVehicleTypeShortLabel,
} from "@/shared/formatters";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Switch } from "@/ui/components/ui/switch";
import { cn } from "@/ui/lib/utils";

const ALL_INSTITUTIONS_VALUE = "__all__";

interface FilterPillOption {
  readonly value: VehicleType | "all";
  readonly label: string;
}

function buildVehicleFilterPills(
  catalogOptions: ListCatalogOptionsResponseDto | undefined,
  presentTypes: readonly VehicleType[] | undefined,
  selectedType: VehicleType | undefined,
): readonly FilterPillOption[] {
  const baseOptions = getSelectableCatalogOptions(
    "vehicle_type",
    catalogOptions?.vehicleTypes,
    selectedType,
  );
  const pills: FilterPillOption[] = [
    { value: "all", label: "Todos" },
    ...baseOptions.map((option) => ({
      value: option.value,
      label: option.shortLabel,
    })),
  ];

  const seen = new Set<string>(pills.map((pill) => pill.value));
  for (const presentKey of presentTypes ?? []) {
    if (!seen.has(presentKey)) {
      seen.add(presentKey);
      pills.push({
        value: presentKey,
        label: getVehicleTypeShortLabel(presentKey, catalogOptions),
      });
    }
  }

  return pills;
}

export interface PortfolioFiltersBarProps {
  searchInput: string;
  onSearchChange: (value: string) => void;
  selectedType: VehicleType | undefined;
  onTypeChange: (value: VehicleType | undefined) => void;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  presentVehicleTypes?: readonly VehicleType[] | undefined;
  selectedInstitution: string | undefined;
  onInstitutionChange: (value: string | undefined) => void;
  availableInstitutions: readonly string[];
  includeArchived: boolean;
  onIncludeArchivedChange: (checked: boolean) => void;
}

export function PortfolioFiltersBar({
  searchInput,
  onSearchChange,
  selectedType,
  onTypeChange,
  catalogOptions,
  presentVehicleTypes,
  selectedInstitution,
  onInstitutionChange,
  availableInstitutions,
  includeArchived,
  onIncludeArchivedChange,
}: PortfolioFiltersBarProps) {
  const filterPills = buildVehicleFilterPills(
    catalogOptions,
    presentVehicleTypes,
    selectedType,
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            type="search"
            value={searchInput}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Buscar por nombre o ISIN..."
            aria-label="Buscar por nombre o ISIN"
            className="pl-9"
          />
        </div>

        <div
          role="group"
          aria-label="Filtrar por tipo de vehículo"
          className="flex flex-wrap items-center gap-1.5"
        >
          {filterPills.map((pill) => {
            const isSelected =
              pill.value === "all"
                ? selectedType === undefined
                : selectedType === pill.value;

            return (
              <button
                key={pill.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  onTypeChange(pill.value === "all" ? undefined : pill.value);
                }}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30",
                  isSelected
                    ? "bg-brand text-white"
                    : "border border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                )}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-48">
          <Select
            value={selectedInstitution ?? ALL_INSTITUTIONS_VALUE}
            onValueChange={(value) => {
              onInstitutionChange(
                value === ALL_INSTITUTIONS_VALUE ? undefined : value,
              );
            }}
          >
            <SelectTrigger aria-label="Filtrar por entidad">
              <SelectValue placeholder="Todas las entidades" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_INSTITUTIONS_VALUE}>
                Todas las entidades
              </SelectItem>
              {availableInstitutions.map((institution) => (
                <SelectItem key={institution} value={institution}>
                  {institution}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2.5">
          <Switch
            id="show-archived-vehicles"
            checked={includeArchived}
            onCheckedChange={onIncludeArchivedChange}
            aria-label="Mostrar archivados"
          />
          <label
            htmlFor="show-archived-vehicles"
            className="cursor-pointer select-none text-[13px] text-ink-secondary"
          >
            Mostrar archivados
          </label>
        </div>
      </div>
    </div>
  );
}
