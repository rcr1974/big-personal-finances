import type {
  MarketFundPerformanceOverview,
  MarketFundRiskStat,
  MarketFundTrailingReturns,
} from "@/shared/contracts/market-fund-sheet.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { getReturnToneClass } from "@/ui/components/domain/historical/historical-utils";
import { MarketFundRiskStatsCard } from "@/ui/components/domain/market-sheet/MarketFundRiskStatsCard";
import { formatRankQuartile } from "@/ui/components/domain/market-sheet/market-sheet-formatters";
import {
  buildPerformanceOverviewTiles,
  buildTrailingReturnRows,
} from "@/ui/components/domain/market-sheet/market-sheet-tables.helpers";
import { cn } from "@/ui/lib/utils";

export interface MarketFundPerformanceRiskSectionProps {
  readonly trailingReturns: MarketFundTrailingReturns | null;
  readonly performanceOverview: MarketFundPerformanceOverview | null;
  readonly riskStats: readonly MarketFundRiskStat[];
}

export function MarketFundPerformanceRiskSection({
  trailingReturns,
  performanceOverview,
  riskStats,
}: MarketFundPerformanceRiskSectionProps) {
  const trailingRows =
    trailingReturns !== null ? buildTrailingReturnRows(trailingReturns) : [];
  const overviewTiles =
    performanceOverview !== null
      ? buildPerformanceOverviewTiles(performanceOverview)
      : [];
  const hasTrailing = trailingRows.length > 0;
  const hasRisk = riskStats.length > 0;

  if (!hasTrailing && overviewTiles.length === 0 && !hasRisk) {
    return null;
  }

  return (
    <div className="space-y-6">
      {overviewTiles.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {overviewTiles.map((tile) => (
            <div
              key={tile.label}
              className="rounded-card border border-border bg-surface px-4 py-3.5 shadow-card"
            >
              <p className="text-xs font-medium text-ink-secondary">
                {tile.label}
              </p>
              <p
                className={cn(
                  "mt-1.5 font-display text-lg font-bold tracking-tight tabular-nums",
                  tile.tone,
                )}
              >
                {tile.value}
              </p>
            </div>
          ))}
        </div>
      )}

      <div
        className={cn(
          "grid grid-cols-1 gap-6",
          hasTrailing && hasRisk && "lg:grid-cols-2",
        )}
      >
        {hasTrailing && (
          <DataTableCard
            title="Rentabilidad acumulada y anualizada"
            subtitle="Fondo frente a la media de su categoría (cuartil Q1 = top 25%)"
          >
            <DataTable>
              <DataTableHeader>
                <tr>
                  <DataTableHead>Periodo</DataTableHead>
                  <DataTableHead align="right">Fondo</DataTableHead>
                  <DataTableHead align="right">Categoría</DataTableHead>
                  <DataTableHead align="right">Posición</DataTableHead>
                </tr>
              </DataTableHeader>
              <DataTableBody>
                {trailingRows.map((row) => (
                  <DataTableRow key={row.key}>
                    <DataTableCell className="py-3 text-[13px] font-medium text-ink-primary">
                      {row.label}
                    </DataTableCell>
                    <DataTableCell
                      align="right"
                      className={cn(
                        "py-3 text-[13px] font-semibold tabular-nums",
                        getReturnToneClass(row.fundBps),
                      )}
                    >
                      {formatBpsToPercent(row.fundBps, { showSign: true })}
                    </DataTableCell>
                    <DataTableCell
                      align="right"
                      className={cn(
                        "py-3 text-[13px] tabular-nums",
                        getReturnToneClass(row.categoryBps),
                      )}
                    >
                      {formatBpsToPercent(row.categoryBps, { showSign: true })}
                    </DataTableCell>
                    <DataTableCell
                      align="right"
                      className="py-3 text-xs tabular-nums text-ink-secondary"
                    >
                      {formatRankQuartile(row.rank)}
                    </DataTableCell>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </DataTableCard>
        )}

        {hasRisk && <MarketFundRiskStatsCard riskStats={riskStats} />}
      </div>
    </div>
  );
}
