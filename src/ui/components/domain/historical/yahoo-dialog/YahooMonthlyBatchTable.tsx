import type { YahooMonthlyBatchPreviewRowDto } from "@/shared/contracts/market-data.contract";
import { formatBpsToPercent, formatDecimalPrice } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import {
  formatIsoDateShortEs,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import {
  type CatalogEntry,
  COMPACT_MODAL_TABLE_CLASS,
  formatExistingDbValue,
  STICKY_TABLE_HEADER_CLASS,
} from "@/ui/components/domain/historical/yahoo-dialog/yahoo-dialog.helpers";
import { Badge } from "@/ui/components/ui/badge";
import { Input } from "@/ui/components/ui/input";
import { cn } from "@/ui/lib/utils";

function BatchStatusBadge({
  tickerDraft,
  previewRow,
  isSelected,
}: {
  readonly tickerDraft: string;
  readonly previewRow: YahooMonthlyBatchPreviewRowDto | undefined;
  readonly isSelected: boolean;
}) {
  if (tickerDraft.trim().length === 0) {
    return <Badge variant="neutral">Sin ticker</Badge>;
  }
  if (previewRow === undefined) {
    return <Badge variant="neutral">Pendiente</Badge>;
  }
  if (previewRow.status === "error") {
    const notFound =
      previewRow.errorMessage?.toLowerCase().includes("no se ha encontrado") ===
      true;
    return (
      <Badge variant="negative" title={previewRow.errorMessage ?? undefined}>
        {notFound ? "Ticker no encontrado" : "Error"}
      </Badge>
    );
  }
  if (previewRow.status === "no_data") {
    return (
      <Badge variant="neutral" title={previewRow.errorMessage ?? undefined}>
        Sin datos
      </Badge>
    );
  }
  if (previewRow.isNonEurCurrency && !isSelected) {
    return (
      <Badge variant="warning">Divisa {previewRow.currency ?? "no EUR"}</Badge>
    );
  }
  if (previewRow.status === "conflict") {
    return (
      <Badge variant="warning">
        {isSelected ? "Sobrescribirá" : "Conflicto"}
      </Badge>
    );
  }
  return <Badge variant="positive">Nuevo</Badge>;
}

export interface YahooMonthlyBatchTableProps {
  readonly entries: readonly CatalogEntry[];
  readonly tickersByKey: Readonly<Record<string, string>>;
  readonly rowsByKey: ReadonlyMap<string, YahooMonthlyBatchPreviewRowDto>;
  readonly selectedKeys: ReadonlySet<string>;
  readonly invalidKeys: ReadonlySet<string>;
  readonly isBusy: boolean;
  readonly isResized: boolean;
  readonly onToggleRow: (entryKey: string, checked: boolean) => void;
  readonly onTickerChange: (entryKey: string, nextValue: string) => void;
}

export function YahooMonthlyBatchTable({
  entries,
  tickersByKey,
  rowsByKey,
  selectedKeys,
  invalidKeys,
  isBusy,
  isResized,
  onToggleRow,
  onTickerChange,
}: YahooMonthlyBatchTableProps) {
  return (
    <div
      className={cn(
        "overflow-auto rounded-card border border-border bg-surface",
        isResized ? "min-h-[200px] flex-1" : "max-h-80",
      )}
    >
      <DataTable
        aria-label="Vista previa de actualización mensual en lote"
        className={COMPACT_MODAL_TABLE_CLASS}
      >
        <DataTableHeader className={STICKY_TABLE_HEADER_CLASS}>
          <DataTableRow hoverable={false}>
            <DataTableHead className="w-10">
              <span className="sr-only">Seleccionar</span>
            </DataTableHead>
            <DataTableHead>Instrumento</DataTableHead>
            <DataTableHead>Ámbito</DataTableHead>
            <DataTableHead>Ticker Yahoo</DataTableHead>
            <DataTableHead>Último día hábil</DataTableHead>
            <DataTableHead align="right">Cierre (Adj Close)</DataTableHead>
            <DataTableHead align="right">% var. mes</DataTableHead>
            <DataTableHead align="right">Dato actual</DataTableHead>
            <DataTableHead align="right">Estado</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {entries.map((entry) => {
            const tickerDraft = tickersByKey[entry.key] ?? "";
            const previewRow = rowsByKey.get(entry.key);
            const isSelected = selectedKeys.has(entry.key);
            const isInvalidTicker = invalidKeys.has(entry.key);

            return (
              <DataTableRow key={entry.key}>
                <DataTableCell className="py-2.5">
                  <input
                    type="checkbox"
                    aria-label={`Seleccionar ${entry.name}`}
                    checked={isSelected}
                    disabled={
                      previewRow === undefined ||
                      !previewRow.selectable ||
                      isBusy
                    }
                    onChange={(event) =>
                      onToggleRow(entry.key, event.target.checked)
                    }
                    className="h-4 w-4 rounded-xs border-border-strong accent-brand disabled:opacity-40"
                  />
                </DataTableCell>

                <DataTableCell className="min-w-[180px] py-2.5">
                  <div className="space-y-0.5">
                    <p className="text-[13px] font-medium leading-4 text-ink-primary">
                      {entry.name}
                    </p>
                    {entry.isin !== null && (
                      <p className="font-mono text-[11px] text-ink-muted">
                        {entry.isin}
                      </p>
                    )}
                  </div>
                </DataTableCell>

                <DataTableCell className="py-2.5">
                  <Badge
                    variant={entry.scope === "analysis" ? "neutral" : "brand"}
                  >
                    {entry.scope === "analysis" ? "Análisis" : "Watchlist"}
                  </Badge>
                </DataTableCell>

                <DataTableCell className="py-2.5">
                  <Input
                    value={tickerDraft}
                    onChange={(event) =>
                      onTickerChange(entry.key, event.target.value)
                    }
                    placeholder="Sin ticker"
                    maxLength={24}
                    disabled={isBusy}
                    aria-label={`Ticker Yahoo de ${entry.name}`}
                    aria-invalid={isInvalidTicker ? "true" : undefined}
                    className="h-8 w-36 font-mono text-xs uppercase"
                  />
                </DataTableCell>

                <DataTableCell className="whitespace-nowrap py-2.5 text-xs text-ink-secondary tabular-nums">
                  {previewRow !== undefined
                    ? formatIsoDateShortEs(previewRow.lastTradingDate)
                    : "—"}
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className="whitespace-nowrap py-2.5 font-medium text-ink-primary tabular-nums"
                >
                  {previewRow !== undefined
                    ? formatDecimalPrice(previewRow.closePrice)
                    : "—"}
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className={cn(
                    "whitespace-nowrap py-2.5 font-semibold tabular-nums",
                    previewRow !== undefined
                      ? getReturnToneClass(previewRow.returnBps)
                      : "text-ink-muted",
                  )}
                >
                  {previewRow !== undefined
                    ? formatBpsToPercent(previewRow.returnBps, {
                        showSign: true,
                      })
                    : "—"}
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className="whitespace-nowrap py-2.5 text-xs text-ink-secondary tabular-nums"
                >
                  {previewRow !== undefined
                    ? formatExistingDbValue({
                        hasConflict: previewRow.hasConflict,
                        existingReturnBps: previewRow.existingReturnBps,
                        existingClosePrice: previewRow.existingClosePrice,
                        existingSource: previewRow.existingSource,
                      })
                    : "—"}
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className="whitespace-nowrap py-2.5"
                >
                  <BatchStatusBadge
                    tickerDraft={tickerDraft}
                    previewRow={previewRow}
                    isSelected={isSelected}
                  />
                </DataTableCell>
              </DataTableRow>
            );
          })}
        </DataTableBody>
      </DataTable>
    </div>
  );
}
