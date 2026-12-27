import { cn } from "@/ui/lib/utils";

export type HistoricalComparisonTab =
  | "annual"
  | "risk_benchmark"
  | "correlation_rolling"
  | "xray_overlap";

const VIEW_TABS: readonly {
  readonly id: HistoricalComparisonTab;
  readonly label: string;
}[] = [
  { id: "annual", label: "Resumen anual" },
  { id: "risk_benchmark", label: "Riesgo y Benchmark" },
  { id: "correlation_rolling", label: "Correlación y Rolling" },
  { id: "xray_overlap", label: "Solapamiento (X-Ray)" },
];

export interface HistoricalComparisonViewTabsProps {
  readonly activeTab: HistoricalComparisonTab;
  readonly onChangeTab: (tab: HistoricalComparisonTab) => void;
  readonly className?: string | undefined;
}

export function HistoricalComparisonViewTabs({
  activeTab,
  onChangeTab,
  className,
}: HistoricalComparisonViewTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Vistas del comparador histórico"
      className={cn(
        "inline-flex flex-wrap items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5",
        className,
      )}
    >
      {VIEW_TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChangeTab(tab.id)}
            className={cn(
              "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
              isActive
                ? "bg-brand-soft font-semibold text-brand shadow-card"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
