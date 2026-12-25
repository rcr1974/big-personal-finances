import { Download, FileJson, ShieldCheck, Upload } from "lucide-react";
import { useId, useRef } from "react";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { BackupImportPreviewPanel } from "@/ui/features/settings/BackupImportPreviewPanel";
import { useBackupCardController } from "@/ui/features/settings/useBackupCardController";
import { formatBackupDateTime } from "@/ui/features/settings/utils";

export interface BackupCardProps {
  lastBackupAt: string | null;
}

export function BackupCard({ lastBackupAt }: BackupCardProps) {
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const controller = useBackupCardController();

  const hasPreviewError =
    controller.localFileError !== null || controller.previewApiError !== null;
  const showEmptyNotice =
    !controller.isAnalyzing &&
    !hasPreviewError &&
    controller.previewResult === null;

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            Copia de Seguridad Portable JSON
          </h2>
          <p className="text-[13px] text-ink-secondary">
            Exporta o restaura tu historial completo sin depender de la nube.
          </p>
        </div>

        {lastBackupAt !== null ? (
          <Badge variant="positive" className="gap-1.5 px-2.5 py-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>
              Última copia:{" "}
              <span className="tabular-nums">
                {formatBackupDateTime(lastBackupAt)}
              </span>
            </span>
          </Badge>
        ) : (
          <Badge variant="neutral" className="px-2.5 py-1">
            Aún no has realizado ninguna copia
          </Badge>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={() => {
            void controller.handleExport();
          }}
          disabled={controller.isBusy}
        >
          <Download className="h-4 w-4" />
          {controller.isExporting ? "Exportando..." : "Exportar copia JSON"}
        </Button>

        <input
          ref={fileInputRef}
          id={fileInputId}
          type="file"
          accept=".json,application/json"
          aria-label="Seleccionar archivo JSON"
          className="sr-only"
          onChange={(event) => {
            void controller.handleFileChange(event);
          }}
          disabled={controller.isBusy}
        />

        <Button
          type="button"
          variant="secondary"
          onClick={() => fileInputRef.current?.click()}
          disabled={controller.isBusy}
        >
          <Upload className="h-4 w-4" />
          {controller.isAnalyzing ? "Analizando..." : "Importar copia JSON"}
        </Button>
      </div>

      {controller.exportError !== null && (
        <div className="mt-4">
          <InlineBanner
            variant="error"
            title="Error al exportar"
            message={controller.exportError}
          />
        </div>
      )}

      <div className="mt-5">
        {controller.isAnalyzing && (
          <div
            role="status"
            aria-label="Analizando copia de seguridad"
            className="space-y-3 rounded-card border border-border bg-surface-subtle/40 p-4"
          >
            <p className="text-[13px] font-medium text-ink-secondary">
              Analizando {controller.selectedFileName ?? "archivo seleccionado"}
              ...
            </p>
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {!controller.isAnalyzing && controller.localFileError !== null && (
          <InlineBanner
            variant="error"
            title={`Archivo no válido${controller.selectedFileName !== null ? ` (${controller.selectedFileName})` : ""}`}
            message={controller.localFileError}
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={controller.clearImportState}
              >
                Limpiar
              </Button>
            }
          />
        )}

        {!controller.isAnalyzing && controller.previewApiError !== null && (
          <InlineBanner
            variant="error"
            title="No se pudo validar la copia en el servidor"
            message={controller.previewApiError}
            onRetry={controller.retryPreview}
          />
        )}

        {!controller.isAnalyzing &&
          !hasPreviewError &&
          controller.previewResult !== null && (
            <BackupImportPreviewPanel
              selectedFileName={controller.selectedFileName}
              previewResult={controller.previewResult}
              importError={controller.importError}
              importErrorDetails={controller.importErrorDetails}
              isImporting={controller.isImporting}
              onClear={controller.clearImportState}
              onRequestRestore={() => controller.setConfirmImportOpen(true)}
            />
          )}

        {showEmptyNotice && (
          <div className="flex items-center gap-3 rounded-card border border-dashed border-border bg-surface-subtle/40 px-4 py-3.5 text-[13px] text-ink-secondary">
            <FileJson className="h-4 w-4 shrink-0 text-ink-muted" />
            <span>
              Ningún archivo seleccionado. Elige un archivo{" "}
              <code className="font-mono text-xs text-ink-primary">.json</code>{" "}
              para previsualizar y comparar los datos antes de restaurar.
            </span>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={controller.confirmImportOpen}
        onOpenChange={controller.setConfirmImportOpen}
        title="Restaurar copia de seguridad"
        description="Esta acción sustituirá todos tus datos actuales (cuentas, flujos, cartera, movimientos, objetivos, cubos patrimoniales, análisis histórico, Watchlist y preferencias) por el contenido del archivo seleccionado."
        confirmLabel="Sí, restaurar copia"
        variant="destructive"
        isLoading={controller.isImporting}
        onConfirm={controller.handleConfirmImport}
      />
    </section>
  );
}
