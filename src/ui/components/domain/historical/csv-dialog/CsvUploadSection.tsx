import { ClipboardPaste, FileSpreadsheet, Upload } from "lucide-react";
import { useId, useRef } from "react";
import type { CsvImportDialogController } from "@/ui/components/domain/historical/csv-dialog/useCsvImportDialog";
import { formatFileSizeEs } from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import { Textarea } from "@/ui/components/ui/textarea";
import { cn } from "@/ui/lib/utils";

export interface CsvUploadSectionProps {
  readonly controller: CsvImportDialogController;
}

export function CsvUploadSection({ controller }: CsvUploadSectionProps) {
  const fileInputId = useId();
  const pasteTextareaId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasLoadedFile =
    controller.fileName !== null && controller.csvContent.length > 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-ink-primary">
          Archivo CSV
        </span>
        <button
          type="button"
          onClick={controller.handleToggleInputMode}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-action hover:underline"
        >
          {controller.inputMode === "file" ? (
            <>
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>Pegar texto CSV</span>
            </>
          ) : (
            <>
              <Upload className="h-3.5 w-3.5" />
              <span>Subir archivo .csv</span>
            </>
          )}
        </button>
      </div>

      <input
        ref={fileInputRef}
        id={fileInputId}
        type="file"
        accept=".csv,text/csv"
        aria-label="Seleccionar archivo CSV"
        className="sr-only"
        disabled={controller.isBusy}
        onChange={(event) => {
          void controller.handleFileInputChange(event);
        }}
      />

      {controller.inputMode === "file" ? (
        hasLoadedFile ? (
          <div
            onDragOver={controller.handleDragOver}
            onDragLeave={controller.handleDragLeave}
            onDrop={(event) => {
              void controller.handleDrop(event);
            }}
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 rounded-card border border-dashed px-4 py-3.5 transition-colors",
              controller.isDragging
                ? "border-action bg-action-soft/30"
                : "border-border-strong bg-surface-subtle/30",
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-soft text-brand">
                <FileSpreadsheet className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink-primary">
                  {controller.fileName}
                </p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {controller.fileSizeBytes !== null
                    ? formatFileSizeEs(controller.fileSizeBytes)
                    : ""}
                  {controller.preview !== null
                    ? ` · ${controller.preview.totalDataRows} ${controller.preview.totalDataRows === 1 ? "fila detectada" : "filas detectadas"}`
                    : controller.isPreviewPending
                      ? " · Analizando filas..."
                      : ""}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={controller.isBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              Cambiar archivo
            </Button>
          </div>
        ) : (
          <div
            onDragOver={controller.handleDragOver}
            onDragLeave={controller.handleDragLeave}
            onDrop={(event) => {
              void controller.handleDrop(event);
            }}
            className={cn(
              "flex flex-col items-center justify-center gap-2 rounded-card border border-dashed px-6 py-7 text-center transition-colors",
              controller.isDragging
                ? "border-action bg-action-soft/30"
                : "border-border-strong bg-surface-subtle/30",
            )}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-secondary shadow-card">
              <Upload className="h-4 w-4" />
            </span>
            <div className="space-y-0.5">
              <p className="text-[13px] font-medium text-ink-primary">
                Arrastra tu archivo .csv aquí o selecciónalo desde tu equipo
              </p>
              <p className="text-xs text-ink-muted">
                Compatible con Investing.com, Yahoo Finance (Adj Close), mensual
                genérico o anual (máx. 5.000 filas)
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={controller.isBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              Seleccionar archivo
            </Button>
          </div>
        )
      ) : (
        <div className="space-y-2.5">
          <label htmlFor={pasteTextareaId} className="sr-only">
            Contenido CSV
          </label>
          <Textarea
            id={pasteTextareaId}
            rows={5}
            value={controller.pasteDraft}
            onChange={(event) =>
              controller.handlePasteDraftChange(event.target.value)
            }
            placeholder={
              'Fecha,"Último","Apertura","Máximo","Mínimo","% var."\nDic 2026,"217,572","224,260","225,100","216,000","-2,98%"'
            }
            className="font-mono text-xs"
            disabled={controller.isBusy}
          />
          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={
                controller.isBusy || controller.pasteDraft.trim().length === 0
              }
              onClick={() => {
                void controller.handlePreviewPastedText();
              }}
            >
              Previsualizar CSV
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
