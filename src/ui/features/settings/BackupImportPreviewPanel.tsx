import { CheckCircle2, FileJson, X } from "lucide-react";
import type { PreviewBackupImportResponseDto } from "@/shared/contracts/backup.contract";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import {
  BACKUP_COUNT_ITEMS,
  formatBackupDateTime,
  formatIntegerCount,
} from "@/ui/features/settings/utils";

const RETROCOMPAT_NOTICES: Readonly<
  Record<number, { readonly title: string; readonly message: string }>
> = {
  1: {
    title: "Copia v1 (retrocompatible)",
    message:
      "Este archivo solo incluye datos patrimoniales. Al restaurarlo se limpiarán Análisis y Watchlist (manteniendo el índice base MSCI World (2001–2025) en ambos módulos), las cuentas y vehículos quedarán sin asignar y se aplicarán los objetivos de cubos por defecto.",
  },
  2: {
    title: "Copia v2 (retrocompatible)",
    message:
      "Este archivo incluye datos patrimoniales y Análisis, pero no Watchlist ni clasificación de cubos/KID. Al restaurarlo se limpiará la Watchlist previa (manteniendo MSCI World 2001–2025) y se aplicarán objetivos de cubos por defecto.",
  },
  3: {
    title: "Copia v3 (retrocompatible)",
    message:
      "Este archivo no incluye clasificación de cubos patrimoniales, nivel KID ni objetivos de cubos. Al restaurarlo, las cuentas y vehículos quedarán sin asignar y se aplicarán los objetivos por defecto (15/35/40/10%).",
  },
};

function BackupRetrocompatBanner({
  schemaVersion,
}: {
  schemaVersion: number | null;
}) {
  if (schemaVersion === null) {
    return null;
  }
  const notice = RETROCOMPAT_NOTICES[schemaVersion];
  if (notice === undefined) {
    return null;
  }
  return (
    <InlineBanner
      variant="info"
      title={notice.title}
      message={notice.message}
    />
  );
}

function BackupCountsTable({
  previewResult,
}: {
  previewResult: PreviewBackupImportResponseDto;
}) {
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <DataTable aria-label="Comparativa de datos del backup">
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Colección</DataTableHead>
            <DataTableHead align="right">Datos actuales</DataTableHead>
            <DataTableHead align="right">Datos del backup</DataTableHead>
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
                className="py-2.5 tabular-nums text-ink-secondary"
              >
                {formatIntegerCount(previewResult.currentCounts[item.key])}
              </DataTableCell>
              <DataTableCell
                align="right"
                className="py-2.5 font-semibold tabular-nums text-ink-primary"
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
  );
}

export interface BackupImportPreviewPanelProps {
  selectedFileName: string | null;
  previewResult: PreviewBackupImportResponseDto;
  importError: string | null;
  importErrorDetails: readonly string[];
  isImporting: boolean;
  onClear: () => void;
  onRequestRestore: () => void;
}

export function BackupImportPreviewPanel({
  selectedFileName,
  previewResult,
  importError,
  importErrorDetails,
  isImporting,
  onClear,
  onRequestRestore,
}: BackupImportPreviewPanelProps) {
  return (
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
              {selectedFileName !== null ? ` · ${selectedFileName}` : ""}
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
          onClick={onClear}
          disabled={isImporting}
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
            <BackupRetrocompatBanner
              schemaVersion={previewResult.schemaVersion}
            />
            <BackupCountsTable previewResult={previewResult} />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={onClear}
                disabled={isImporting}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={onRequestRestore}
                disabled={isImporting}
              >
                {isImporting ? "Restaurando..." : "Restaurar copia"}
              </Button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
