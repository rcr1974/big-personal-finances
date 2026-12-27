import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { ReportsMetadataResponseDto } from "@/shared/contracts/reports.contract";
import { formatYearMonthLong } from "@/shared/formatters/date";
import { useDownloadLedgerExcel } from "@/ui/api/reports.api";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  LEDGER_SHEET_LABELS,
  buildAvailableMonthsList,
} from "@/ui/features/reports/reports-period.helpers";

export interface LedgerExportCardProps {
  readonly metadata: ReportsMetadataResponseDto;
}

export function LedgerExportCard({ metadata }: LedgerExportCardProps) {
  const availableMonths = buildAvailableMonthsList(
    metadata.earliestMonth,
    metadata.currentMonth,
  );
  const [asOfMonth, setAsOfMonth] = useState<string>(metadata.currentMonth);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const downloadMutation = useDownloadLedgerExcel();

  async function handleDownload() {
    setErrorMessage(null);
    try {
      const result = await downloadMutation.mutateAsync({ asOfMonth });
      toast.success(`Libro Excel descargado (${result.filename})`);
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message.length > 0
          ? error.message
          : "No se pudo generar el libro Excel.";
      setErrorMessage(message);
      toast.error(message);
    }
  }

  return (
    <section className="flex w-full flex-col justify-between rounded-card border border-border bg-surface shadow-card">
      <div className="space-y-5 p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-positive-soft text-positive-text">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <h2 className="font-display text-lg font-semibold text-ink-primary">
                Libro contable y cartera
              </h2>
              <p className="text-[13px] text-ink-secondary">
                Exportación tabular limpia con celdas numéricas y fechas reales
                para fórmulas y tablas dinámicas.
              </p>
            </div>
          </div>
          <Badge variant="positive" className="shrink-0">
            Excel · .xlsx
          </Badge>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="ledger-as-of-month"
            className="block text-[13px] font-semibold text-ink-primary"
          >
            Fecha de corte de saldos y posiciones
          </label>
          <Select
            value={asOfMonth}
            onValueChange={(value) => {
              setAsOfMonth(value);
              setErrorMessage(null);
            }}
          >
            <SelectTrigger
              id="ledger-as-of-month"
              aria-label="Mes de corte"
              className="tabular-nums"
            >
              <SelectValue>
                Mes de corte: {formatYearMonthLong(asOfMonth)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {availableMonths.map((month) => (
                <SelectItem key={month} value={month} className="tabular-nums">
                  {formatYearMonthLong(month)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-ink-secondary">
            El histórico completo de flujos, valoraciones y transacciones se
            incluye íntegro.
          </p>
        </div>

        <div className="space-y-2.5">
          <p className="text-[13px] font-semibold text-ink-primary">
            8 pestañas incluidas en el libro
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {LEDGER_SHEET_LABELS.map((sheetLabel) => (
              <div
                key={sheetLabel}
                className="flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-[13px] text-ink-primary"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-positive" />
                <span className="truncate">{sheetLabel}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-control border border-border bg-surface-subtle/60 px-3.5 py-3 text-xs leading-5 text-ink-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
          <p>
            Incluye entidades activas y archivadas con columna de estado,
            importes en EUR numéricos y cabeceras fijas.
          </p>
        </div>

        {errorMessage !== null && (
          <InlineBanner variant="error" message={errorMessage} />
        )}
      </div>

      <div className="border-t border-border px-6 py-4">
        <Button
          type="button"
          variant="secondary"
          disabled={downloadMutation.isPending}
          onClick={() => void handleDownload()}
          className="w-full border-brand/30 text-brand hover:bg-brand-soft/40"
        >
          {downloadMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generando libro Excel...
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Descargar libro Excel (.xlsx)
            </>
          )}
        </Button>
      </div>
    </section>
  );
}
