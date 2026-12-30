import type {
  MarketFundBondMetrics,
  MarketFundEquityMetrics,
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
import { MarketFundBondCreditCard } from "@/ui/components/domain/market-sheet/MarketFundBondCreditCard";
import {
  buildEquityMetricRows,
  hasAnyBondMetrics,
} from "@/ui/components/domain/market-sheet/market-sheet-tables.helpers";
import { cn } from "@/ui/lib/utils";

export interface MarketFundValuationAndBondsSectionProps {
  readonly equityMetrics: MarketFundEquityMetrics | null;
  readonly bondMetrics: MarketFundBondMetrics | null;
  readonly currency: string | null;
}

export function MarketFundValuationAndBondsSection({
  equityMetrics,
  bondMetrics,
  currency,
}: MarketFundValuationAndBondsSectionProps) {
  const equityRows =
    equityMetrics !== null
      ? buildEquityMetricRows(equityMetrics, currency)
      : [];
  const hasEquity = equityRows.length > 0;
  const hasBonds = hasAnyBondMetrics(bondMetrics);

  if (!hasEquity && !hasBonds) {
    return null;
  }

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-6",
        hasEquity && hasBonds && "lg:grid-cols-2",
      )}
    >
      {hasEquity && (
        <DataTableCard
          title="Valoración y múltiplos de renta variable"
          subtitle="Fundamentales agregados del fondo frente a su categoría"
        >
          <DataTable>
            <DataTableHeader>
              <tr>
                <DataTableHead>Métrica</DataTableHead>
                <DataTableHead align="right">Fondo</DataTableHead>
                <DataTableHead align="right">Categoría</DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              {equityRows.map((row) => (
                <DataTableRow key={row.key}>
                  <DataTableCell className="py-3 text-[13px] font-medium text-ink-primary">
                    {row.label}
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="py-3 text-[13px] font-semibold tabular-nums text-ink-primary"
                  >
                    {row.fundValue}
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="py-3 text-[13px] tabular-nums text-ink-secondary"
                  >
                    {row.categoryValue}
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        </DataTableCard>
      )}

      {hasBonds && <MarketFundBondCreditCard bondMetrics={bondMetrics} />}
    </div>
  );
}
