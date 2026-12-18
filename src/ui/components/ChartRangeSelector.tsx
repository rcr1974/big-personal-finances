import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import { cn } from "@/ui/lib/utils";

const RANGE_OPTIONS: readonly { value: ChartRange; label: string }[] = [
  { value: "6m", label: "6M" },
  { value: "1y", label: "1A" },
  { value: "all", label: "Todo" },
];

export interface ChartRangeSelectorProps {
  value: ChartRange;
  onChange: (nextRange: ChartRange) => void;
  disabled?: boolean;
  className?: string;
}

export function ChartRangeSelector({
  value,
  onChange,
  disabled = false,
  className,
}: ChartRangeSelectorProps) {
  return (
    <div
      role="group"
      aria-label="Rango temporal de la gráfica"
      className={cn(
        "inline-flex items-center rounded-control border border-border bg-surface-subtle p-0.5",
        className,
      )}
    >
      {RANGE_OPTIONS.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            aria-pressed={isActive}
            onClick={() => {
              onChange(option.value);
            }}
            className={cn(
              "rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-soft",
              isActive
                ? "bg-surface text-ink-primary shadow-card"
                : "text-ink-secondary hover:text-ink-primary",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
