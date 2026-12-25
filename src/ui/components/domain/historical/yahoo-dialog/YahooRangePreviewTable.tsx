import { AlertTriangle, Search } from "lucide-react";
import type {
  PreviewYahooRangeResponseDto,
  YahooRangePreviewRowDto,
} from "@/shared/contracts/market-data.contract";
import {
  formatBpsToPercent,
  formatDecimalPrice,
  formatYearMonthLong,
} from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import {
  formatIsoDateShortEs,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import {
  COMPACT_MODAL_TABLE_CLASS,
  formatExistingDbValue,
  STICKY_TABLE_HEADER_CLASS,
} from "@/ui/components/domain/historical/yahoo-dialog/yahoo-dialog.helpers";
import { Badge } from "@/ui/components/ui/badge";
import { cn } from "@/ui/lib/utils";

function RangeStatusBadge({
  row,
  isSelected,
}: {
  readonly row: YahooRangePreviewRowDto;
  readonly isSelected: boolean;
}) {
  switch (row.status) {
    case "new":
      return <Badge variant="positive">Nuevo</Badge>;
    case "conflict":
      return (
        <Badge variant="warning">
          {isSelected ? "Sobrescribirá" : "Conflicto"}
        </Badge>
      );
    case "no_data":
      return (
        <Badge variant="neutral" title={row.message ?? undefined}>
          Sin datos
        </Badge>
      );
    case "error":
      return (
        <Badge variant="negative" title={row.message ?? undefined}>
          Error
        </Badge>
      );
  }
}

function RangePreviewSummaryHeader({
  preview,
  isBusy,
  onSelectOnlyNew,
  onSelectAll,
  onClearSelection,
}: {
  readonly preview: PreviewYahooRangeResponseDto;
  readonly isBusy: boolean;
  readonly onSelectOnlyNew: () => void;
  readonly onSelectAll: () => void;
  readonly onClearSelection: () => void;
}) {
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-ink-primary">
            {preview.meta.symbol}
            {preview.meta.shortName !== null
              ? ` · ${preview.meta.shortName}`
              : ""}
            {preview.meta.exchangeName !== null
              ? ` (${preview.meta.exchangeName})`
              : ""}
          </span>
          <Badge variant={preview.meta.isNonEurCurrency ? "warning" : "neutral"}>
            Divisa: {preview.meta.currency ?? "N/D"}
          </Badge>
        </div>
        <span className="text-ink-muted">
          Precio: Cierre ajustado (Adj Close · último día hábil{" "}
          {preview.granularity === "monthly" ? "del mes" : "del año"})
        </span>
      </div>

      {preview.warnings.length > 0 && (
        <div
          role="status"
          className="flex shrink-0 items-start gap-2.5 rounded-control border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs text-warning-ink"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
          />
          <div className="space-y-1">
            {preview.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </div>
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="positive" className="tabular-nums">
            {preview.newCount} {preview.newCount === 1 ? "nuevo" : "nuevos"}
          </Badge>
          {preview.conflictCount > 0 && (
            <Badge variant="warning" className="tabular-nums">
              {preview.conflictCount}{" "}
              {preview.conflictCount === 1 ? "conflicto" : "conflictos"}
            </Badge>
          )}
          {preview.partialCount > 0 && (
            <Badge variant="neutral" className="tabular-nums">
              {preview.partialCount}{" "}
              {preview.granularity === "monthly"
                ? preview.partialCount === 1
                  ? "mes en curso"
                  : "meses en curso"
                : "año en curso"}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs font-medium">
          <button
            type="button"
            disabled={isBusy}
            onClick={onSelectOnlyNew}
            className="cursor-pointer text-action hover:underline disabled:opacity-50"
          >
            Solo nuevos
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onSelectAll}
            className="cursor-pointer text-action hover:underline disabled:opacity-50"
          >
            Marcar todos
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClearSelection}
            className="cursor-pointer text-ink-secondary hover:text-ink-primary hover:underline disabled:opacity-50"
          >
            Desmarcar
          </button>
        </div>
      </div>
    </>
  );
}

export interface YahooRangePreviewTableProps {
  readonly preview: PreviewYahooRangeResponseDto;
  readonly selectedPeriods: ReadonlySet<string>;
  readonly isBusy: boolean;
  readonly isResized: boolean;
  readonly onToggleRow: (period: string, checked: boolean) => void;
  readonly onSelectOnlyNew: () => void;
  readonly onSelectAll: () => void;
  readonly onClearSelection: () => void;
}

export function YahooRangePreviewTable({
  preview,
  selectedPeriods,
  isBusy,
  isResized,
  onToggleRow,
  onSelectOnlyNew,
  onSelectAll,
  onClearSelection,
}: YahooRangePreviewTableProps) {
  return (
    <>
      <RangePreviewSummaryHeader
        preview={preview}
        isBusy={isBusy}
        onSelectOnlyNew={onSelectOnlyNew}
        onSelectAll={onSelectAll}
        onClearSelection={onClearSelection}
      />

      {preview.rows.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="Yahoo Finance no devolvió cotizaciones válidas"
          description="Comprueba el ticker y el rango de fechas solicitado."
        />
      ) : (
        <div
          className={cn(
            "overflow-auto rounded-card border border-border bg-surface",
            isResized ? "min-h-[200px] flex-1" : "max-h-72",
          )}
        >
          <DataTable
            aria-label="Vista previa histórica de Yahoo Finance"
            className={COMPACT_MODAL_TABLE_CLASS}
          >
            <DataTableHeader className={STICKY_TABLE_HEADER_CLASS}>
              <DataTableRow hoverable={false}>
                <DataTableHead className="w-10">
                  <span className="sr-only">Seleccionar</span>
                </DataTableHead>
                <DataTableHead>
                  {preview.granularity === "monthly" ? "Período" : "Año"}
                </DataTableHead>
                <DataTableHead>Último día hábil</DataTableHead>
                <DataTableHead align="right">Cierre (Adj Close)</DataTableHead>
                <DataTableHead align="right">% var. nuevo</DataTableHead>
                <DataTableHead align="right">Dato actual en BD</DataTableHead>
                <DataTableHead align="right">Estado</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {preview.rows.map((row) => {
                const isSelected = selectedPeriods.has(row.period);
                const periodLabel =
                  preview.granularity === "monthly"
                    ? formatYearMonthLong(row.period)
                    : row.period;

                return (
                  <DataTableRow key={row.period}>
                    <DataTableCell className="py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${periodLabel}`}
                        checked={isSelected}
                        disabled={!row.selectable || isBusy}
                        onChange={(event) =>
                          onToggleRow(row.period, event.target.checked)
                        }
                        className="h-4 w-4 rounded-xs border-border-strong accent-brand disabled:opacity-40"
                      />
                    </DataTableCell>
                    <DataTableCell className="py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink-primary tabular-nums">
                          {periodLabel}
                        </span>
                        {row.isPartialPeriod && (
                          <Badge variant="neutral">En curso</Badge>
                        )}
                      </div>
                    </DataTableCell>
                    <DataTableCell className="py-2.5 text-ink-secondary tabular-nums">
                      {formatIsoDateShortEs(row.lastTradingDate)}
                    </DataTableCell>
                    <DataTableCell
                      align="right"
                      className="py-2.5 font-medium text-ink-primary tabular-nums"
                    >
                      {formatDecimalPrice(row.closePrice)}
                    </DataTableCell>
                    <DataTableCell
                      align="right"
                      className={cn(
                        "py-2.5 font-semibold tabular-nums",
                        getReturnToneClass(row.returnBps),
                      )}
                    >
                      {formatBpsToPercent(row.returnBps, { showSign: true })}
                    </DataTableCell>
                    <DataTableCell
                      align="right"
                      className="py-2.5 text-xs text-ink-secondary tabular-nums"
                    >
                      {formatExistingDbValue({
                        hasConflict: row.hasConflict,
                        existingReturnBps: row.existingReturnBps,
                        existingClosePrice: row.existingClosePrice,
                        existingSource: row.existingSource,
                      })}
                    </DataTableCell>
                    <DataTableCell align="right" className="py-2.5">
                      <RangeStatusBadge row={row} isSelected={isSelected} />
                    </DataTableCell>
                  </DataTableRow>
                );
              })}
            </DataTableBody>
          </DataTable>
        </div>
      )}
    </>
  );
}
