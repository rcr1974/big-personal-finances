import { useState } from "react";
import type {
  MarketFundRiskStat,
  MarketSheetRiskPeriod,
} from "@/shared/contracts/market-fund-sheet.contract";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { buildRiskStatRows } from "@/ui/components/domain/market-sheet/market-sheet-tables.helpers";
import { cn } from "@/ui/lib/utils";

export interface MarketFundRiskStatsCardProps {
  readonly riskStats: readonly MarketFundRiskStat[];
}

const PERIOD_LABELS: Readonly<Record<MarketSheetRiskPeriod, string>> = {
  "3y": "3A",
  "5y": "5A",
  "10y": "10A",
};

export function MarketFundRiskStatsCard({
  riskStats,
}: MarketFundRiskStatsCardProps) {
  const [selectedPeriod, setSelectedPeriod] = useState<MarketSheetRiskPeriod>(
    () => riskStats[0]?.period ?? "3y",
  );

  const activeStat =
    riskStats.find((item) => item.period === selectedPeriod) ?? riskStats[0];

  if (activeStat === undefined) {
    return null;
  }

  const rows = buildRiskStatRows(activeStat);

  const periodToggle = (
    <div
      role="group"
      aria-label="Periodo de métricas de riesgo"
      className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
    >
      {riskStats.map((stat) => (
        <button
          key={stat.period}
          type="button"
          aria-pressed={activeStat.period === stat.period}
          onClick={() => setSelectedPeriod(stat.period)}
          className={cn(
            "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
            activeStat.period === stat.period
              ? "bg-brand text-white shadow-card"
              : "text-ink-secondary hover:text-ink-primary",
          )}
        >
          {PERIOD_LABELS[stat.period]}
        </button>
      ))}
    </div>
  );

  return (
    <DataTableCard
      title="Riesgo oficial frente a categoría"
      subtitle="Estadísticos publicados por Yahoo Finance / Morningstar"
      headerRight={periodToggle}
    >
      <DataTable>
        <DataTableHeader>
          <tr>
            <DataTableHead>Indicador</DataTableHead>
            <DataTableHead align="right">Fondo</DataTableHead>
            <DataTableHead align="right">Categoría</DataTableHead>
          </tr>
        </DataTableHeader>
        <DataTableBody>
          {rows.map((row) => (
            <DataTableRow key={row.label}>
              <DataTableCell className="py-3 text-[13px] font-medium text-ink-primary">
                {row.label}
              </DataTableCell>
              <DataTableCell
                align="right"
                className="py-3 text-[13px] font-semibold tabular-nums text-ink-primary"
              >
                {row.fund}
              </DataTableCell>
              <DataTableCell
                align="right"
                className="py-3 text-[13px] tabular-nums text-ink-secondary"
              >
                {row.category}
              </DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
