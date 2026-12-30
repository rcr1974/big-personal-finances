import { RotateCcw } from "lucide-react";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  InstrumentType,
  WatchlistPortfolioFilter,
} from "@/shared/contracts/enums.contract";
import {
  getSelectableCatalogOptions,
  getVehicleTypeShortLabel,
  INDEX_INSTRUMENT_OPTION,
} from "@/shared/formatters";
import { cn } from "@/ui/lib/utils";

interface TypeFilterPill {
  readonly value: InstrumentType | "all";
  readonly label: string;
}

function buildWatchlistTypeFilterPills(
  catalogOptions: ListCatalogOptionsResponseDto | undefined,
  selectedType: InstrumentType | undefined,
): readonly TypeFilterPill[] {
  const vehicleOptions = getSelectableCatalogOptions(
    "vehicle_type",
    catalogOptions?.vehicleTypes,
    selectedType === INDEX_INSTRUMENT_OPTION.value ? undefined : selectedType,
  );

  return [
    { value: "all", label: "Todos" },
    ...vehicleOptions.map((option) => ({
      value: option.value,
      label: option.shortLabel,
    })),
    {
      value: INDEX_INSTRUMENT_OPTION.value,
      label: getVehicleTypeShortLabel(
        INDEX_INSTRUMENT_OPTION.value,
        catalogOptions,
      ),
    },
  ];
}

const PORTFOLIO_FILTER_OPTIONS: readonly {
  readonly value: WatchlistPortfolioFilter;
  readonly label: string;
}[] = [
  { value: "all", label: "Todos" },
  { value: "in_portfolio", label: "En cartera" },
  { value: "not_in_portfolio", label: "Solo seguimiento" },
];

export interface WatchlistCatalogFiltersRowProps {
  readonly selectedType: InstrumentType | undefined;
  readonly onSelectType: (type: InstrumentType | undefined) => void;
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  readonly availableTags: readonly string[];
  readonly selectedTag: string | undefined;
  readonly onToggleTag: (tag: string) => void;
  readonly portfolioFilter: WatchlistPortfolioFilter;
  readonly onSelectPortfolioFilter: (filter: WatchlistPortfolioFilter) => void;
  readonly hasAnyFilter: boolean;
  readonly onClearAllFilters: () => void;
}

export function WatchlistCatalogFiltersRow({
  selectedType,
  onSelectType,
  catalogOptions,
  availableTags,
  selectedTag,
  onToggleTag,
  portfolioFilter,
  onSelectPortfolioFilter,
  hasAnyFilter,
  onClearAllFilters,
}: WatchlistCatalogFiltersRowProps) {
  const typeFilterPills = buildWatchlistTypeFilterPills(
    catalogOptions,
    selectedType,
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Filtrar por tipo de instrumento"
          className="flex flex-wrap items-center gap-1.5"
        >
          {typeFilterPills.map((pill) => {
            const isActive =
              pill.value === "all"
                ? selectedType === undefined
                : selectedType === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                aria-pressed={isActive}
                onClick={() =>
                  onSelectType(pill.value === "all" ? undefined : pill.value)
                }
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                  isActive
                    ? "bg-brand text-white"
                    : "bg-surface-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                )}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {availableTags.length > 0 && (
          <>
            <span
              aria-hidden="true"
              className="hidden h-4 w-px bg-border sm:inline-block"
            />
            <div
              role="group"
              aria-label="Filtrar por etiqueta personal"
              className="flex flex-wrap items-center gap-1.5"
            >
              {availableTags.map((tag) => {
                const isActive = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onToggleTag(tag)}
                    className={cn(
                      "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                      isActive
                        ? "border-brand/30 bg-brand-soft text-brand"
                        : "border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink-primary",
                    )}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Filtrar por presencia en Cartera"
          className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
        >
          {PORTFOLIO_FILTER_OPTIONS.map((option) => {
            const isActive = portfolioFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectPortfolioFilter(option.value)}
                className={cn(
                  "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                  isActive
                    ? "bg-surface text-ink-primary shadow-card"
                    : "text-ink-secondary hover:text-ink-primary",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {hasAnyFilter && (
          <button
            type="button"
            onClick={onClearAllFilters}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-ink-muted transition-colors hover:text-ink-primary"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Limpiar filtros</span>
          </button>
        )}
      </div>
    </div>
  );
}
