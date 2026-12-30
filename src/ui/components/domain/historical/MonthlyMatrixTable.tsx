import { CalendarDays, Pencil } from "lucide-react";
import { useState } from "react";
import type { InstrumentDetailYearRowDto } from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent, formatDecimalPrice } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import {
  getAnnualOriginSubtitle,
  getReturnToneClass,
  MONTH_SHORT_LABELS,
} from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

type MatrixDisplayMode = "return" | "price";

export interface MonthlyMatrixTableProps {
  yearRows: readonly InstrumentDetailYearRowDto[];
  isLoading: boolean;
  onEditYear?: ((year: number) => void) | undefined;
  onImportCsv?: () => void;
  subtitle?: string | undefined;
  emptyTitle?: string | undefined;
  emptyDescription?: string | undefined;
}

export function MonthlyMatrixTable({
  yearRows,
  isLoading,
  onEditYear,
  onImportCsv,
  subtitle = "El dato anual explícito prevalece sobre el compuesto de 12 meses · Datos ausentes mostrados como N/D",
  emptyTitle = "Aún no hay históricos registrados para este instrumento",
  emptyDescription = "Importa un archivo CSV o introduce datos anuales y mensuales manualmente para construir la matriz.",
}: MonthlyMatrixTableProps) {
  const [displayMode, setDisplayMode] = useState<MatrixDisplayMode>("return");

  const modeToggle = (
    <div
      role="group"
      aria-label="Modo de visualización de la matriz mensual"
      className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
    >
      <button
        type="button"
        aria-pressed={displayMode === "return"}
        onClick={() => setDisplayMode("return")}
        className={cn(
          "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
          displayMode === "return"
            ? "bg-brand text-white shadow-card"
            : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        Mostrar % var.
      </button>
      <button
        type="button"
        aria-pressed={displayMode === "price"}
        onClick={() => setDisplayMode("price")}
        className={cn(
          "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
          displayMode === "price"
            ? "bg-brand text-white shadow-card"
            : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        Mostrar Último
      </button>
    </div>
  );

  return (
    <DataTableCard
      title="Matriz mensual por año"
      subtitle={subtitle}
      headerRight={modeToggle}
      isLoading={isLoading}
      skeletonRows={4}
      skeletonColumns={8}
      isEmpty={!isLoading && yearRows.length === 0}
      emptyState={
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title={emptyTitle}
          description={emptyDescription}
          {...(onImportCsv !== undefined
            ? {
                action: {
                  label: "Importar CSV",
                  onClick: onImportCsv,
                },
              }
            : {})}
        />
      }
    >
      <DataTable>
        <DataTableHeader>
          <tr>
            <DataTableHead className="sticky left-0 z-20 min-w-[76px] bg-surface-subtle shadow-[1px_0_0_var(--color-border)]">
              Año
            </DataTableHead>
            {MONTH_SHORT_LABELS.map((monthLabel) => (
              <DataTableHead
                key={monthLabel}
                align="right"
                className="px-2.5"
              >
                {monthLabel}
              </DataTableHead>
            ))}
            <DataTableHead
              align="right"
              className="min-w-[110px] border-l border-border bg-surface-subtle/70 px-3"
            >
              Anual
            </DataTableHead>
            {onEditYear !== undefined && (
              <DataTableHead align="right" className="w-[52px] px-2">
                <span className="sr-only">Acciones</span>
              </DataTableHead>
            )}
          </tr>
        </DataTableHeader>

        <DataTableBody>
          {yearRows.map((row) => {
            const originSubtitle = getAnnualOriginSubtitle(row);
            return (
              <DataTableRow key={row.year} className="group">
                <DataTableCell className="sticky left-0 z-10 min-w-[76px] bg-surface py-3.5 font-semibold tabular-nums text-ink-primary shadow-[1px_0_0_var(--color-border)] transition-colors duration-150 group-hover:bg-surface-hover">
                  {row.year}
                </DataTableCell>

                {row.months.map((cell) => {
                  const isReturnMode = displayMode === "return";
                  const text = isReturnMode
                    ? formatBpsToPercent(cell.effectiveReturnBps, {
                        showSign: true,
                      })
                    : formatDecimalPrice(cell.closePrice);

                  const toneClass = isReturnMode
                    ? getReturnToneClass(cell.effectiveReturnBps)
                    : cell.closePrice !== null
                      ? "text-ink-primary"
                      : "text-ink-muted";

                  const cellTitle =
                    isReturnMode && cell.returnOrigin === "derived_from_price"
                      ? "Derivado del precio de cierre (Último)"
                      : undefined;

                  return (
                    <DataTableCell
                      key={cell.yearMonth}
                      align="right"
                      title={cellTitle}
                      className={cn(
                        "whitespace-nowrap px-2.5 py-3.5 text-[13px] font-medium tabular-nums",
                        toneClass,
                      )}
                    >
                      {text}
                    </DataTableCell>
                  );
                })}

                <DataTableCell
                  align="right"
                  className="whitespace-nowrap border-l border-border bg-surface-subtle/20 px-3 py-2.5"
                >
                  <div className="flex flex-col items-end">
                    <span
                      className={cn(
                        "text-[13px] font-semibold tabular-nums",
                        getReturnToneClass(row.effectiveAnnualReturnBps),
                      )}
                    >
                      {formatBpsToPercent(row.effectiveAnnualReturnBps, {
                        showSign: true,
                      })}
                    </span>
                    <span className="text-[11px] font-normal text-ink-muted tabular-nums">
                      {originSubtitle}
                    </span>
                  </div>
                </DataTableCell>

                {onEditYear !== undefined && (
                  <DataTableCell
                    align="right"
                    className="whitespace-nowrap px-2 py-2"
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                      aria-label={`Editar mensuales de ${row.year}`}
                      title={`Editar mensuales de ${row.year}`}
                      onClick={() => onEditYear(row.year)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </DataTableCell>
                )}
              </DataTableRow>
            );
          })}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
