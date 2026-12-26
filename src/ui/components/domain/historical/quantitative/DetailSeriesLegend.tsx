export interface DetailSeriesLegendProps {
  readonly instrumentName: string;
  readonly benchmarkName: string | null;
  readonly showRegimeItems: boolean;
}

export function DetailSeriesLegend({
  instrumentName,
  benchmarkName,
  showRegimeItems,
}: DetailSeriesLegendProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-3.5 bg-action" />
        <span className="max-w-[140px] truncate">{instrumentName}</span>
      </span>
      {benchmarkName !== null && (
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 border-t-2 border-dashed border-brand" />
          <span className="max-w-[140px] truncate">{benchmarkName}</span>
        </span>
      )}
      {showRegimeItems && (
        <>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <span className="h-2.5 w-2.5 rounded-full border border-negative/30 bg-negative-soft" />
            Crisis
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <span className="h-2.5 w-2.5 rounded-full border border-warning/30 bg-warning-soft" />
            Recuperación
          </span>
        </>
      )}
    </div>
  );
}
