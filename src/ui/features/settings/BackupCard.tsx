import {
  CheckCircle2,
  Download,
  FileJson,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { type ChangeEvent, useId, useRef, useState } from "react";
import { toast } from "sonner";
import type { PreviewBackupImportResponseDto } from "@/shared/contracts/backup.contract";
import {
  useExportBackup,
  useImportBackup,
  usePreviewBackupImport,
} from "@/ui/api/settings.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  BACKUP_COUNT_ITEMS,
  MAX_BACKUP_FILE_BYTES,
  buildBackupFilename,
  extractApiValidationErrors,
  formatBackupDateTime,
  formatIntegerCount,
  getSettingsErrorMessage,
  parseBackupJsonText,
  readFileAsText,
  triggerJsonDownload,
} from "@/ui/features/settings/utils";

export interface BackupCardProps {
  lastBackupAt: string | null;
}

export function BackupCard({ lastBackupAt }: BackupCardProps) {
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const exportMutation = useExportBackup();
  const previewMutation = usePreviewBackupImport();
  const importMutation = useImportBackup();

  const [exportError, setExportError] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedPayload, setParsedPayload] = useState<unknown>(null);
  const [localFileError, setLocalFileError] = useState<string | null>(null);
  const [previewApiError, setPreviewApiError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] =
    useState<PreviewBackupImportResponseDto | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importErrorDetails, setImportErrorDetails] = useState<string[]>([]);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);

  const isAnalyzing = isReadingFile || previewMutation.isPending;
  const isBusy =
    exportMutation.isPending || isAnalyzing || importMutation.isPending;

  function clearImportState() {
    setSelectedFileName(null);
    setParsedPayload(null);
    setLocalFileError(null);
    setPreviewApiError(null);
    setPreviewResult(null);
    setImportError(null);
    setImportErrorDetails([]);
    setConfirmImportOpen(false);
  }

  async function handleExport() {
    setExportError(null);
    try {
      const backup = await exportMutation.mutateAsync();
      const filename = buildBackupFilename(backup.exportedAt);
      triggerJsonDownload(backup, filename);
      toast.success(`Copia exportada (${filename})`);
    } catch (error) {
      const message = getSettingsErrorMessage(
        error,
        "No se pudo exportar la copia de seguridad.",
      );
      setExportError(message);
      toast.error(message);
    }
  }

  async function runPreview(payload: unknown) {
    setPreviewApiError(null);
    setPreviewResult(null);
    setImportError(null);
    setImportErrorDetails([]);
    try {
      const result = await previewMutation.mutateAsync(payload);
      setPreviewResult(result);
    } catch (error) {
      setPreviewApiError(
        getSettingsErrorMessage(
          error,
          "No se pudo analizar la copia de seguridad en el servidor.",
        ),
      );
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file === undefined) {
      return;
    }

    setSelectedFileName(file.name);
    setParsedPayload(null);
    setLocalFileError(null);
    setPreviewApiError(null);
    setPreviewResult(null);
    setImportError(null);
    setImportErrorDetails([]);

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setLocalFileError(
        "El archivo supera el tamaño máximo permitido (10 MB).",
      );
      return;
    }

    setIsReadingFile(true);
    let rawText: string;
    try {
      rawText = await readFileAsText(file);
    } catch (error) {
      setLocalFileError(
        getSettingsErrorMessage(
          error,
          "No se pudo leer el archivo seleccionado.",
        ),
      );
      setIsReadingFile(false);
      return;
    }
    setIsReadingFile(false);

    const parsed = parseBackupJsonText(rawText);
    if (!parsed.ok) {
      setLocalFileError(parsed.error);
      return;
    }

    setParsedPayload(parsed.data);
    await runPreview(parsed.data);
  }

  async function handleConfirmImport() {
    if (parsedPayload === null) {
      return;
    }

    setImportError(null);
    setImportErrorDetails([]);
    try {
      await importMutation.mutateAsync(parsedPayload);
      clearImportState();
      toast.success("Copia restaurada correctamente");
    } catch (error) {
      setConfirmImportOpen(false);
      const message = getSettingsErrorMessage(
        error,
        "No se pudo restaurar la copia de seguridad.",
      );
      setImportError(message);
      setImportErrorDetails(extractApiValidationErrors(error));
      toast.error(message);
    }
  }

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
            void handleExport();
          }}
          disabled={isBusy}
        >
          <Download className="h-4 w-4" />
          {exportMutation.isPending ? "Exportando..." : "Exportar copia JSON"}
        </Button>

        <input
          ref={fileInputRef}
          id={fileInputId}
          type="file"
          accept=".json,application/json"
          aria-label="Seleccionar archivo JSON"
          className="sr-only"
          onChange={(event) => {
            void handleFileChange(event);
          }}
          disabled={isBusy}
        />

        <Button
          type="button"
          variant="secondary"
          onClick={() => fileInputRef.current?.click()}
          disabled={isBusy}
        >
          <Upload className="h-4 w-4" />
          {isAnalyzing ? "Analizando..." : "Importar copia JSON"}
        </Button>
      </div>

      {exportError !== null && (
        <div className="mt-4">
          <InlineBanner
            variant="error"
            title="Error al exportar"
            message={exportError}
          />
        </div>
      )}

      <div className="mt-5">
        {isAnalyzing && (
          <div
            role="status"
            aria-label="Analizando copia de seguridad"
            className="space-y-3 rounded-card border border-border bg-surface-subtle/40 p-4"
          >
            <p className="text-[13px] font-medium text-ink-secondary">
              Analizando {selectedFileName ?? "archivo seleccionado"}...
            </p>
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {!isAnalyzing && localFileError !== null && (
          <InlineBanner
            variant="error"
            title={`Archivo no válido${selectedFileName !== null ? ` (${selectedFileName})` : ""}`}
            message={localFileError}
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={clearImportState}
              >
                Limpiar
              </Button>
            }
          />
        )}

        {!isAnalyzing && previewApiError !== null && (
          <InlineBanner
            variant="error"
            title="No se pudo validar la copia en el servidor"
            message={previewApiError}
            onRetry={() => {
              if (parsedPayload !== null) {
                void runPreview(parsedPayload);
              }
            }}
          />
        )}

        {!isAnalyzing &&
          localFileError === null &&
          previewApiError === null &&
          previewResult !== null && (
            <div className="space-y-4 rounded-card border border-border bg-surface-subtle/30 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {previewResult.isValid ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-positive" />
                  ) : (
                    <FileJson className="mt-0.5 h-4 w-4 shrink-0 text-negative" />
                  )}
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-ink-primary">
                      Vista previa de importación
                      {selectedFileName !== null
                        ? ` · ${selectedFileName}`
                        : ""}
                    </p>
                    <p className="text-[13px] text-ink-secondary">
                      {previewResult.isValid
                        ? "Archivo validado correctamente. Al restaurar se sustituirán los datos actuales."
                        : "El archivo no supera la validación de esquema e integridad."}
                      {previewResult.exportedAt !== null && (
                        <>
                          {" "}
                          Exportado el{" "}
                          <span className="tabular-nums">
                            {formatBackupDateTime(previewResult.exportedAt)}
                          </span>
                          .
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearImportState}
                  disabled={importMutation.isPending}
                >
                  <X className="h-3.5 w-3.5" />
                  Limpiar
                </Button>
              </div>

              {importError !== null && (
                <div className="space-y-2">
                  <InlineBanner
                    variant="error"
                    title="Error al restaurar la copia"
                    message={importError}
                  />
                  {importErrorDetails.length > 0 && (
                    <ul className="list-disc space-y-1 rounded-card border border-negative/25 bg-negative-soft/60 py-2.5 pl-8 pr-4 text-[13px] text-negative-ink">
                      {importErrorDetails.map((detail, index) => (
                        <li key={`import-err-${index}`}>{detail}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {!previewResult.isValid ? (
                <div className="space-y-3">
                  <InlineBanner
                    variant="error"
                    title="Se han detectado errores en el backup"
                    message="No es posible restaurar este archivo hasta corregir las incidencias listadas:"
                  />
                  {previewResult.errors.length > 0 && (
                    <ul className="list-disc space-y-1 rounded-card border border-negative/25 bg-negative-soft/50 py-3 pl-8 pr-4 text-[13px] text-negative-ink">
                      {previewResult.errors.map((errMsg, index) => (
                        <li key={`preview-err-${index}`}>{errMsg}</li>
                      ))}
                    </ul>
                  )}
                  <div className="flex justify-end">
                    <Button type="button" disabled>
                      Restaurar copia
                    </Button>
                  </div>
                </div>
              ) : (
                previewResult.incomingCounts !== null && (
                  <div className="space-y-4">
                    {previewResult.schemaVersion === 1 && (
                      <InlineBanner
                        variant="info"
                        title="Copia v1 (retrocompatible)"
                        message="Este archivo solo incluye datos patrimoniales. Al restaurarlo se limpiarán Análisis y Watchlist (manteniendo el índice base MSCI World (2001–2025) en ambos módulos), las cuentas y vehículos quedarán sin asignar y se aplicarán los objetivos de cubos por defecto."
                      />
                    )}

                    {previewResult.schemaVersion === 2 && (
                      <InlineBanner
                        variant="info"
                        title="Copia v2 (retrocompatible)"
                        message="Este archivo incluye datos patrimoniales y Análisis, pero no Watchlist ni clasificación de cubos/KID. Al restaurarlo se limpiará la Watchlist previa (manteniendo MSCI World 2001–2025) y se aplicarán objetivos de cubos por defecto."
                      />
                    )}

                    {previewResult.schemaVersion === 3 && (
                      <InlineBanner
                        variant="info"
                        title="Copia v3 (retrocompatible)"
                        message="Este archivo no incluye clasificación de cubos patrimoniales, nivel KID ni objetivos de cubos. Al restaurarlo, las cuentas y vehículos quedarán sin asignar y se aplicarán los objetivos por defecto (15/35/40/10%)."
                      />
                    )}

                    <div className="overflow-hidden rounded-card border border-border bg-surface">
                      <DataTable aria-label="Comparativa de datos del backup">
                        <DataTableHeader>
                          <DataTableRow hoverable={false}>
                            <DataTableHead>Colección</DataTableHead>
                            <DataTableHead align="right">
                              Datos actuales
                            </DataTableHead>
                            <DataTableHead align="right">
                              Datos del backup
                            </DataTableHead>
                          </DataTableRow>
                        </DataTableHeader>
                        <DataTableBody>
                          {BACKUP_COUNT_ITEMS.map((item) => (
                            <DataTableRow key={item.key}>
                              <DataTableCell className="py-2.5 font-medium">
                                {item.label}
                              </DataTableCell>
                              <DataTableCell
                                align="right"
                                className="py-2.5 text-ink-secondary tabular-nums"
                              >
                                {formatIntegerCount(
                                  previewResult.currentCounts[item.key],
                                )}
                              </DataTableCell>
                              <DataTableCell
                                align="right"
                                className="py-2.5 font-semibold text-ink-primary tabular-nums"
                              >
                                {formatIntegerCount(
                                  previewResult.incomingCounts?.[item.key] ?? 0,
                                )}
                              </DataTableCell>
                            </DataTableRow>
                          ))}
                        </DataTableBody>
                      </DataTable>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={clearImportState}
                        disabled={importMutation.isPending}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        onClick={() => setConfirmImportOpen(true)}
                        disabled={importMutation.isPending}
                      >
                        {importMutation.isPending
                          ? "Restaurando..."
                          : "Restaurar copia"}
                      </Button>
                    </div>
                  </div>
                )
              )}
            </div>
          )}

        {!isAnalyzing &&
          localFileError === null &&
          previewApiError === null &&
          previewResult === null && (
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
        open={confirmImportOpen}
        onOpenChange={setConfirmImportOpen}
        title="Restaurar copia de seguridad"
        description="Esta acción sustituirá todos tus datos actuales (cuentas, flujos, cartera, movimientos, objetivos, cubos patrimoniales, análisis histórico, Watchlist y preferencias) por el contenido del archivo seleccionado."
        confirmLabel="Sí, restaurar copia"
        variant="destructive"
        isLoading={importMutation.isPending}
        onConfirm={handleConfirmImport}
      />
    </section>
  );
}
