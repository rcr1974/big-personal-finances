import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  BUCKET_ORDER_KEYS,
  STRESS_BUCKET_SHORT_LABELS,
  type StressBucketFilter,
  type StressSourceFilter,
} from "@/ui/features/stress-test/stress-test.helpers";
import { cn } from "@/ui/lib/utils";

export interface SensitivityTableFiltersProps {
  readonly hasUnassignedVehicles: boolean;
  readonly bucketFilter: StressBucketFilter;
  readonly sourceFilter: StressSourceFilter;
  readonly bucketCounts?:
    | Readonly<Partial<Record<StressBucketFilter, number>>>
    | undefined;
  readonly onBucketFilterChange: (filter: StressBucketFilter) => void;
  readonly onSourceFilterChange: (filter: StressSourceFilter) => void;
}

export function SensitivityTableFilters({
  hasUnassignedVehicles,
  bucketFilter,
  sourceFilter,
  bucketCounts,
  onBucketFilterChange,
  onSourceFilterChange,
}: SensitivityTableFiltersProps) {
  const bucketPills: {
    readonly value: StressBucketFilter;
    readonly label: string;
  }[] = [
    { value: "all", label: "Todos" },
    ...BUCKET_ORDER_KEYS.map((key) => ({
      value: key as StressBucketFilter,
      label: STRESS_BUCKET_SHORT_LABELS[key],
    })),
    ...(hasUnassignedVehicles
      ? [{ value: "unassigned" as const, label: "Sin asignar" }]
      : []),
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-3">
      <div
        role="group"
        aria-label="Filtrar vehículos por cubo"
        className="flex flex-wrap items-center gap-1.5"
      >
        {bucketPills.map((pill) => {
          const active = bucketFilter === pill.value;
          const count = bucketCounts?.[pill.value];
          const pillLabel =
            count !== undefined ? `${pill.label} (${count})` : pill.label;
          return (
            <button
              key={pill.value}
              type="button"
              aria-pressed={active}
              onClick={() => onBucketFilterChange(pill.value)}
              className={cn(
                "cursor-pointer rounded-control px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                active
                  ? "bg-brand-soft text-brand"
                  : "bg-surface-subtle/60 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
              )}
            >
              {pillLabel}
            </button>
          );
        })}
      </div>

      <Select
        value={sourceFilter}
        onValueChange={(value) =>
          onSourceFilterChange(value as StressSourceFilter)
        }
      >
        <SelectTrigger
          aria-label="Filtrar por origen"
          className="h-8 w-44 text-xs"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos los orígenes</SelectItem>
          <SelectItem value="real_data">Dato real</SelectItem>
          <SelectItem value="category_proxy">Proxy de categoría</SelectItem>
          <SelectItem value="manual_override">Manual</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
