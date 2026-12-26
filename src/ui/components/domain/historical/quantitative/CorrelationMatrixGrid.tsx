import type {
  CorrelationCellDto,
  InstrumentQuantitativeRowDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import {
  buildCorrelationCellAriaLabel,
  type CorrelationTooltipCopy,
  formatCorrelationValue,
  getCorrelationCellVisual,
} from "@/ui/components/domain/historical/quantitative/correlation-heatmap.helpers";
import { cn } from "@/ui/lib/utils";

export interface CorrelationMatrixGridProps {
  readonly visibleRows: readonly InstrumentQuantitativeRowDto[];
  readonly cellLookup: ReadonlyMap<string, CorrelationCellDto>;
  readonly activeKey: string | null;
  readonly activeTooltip: CorrelationTooltipCopy | null;
  readonly onActivateCell: (key: string) => void;
}

export function CorrelationMatrixGrid({
  visibleRows,
  cellLookup,
  activeKey,
  activeTooltip,
  onActivateCell,
}: CorrelationMatrixGridProps) {
  return (
    <div className="space-y-3 p-6">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1.5 text-left">
          <thead>
            <tr className="text-[11px] font-medium text-ink-secondary">
              <th scope="col" className="min-w-[170px] pb-2 pr-3 font-medium">
                Instrumento
              </th>
              {visibleRows.map((col) => (
                <th
                  key={col.instrument.id}
                  scope="col"
                  className="min-w-[84px] max-w-[120px] pb-2 text-center font-medium"
                >
                  <span className="block truncate" title={col.instrument.name}>
                    {col.instrument.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.instrument.id}>
                <th
                  scope="row"
                  className="pr-3 text-[13px] font-medium text-ink-primary"
                >
                  <span
                    className="block max-w-[190px] truncate"
                    title={row.instrument.name}
                  >
                    {row.instrument.name}
                  </span>
                </th>
                {visibleRows.map((col) => {
                  const key = `${row.instrument.id}::${col.instrument.id}`;
                  const cell = cellLookup.get(key);
                  const isDiagonal = row.instrument.id === col.instrument.id;
                  const correlation = cell?.correlation ?? null;
                  const commonMonthsCount = cell?.commonMonthsCount ?? 0;
                  const isLowSample = cell?.isLowSample ?? false;
                  const visual = getCorrelationCellVisual(
                    correlation,
                    isDiagonal,
                  );

                  return (
                    <td key={key} className="p-0">
                      <button
                        type="button"
                        onMouseEnter={() => onActivateCell(key)}
                        onFocus={() => onActivateCell(key)}
                        onClick={() => onActivateCell(key)}
                        aria-label={buildCorrelationCellAriaLabel({
                          rowName: row.instrument.name,
                          colName: col.instrument.name,
                          correlation,
                          commonMonthsCount,
                          isLowSample,
                        })}
                        className={cn(
                          "flex h-10 w-full cursor-pointer items-center justify-center gap-0.5 rounded-control px-2 text-xs tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                          visual.cellClassName,
                          activeKey === key && "ring-2 ring-brand ring-offset-1",
                        )}
                      >
                        <span>{formatCorrelationValue(correlation)}</span>
                        {!isDiagonal && correlation !== null && isLowSample && (
                          <span aria-hidden="true" className="text-[10px]">
                            *
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {activeTooltip !== null && (
        <div
          role="status"
          aria-label="Detalle de correlación"
          className="rounded-control border border-border bg-surface-subtle/50 px-4 py-2.5 text-xs"
        >
          <p className="font-semibold text-ink-primary">{activeTooltip.title}</p>
          <p className="mt-0.5 text-ink-secondary tabular-nums">
            {activeTooltip.detail}
          </p>
          {activeTooltip.warning !== null && (
            <p className="mt-1 font-medium text-warning-text">
              {activeTooltip.warning}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
