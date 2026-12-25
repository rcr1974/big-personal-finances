import { Download } from "lucide-react";
import type {
  CsvImportApplyInput,
  CsvImportApplyResponseDto,
  CsvImportPreviewInput,
  CsvImportPreviewResponseDto,
} from "@/shared/contracts/instruments.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { CsvFormatHelpAccordion } from "@/ui/components/domain/historical/csv-dialog/CsvFormatHelpAccordion";
import { CsvPreviewTable } from "@/ui/components/domain/historical/csv-dialog/CsvPreviewTable";
import { CsvUploadSection } from "@/ui/components/domain/historical/csv-dialog/CsvUploadSection";
import {
  type CsvImportCallbackParams,
  useCsvImportDialog,
} from "@/ui/components/domain/historical/csv-dialog/useCsvImportDialog";
import {
  CSV_CONFLICT_POLICY_OPTIONS,
  getInstrumentIdentifierText,
  type HistoricalInstrumentLike,
} from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";

export type { CsvImportCallbackParams };

export interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instruments: readonly HistoricalInstrumentLike[];
  defaultInstrumentId?: string | null;
  onPreviewCsv: (
    params: CsvImportCallbackParams<CsvImportPreviewInput>,
  ) => Promise<CsvImportPreviewResponseDto>;
  onApplyCsv: (
    params: CsvImportCallbackParams<CsvImportApplyInput>,
  ) => Promise<CsvImportApplyResponseDto>;
  onImported?: (
    result: CsvImportApplyResponseDto,
    instrumentId: string,
  ) => void;
}

export function CsvImportDialog({
  open,
  onOpenChange,
  instruments,
  defaultInstrumentId = null,
  onPreviewCsv,
  onApplyCsv,
  onImported,
}: CsvImportDialogProps) {
  const controller = useCsvImportDialog({
    open,
    onOpenChange,
    instruments,
    defaultInstrumentId,
    onPreviewCsv,
    onApplyCsv,
    onImported,
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (controller.isApplyPending && !nextOpen) {
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-5">
          <DialogTitle>Importar históricos desde CSV</DialogTitle>
          <DialogDescription>
            Carga rentabilidades mensuales o precios de cierre sin alterar tu
            patrimonio personal
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="space-y-1.5">
            <label
              htmlFor="csv-target-instrument"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Instrumento de destino
            </label>
            <Select
              value={controller.instrumentId}
              onValueChange={controller.handleInstrumentChange}
              disabled={controller.isBusy || instruments.length === 0}
            >
              <SelectTrigger id="csv-target-instrument">
                <SelectValue placeholder="Selecciona un instrumento" />
              </SelectTrigger>
              <SelectContent>
                {instruments.map((inst) => {
                  const identifier = getInstrumentIdentifierText(inst);
                  return (
                    <SelectItem key={inst.id} value={inst.id}>
                      {inst.name}
                      {identifier !== null ? ` (${identifier})` : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <CsvFormatHelpAccordion resetKey={open} />
          <CsvUploadSection controller={controller} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="csv-granularity-select"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Formato detectado
              </label>
              <Select
                value={controller.granularity}
                onValueChange={controller.handleGranularityChange}
                disabled={controller.isBusy}
              >
                <SelectTrigger id="csv-granularity-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">
                    {controller.autoOptionLabel}
                  </SelectItem>
                  <SelectItem value="monthly">
                    Mensual (Investing.com / Yahoo / Genérico)
                  </SelectItem>
                  <SelectItem value="annual">Anual (Año, % var.)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="csv-conflict-policy-select"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Si el periodo ya existe
              </label>
              <Select
                value={controller.conflictPolicy}
                onValueChange={controller.handleConflictPolicyChange}
                disabled={controller.isBusy}
              >
                <SelectTrigger id="csv-conflict-policy-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CSV_CONFLICT_POLICY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {controller.conflictPolicy === "replace_all" && (
            <InlineBanner
              variant="warning"
              title="Reemplazo completo de la serie"
              message="Esta opción eliminará todos los registros previos de la granularidad seleccionada (incluidos los periodos que no aparezcan en el CSV) antes de importar los nuevos."
            />
          )}

          {controller.localError !== null && (
            <InlineBanner variant="error" message={controller.localError} />
          )}

          {controller.apiError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo procesar el CSV"
              message={controller.apiError}
            />
          )}

          {controller.isPreviewPending && (
            <div
              role="status"
              aria-label="Validando archivo CSV"
              className="space-y-2 rounded-card border border-border p-4"
            >
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          )}

          {!controller.isPreviewPending && controller.preview !== null && (
            <CsvPreviewTable preview={controller.preview} />
          )}
        </div>

        <DialogFooter className="items-center justify-between border-t border-border bg-surface px-6 py-4 sm:justify-between">
          <button
            type="button"
            onClick={controller.handleDownloadTemplate}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-xs font-medium text-action transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Descargar plantilla CSV</span>
          </button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={controller.isApplyPending}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="tabular-nums"
              disabled={!controller.canImport}
              onClick={() => {
                void controller.handleApplyImport();
              }}
            >
              {controller.isApplyPending
                ? "Importando..."
                : `Importar ${controller.recordsToImport} ${controller.recordsToImport === 1 ? "registro" : "registros"}`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
