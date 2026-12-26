import { Search, X } from "lucide-react";
import { type FormEvent, useId } from "react";
import type { HistoricalRangePreset } from "@/ui/components/domain/historical/historical-utils";
import {
  formatActiveRangeLabel,
  type HistoricalComparisonFiltersState,
} from "@/ui/components/domain/historical/useHistoricalComparisonFilters";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { Switch } from "@/ui/components/ui/switch";
import { cn } from "@/ui/lib/utils";

const RANGE_PRESET_OPTIONS = [
  { value: "5y", label: "5A" },
  { value: "10y", label: "10A" },
  { value: "all", label: "Todo" },
] as const;

interface CustomRangePopoverProps {
  readonly idPrefix: string;
  readonly isActive: boolean;
  readonly label: string;
  readonly open: boolean;
  readonly fromDraft: string;
  readonly toDraft: string;
  readonly error: string | null;
  readonly onOpenChange: (nextOpen: boolean) => void;
  readonly onFromDraftChange: (value: string) => void;
  readonly onToDraftChange: (value: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function CustomRangePopover({
  idPrefix,
  isActive,
  label,
  open,
  fromDraft,
  toDraft,
  error,
  onOpenChange,
  onFromDraftChange,
  onToDraftChange,
  onSubmit,
}: CustomRangePopoverProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-pressed={isActive}
          className={cn(
            "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
            isActive
              ? "bg-brand text-white shadow-card"
              : "text-ink-secondary hover:text-ink-primary",
          )}
        >
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-4">
        <form noValidate onSubmit={onSubmit} className="space-y-3">
          <p className="font-display text-sm font-semibold text-ink-primary">
            Rango personalizado
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor={`${idPrefix}from-year`}
                className="block text-xs font-medium text-ink-secondary"
              >
                Desde
              </label>
              <Input
                id={`${idPrefix}from-year`}
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={fromDraft}
                onChange={(event) => onFromDraftChange(event.target.value)}
                className="h-8 tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor={`${idPrefix}to-year`}
                className="block text-xs font-medium text-ink-secondary"
              >
                Hasta
              </label>
              <Input
                id={`${idPrefix}to-year`}
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={toDraft}
                onChange={(event) => onToDraftChange(event.target.value)}
                className="h-8 tabular-nums"
              />
            </div>
          </div>
          {error !== null && (
            <p role="alert" className="text-xs text-negative">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm">
              Aplicar
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

export interface HistoricalRangeToolbarRowProps {
  readonly filters: HistoricalComparisonFiltersState;
  readonly years: readonly number[];
  readonly commonYearsCount?: number | undefined;
  readonly rangeGroupAriaLabel: string;
  readonly customInputIdPrefix: string;
  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly searchWidthClassName?: string;
  readonly showCommonYearsToggle?: boolean | undefined;
}

export function HistoricalRangeToolbarRow({
  filters,
  years,
  commonYearsCount,
  rangeGroupAriaLabel,
  customInputIdPrefix,
  searchLabel,
  searchPlaceholder,
  searchWidthClassName = "w-64",
  showCommonYearsToggle = true,
}: HistoricalRangeToolbarRowProps) {
  const commonSwitchId = useId();
  const searchInputId = useId();

  const activeRangeLabel = formatActiveRangeLabel({
    rangePreset: filters.rangePreset,
    customRange: filters.customRange,
    years,
  });

  function handleDraftChange(field: "from" | "to", value: string) {
    if (field === "from") {
      filters.setCustomFromDraft(value);
    } else {
      filters.setCustomToDraft(value);
    }
    if (filters.customError !== null) {
      filters.setCustomError(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div
        role="group"
        aria-label={rangeGroupAriaLabel}
        className="inline-flex flex-wrap items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
      >
        {RANGE_PRESET_OPTIONS.map((option) => {
          const active = filters.rangePreset === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() =>
                filters.setRangePreset(option.value as HistoricalRangePreset)
              }
              className={cn(
                "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                active
                  ? "bg-brand text-white shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              {option.label}
            </button>
          );
        })}

        <CustomRangePopover
          idPrefix={customInputIdPrefix}
          isActive={filters.rangePreset === "custom"}
          label={activeRangeLabel}
          open={filters.customPopoverOpen}
          fromDraft={filters.customFromDraft}
          toDraft={filters.customToDraft}
          error={filters.customError}
          onOpenChange={(nextOpen) =>
            filters.handleOpenCustomPopover(nextOpen, years)
          }
          onFromDraftChange={(value) => handleDraftChange("from", value)}
          onToDraftChange={(value) => handleDraftChange("to", value)}
          onSubmit={filters.handleApplyCustomRange}
        />
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className={cn("relative max-w-full", searchWidthClassName)}>
          <label htmlFor={searchInputId} className="sr-only">
            {searchLabel}
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
          />
          <Input
            id={searchInputId}
            type="search"
            value={filters.searchQuery}
            onChange={(event) => filters.setSearchQuery(event.target.value)}
            placeholder={searchPlaceholder}
            className="h-8 pl-8 pr-8 text-xs"
          />
          {filters.searchQuery.length > 0 && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => filters.setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-ink-muted hover:text-ink-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {showCommonYearsToggle && (
          <div className="flex items-center gap-2.5">
            <Switch
              id={commonSwitchId}
              checked={filters.onlyCommonYears}
              onCheckedChange={filters.setOnlyCommonYears}
            />
            <label
              htmlFor={commonSwitchId}
              className="cursor-pointer select-none text-xs font-medium text-ink-secondary"
            >
              Métricas solo en años comunes
              {filters.onlyCommonYears && commonYearsCount !== undefined && (
                <span className="ml-1.5 text-ink-muted tabular-nums">
                  ({commonYearsCount})
                </span>
              )}
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
