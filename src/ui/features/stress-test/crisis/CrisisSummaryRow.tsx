import { Pencil, Trash2 } from "lucide-react";
import type { StressTestEpisodeSummaryRowDto } from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import { DataTableCell, DataTableRow } from "@/ui/components/DataTableCard";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { formatEpisodeWindow } from "@/ui/features/stress-test/crisis/crisis-replay.helpers";
import { cn } from "@/ui/lib/utils";

export interface CrisisSummaryRowProps {
  readonly row: StressTestEpisodeSummaryRowDto;
  readonly isActive: boolean;
  readonly onSelectCrisis: (episodeId: string) => void;
  readonly onEditCustomCrisis: (episodeId: string) => void;
  readonly onRequestDelete: (row: StressTestEpisodeSummaryRowDto) => void;
}

export function CrisisSummaryRow({
  row,
  isActive,
  onSelectCrisis,
  onEditCustomCrisis,
  onRequestDelete,
}: CrisisSummaryRowProps) {
  const impactClass =
    row.portfolioDrawdownBps < 0
      ? "text-negative"
      : row.portfolioDrawdownBps > 0
        ? "text-positive-text"
        : "text-ink-secondary";

  return (
    <DataTableRow
      onClick={() => onSelectCrisis(row.episodeId)}
      className={cn("cursor-pointer", isActive && "bg-brand-soft/45")}
    >
      <DataTableCell className="py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onSelectCrisis(row.episodeId);
            }}
            className="cursor-pointer text-left text-[13px] font-medium text-ink-primary hover:text-brand focus-visible:outline-none focus-visible:underline"
          >
            {row.name}
          </button>
          {!row.isSystem && <Badge variant="brand">Pers.</Badge>}
        </div>
      </DataTableCell>
      <DataTableCell className="whitespace-nowrap py-3 text-xs text-ink-secondary tabular-nums">
        {formatEpisodeWindow(row.peakMonth, row.troughMonth, "–")}
      </DataTableCell>
      <DataTableCell align="right" className={cn("py-3 font-semibold tabular-nums", impactClass)}>
        {formatBpsToPercent(row.portfolioDrawdownBps, {
          decimals: 1,
          showSign: row.portfolioDrawdownBps > 0,
        })}
      </DataTableCell>
      <DataTableCell align="right" className={cn("whitespace-nowrap py-3 font-semibold tabular-nums", impactClass)}>
        {formatCentsToEur(row.portfolioImpactCents, {
          showSign: row.portfolioImpactCents > 0,
        })}
      </DataTableCell>
      <DataTableCell align="right" className="py-3 text-xs text-ink-secondary tabular-nums">
        {formatBpsToPercent(row.msciWorldDrawdownBps, { decimals: 1 })}
      </DataTableCell>
      <DataTableCell align="right" className="py-3 text-xs text-ink-secondary tabular-nums">
        {formatBpsToPercent(row.balanced6040DrawdownBps, { decimals: 1 })}
      </DataTableCell>
      <DataTableCell align="right" className="whitespace-nowrap py-3 text-xs text-ink-secondary tabular-nums">
        ~{row.recoveryMonths} m
      </DataTableCell>
      <DataTableCell align="right" className="py-3">
        {!row.isSystem ? (
          <div className="inline-flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label={`Editar episodio ${row.name}`}
              onClick={(event) => {
                event.stopPropagation();
                onEditCustomCrisis(row.episodeId);
              }}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Eliminar episodio ${row.name}`}
              className="h-7 w-7 text-ink-secondary hover:text-negative"
              onClick={(event) => {
                event.stopPropagation();
                onRequestDelete(row);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <span className="text-xs text-ink-muted">—</span>
        )}
      </DataTableCell>
    </DataTableRow>
  );
}
