import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";
import type { AnnualDividendRowDto } from "@/shared/contracts/dividends.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { formatDividendCurrencyAmount } from "@/ui/components/domain/historical/dividends/dividends-formatters";
import {
  formatIsoDateShortEs,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";

export interface DividendsAnnualTableProps {
  readonly annualRows: readonly AnnualDividendRowDto[];
  readonly currency: string | null;
}

export function DividendsAnnualTable({
  annualRows,
  currency,
}: DividendsAnnualTableProps) {
  const [expandedYears, setExpandedYears] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  const orderedRows = [...annualRows].sort((a, b) => b.year - a.year);

  function toggleYear(year: number) {
    setExpandedYears((previous) => {
      const next = new Set(previous);
      if (next.has(year)) {
        next.delete(year);
      } else {
        next.add(year);
      }
      return next;
    });
  }

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Resumen anual de dividendos
        </h2>
        {orderedRows.length > 0 && (
          <span className="text-xs text-ink-muted">
            Pulsa un año para ver pagos
          </span>
        )}
      </div>

      {orderedRows.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-6 text-[13px] text-ink-secondary">
          No hay pagos de dividendos registrados en el período consultado.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                <th scope="col" className="pb-2.5 pr-3 font-semibold">
                  Año
                </th>
                <th scope="col" className="pb-2.5 px-3 text-right font-semibold">
                  Nº pagos
                </th>
                <th scope="col" className="pb-2.5 px-3 text-right font-semibold">
                  Total / participación
                </th>
                <th scope="col" className="pb-2.5 pl-3 text-right font-semibold">
                  Var. interanual
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orderedRows.map((row) => {
                const isExpanded = expandedYears.has(row.year);
                return (
                  <Fragment key={row.year}>
                    <tr className="transition-colors hover:bg-surface-hover/50">
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleYear(row.year)}
                          className="inline-flex cursor-pointer items-center gap-2 text-left font-medium text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-ink-muted" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-ink-muted" />
                          )}
                          <span className="tabular-nums">{row.year}</span>
                          {row.isCurrentPartialYear && (
                            <Badge variant="brand">En curso</Badge>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right text-ink-secondary tabular-nums">
                        {row.paymentsCount}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink-primary tabular-nums">
                        {formatDividendCurrencyAmount(
                          row.totalAmountText,
                          currency,
                        )}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-semibold tabular-nums ${getReturnToneClass(row.yoyChangeBps)}`}
                      >
                        {formatBpsToPercent(row.yoyChangeBps, {
                          showSign: true,
                        })}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-canvas/50">
                        <td colSpan={4} className="px-4 py-3">
                          <div className="rounded-control border border-border bg-surface p-3">
                            <ul className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
                              {row.payments.map((payment, index) => (
                                <li
                                  key={`${payment.date}-${payment.amount}-${index}`}
                                  className="flex items-center justify-between gap-4 text-[13px]"
                                >
                                  <span className="text-ink-secondary tabular-nums">
                                    {formatIsoDateShortEs(payment.date)}
                                  </span>
                                  <span className="font-semibold text-ink-primary tabular-nums">
                                    {formatDividendCurrencyAmount(
                                      payment.amount,
                                      currency,
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
