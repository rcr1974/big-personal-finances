import { type ChangeEvent, useState } from "react";
import { toast } from "sonner";
import type { PreviewBackupImportResponseDto } from "@/shared/contracts/backup.contract";
import {
  useExportBackup,
  useImportBackup,
  usePreviewBackupImport,
} from "@/ui/api/settings.api";
import {
  buildBackupFilename,
  extractApiValidationErrors,
  getSettingsErrorMessage,
  MAX_BACKUP_FILE_BYTES,
  parseBackupJsonText,
  readFileAsText,
  triggerJsonDownload,
} from "@/ui/features/settings/utils";

type FileReadResult =
  | { readonly ok: true; readonly data: unknown }
  | { readonly ok: false; readonly error: string };

async function readAndParseBackupFile(file: File): Promise<FileReadResult> {
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    return {
      ok: false,
      error: "El archivo supera el tamaño máximo permitido (10 MB).",
    };
  }

  let rawText: string;
  try {
    rawText = await readFileAsText(file);
  } catch (error) {
    return {
      ok: false,
      error: getSettingsErrorMessage(
        error,
        "No se pudo leer el archivo seleccionado.",
      ),
    };
  }

  return parseBackupJsonText(rawText);
}

function useBackupExportAction() {
  const exportMutation = useExportBackup();
  const [exportError, setExportError] = useState<string | null>(null);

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

  return {
    exportError,
    isExporting: exportMutation.isPending,
    handleExport,
  };
}

export function useBackupCardController() {
  const exportAction = useBackupExportAction();
  const previewMutation = usePreviewBackupImport();
  const importMutation = useImportBackup();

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

    clearImportState();
    setSelectedFileName(file.name);
    setIsReadingFile(true);
    const parsed = await readAndParseBackupFile(file);
    setIsReadingFile(false);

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

  return {
    ...exportAction,
    selectedFileName,
    localFileError,
    previewApiError,
    previewResult,
    importError,
    importErrorDetails,
    confirmImportOpen,
    setConfirmImportOpen,
    isImporting: importMutation.isPending,
    isAnalyzing,
    isBusy:
      exportAction.isExporting || isAnalyzing || importMutation.isPending,
    clearImportState,
    retryPreview: () => {
      if (parsedPayload !== null) {
        void runPreview(parsedPayload);
      }
    },
    handleFileChange,
    handleConfirmImport,
  };
}
