import type {
  CsvImportPreviewResponseDto,
  CsvPreviewRowDto,
} from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent, formatDecimalPrice } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { getPreviewSummaryText } from "@/ui/components/domain/historical/csv-dialog/csv-dialog.helpers";
import {
  formatMonthYearLabel,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";
import { cn } from "@/ui/lib/utils";

function CsvRowStatusBadge({ row }: { readonly row: CsvPreviewRowDto }) {
  switch (row.status) {
    case "new":
      return <Badge variant="positive">Nuevo</Badge>;
    case "overwrite":
      return (
        <Badge variant="warning">
          {row.existingSource === "manual"
            ? "Actualiza manual"
            : row.existingSource === "csv"
              ? "Actualiza CSV"
              : "Actualiza existente"}
        </Badge>
      );
    case "skipped":
      return <Badge variant="neutral">Omitido</Badge>;
    case "ignored_empty":
      return <Badge variant="neutral">N/D ignorado</Badge>;
    case "error":
      return <Badge variant="negative">Error</Badge>;
  }
}

export interface CsvPreviewTableProps {
  readonly preview: CsvImportPreviewResponseDto;
}

export function CsvPreviewTable({ preview }: CsvPreviewTableProps) {
  const isMonthlyPreview = preview.detectedGranularity !== "annual";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-ink-primary">
          Vista previa de validación
        </h3>
        <span
          className={cn(
            "text-xs font-medium tabular-nums",
            preview.isValid ? "text-positive-text" : "text-negative",
          )}
        >
          {getPreviewSummaryText(preview)}
        </span>
      </div>

      {preview.errors.length > 0 && (
        <div className="space-y-2">
          <InlineBanner
            variant="error"
            title="Se han detectado errores bloqueantes en el CSV"
            message="Corrige las filas señaladas antes de importar:"
          />
          <ul className="max-h-28 list-disc space-y-1 overflow-y-auto rounded-card border border-negative/25 bg-negative-soft/50 py-2.5 pl-7 pr-3 text-xs text-negative-ink">
            {preview.errors.map((errMsg, index) => (
              <li key={`csv-err-${index}`}>{errMsg}</li>
            ))}
          </ul>
        </div>
      )}

      {preview.rows.length > 0 && (
        <div className="max-h-56 overflow-auto rounded-card border border-border bg-surface">
          <DataTable aria-label="Vista previa de validación CSV">
            <DataTableHeader className="sticky top-0 z-10">
              <tr>
                <DataTableHead className="px-3 py-2.5 text-[11px]">
                  {isMonthlyPreview ? "Mes" : "Año"}
                </DataTableHead>
                {isMonthlyPreview && (
                  <DataTableHead
                    align="right"
                    className="px-3 py-2.5 text-[11px]"
                  >
                    Precio cierre
                  </DataTableHead>
                )}
                <DataTableHead
                  align="right"
                  className="px-3 py-2.5 text-[11px]"
                >
                  Variación (%)
                </DataTableHead>
                <DataTableHead
                  align="right"
                  className="px-3 py-2.5 text-[11px]"
                >
                  Estado
                </DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              {preview.rows.map((row) => (
                <DataTableRow key={`${row.lineNumber}-${row.period}`}>
                  <DataTableCell className="px-3 py-2 text-xs font-medium text-ink-primary tabular-nums">
                    <div>
                      {isMonthlyPreview
                        ? formatMonthYearLabel(row.period || "—")
                        : row.period || "—"}
                    </div>
                    {row.errorMessage !== null && (
                      <p className="mt-0.5 text-[11px] font-normal text-negative">
                        Línea {row.lineNumber}: {row.errorMessage}
                      </p>
                    )}
                  </DataTableCell>
                  {isMonthlyPreview && (
                    <DataTableCell
                      align="right"
                      className="px-3 py-2 text-xs tabular-nums text-ink-primary"
                    >
                      {formatDecimalPrice(row.closePrice)}
                    </DataTableCell>
                  )}
                  <DataTableCell
                    align="right"
                    className={cn(
                      "px-3 py-2 text-xs font-medium tabular-nums",
                      getReturnToneClass(row.returnBps),
                    )}
                  >
                    {formatBpsToPercent(row.returnBps, { showSign: true })}
                  </DataTableCell>
                  <DataTableCell align="right" className="px-3 py-2">
                    <CsvRowStatusBadge row={row} />
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        </div>
      )}
    </div>
  );
}
