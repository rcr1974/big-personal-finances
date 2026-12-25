import { type ChangeEvent, type DragEvent, useCallback, useState } from "react";
import type {
  CsvConflictPolicy,
  CsvGranularity,
} from "@/shared/contracts/enums.contract";
import type { CsvImportPreviewResponseDto } from "@/shared/contracts/instruments.contract";
import {
  MAX_CSV_BYTES,
  readAndValidateCsvFile,
} from "@/ui/components/domain/historical/csv-dialog/csv-dialog.helpers";

function useCsvDropState(processFile: (file: File) => Promise<void>) {
  const [isDragging, setIsDragging] = useState(false);

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file !== undefined) {
      await processFile(file);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file !== undefined) {
      await processFile(file);
    }
  }

  return {
    isDragging,
    setIsDragging,
    handleFileInputChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  };
}

export interface UseCsvSourceInputParams {
  readonly instrumentId: string;
  readonly granularity: CsvGranularity;
  readonly conflictPolicy: CsvConflictPolicy;
  readonly setApiError: (value: string | null) => void;
  readonly setPreview: (value: CsvImportPreviewResponseDto | null) => void;
  readonly runPreview: (args: {
    readonly targetInstrumentId: string;
    readonly content: string;
    readonly nextGranularity: CsvGranularity;
    readonly nextConflictPolicy: CsvConflictPolicy;
  }) => Promise<void>;
}

export function useCsvSourceInput({
  instrumentId,
  granularity,
  conflictPolicy,
  setApiError,
  setPreview,
  runPreview,
}: UseCsvSourceInputParams) {
  const [inputMode, setInputMode] = useState<"file" | "paste">("file");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [csvContent, setCsvContent] = useState("");
  const [pasteDraft, setPasteDraft] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  async function processFile(file: File) {
    setLocalError(null);
    setApiError(null);
    setPreview(null);

    const readResult = await readAndValidateCsvFile(file);
    if (!readResult.ok) {
      setFileName(null);
      setFileSizeBytes(null);
      setCsvContent("");
      setPasteDraft("");
      setLocalError(readResult.error);
      return;
    }

    setFileName(file.name);
    setFileSizeBytes(file.size);
    setCsvContent(readResult.text);
    setPasteDraft(readResult.text);
    await runPreview({
      targetInstrumentId: instrumentId,
      content: readResult.text,
      nextGranularity: granularity,
      nextConflictPolicy: conflictPolicy,
    });
  }

  const dropState = useCsvDropState(processFile);
  const { setIsDragging } = dropState;

  const resetSourceInput = useCallback(() => {
    setInputMode("file");
    setIsDragging(false);
    setFileName(null);
    setFileSizeBytes(null);
    setCsvContent("");
    setPasteDraft("");
    setLocalError(null);
  }, [setIsDragging]);

  async function handlePreviewPastedText() {
    if (pasteDraft.trim().length === 0) {
      setLocalError("Pega el contenido CSV antes de previsualizar.");
      return;
    }
    const byteSize = new Blob([pasteDraft]).size;
    if (byteSize > MAX_CSV_BYTES) {
      setLocalError("El texto CSV supera el tamaño máximo permitido (900 KB).");
      return;
    }
    setLocalError(null);
    setFileName("Texto CSV pegado");
    setFileSizeBytes(byteSize);
    setCsvContent(pasteDraft);
    await runPreview({
      targetInstrumentId: instrumentId,
      content: pasteDraft,
      nextGranularity: granularity,
      nextConflictPolicy: conflictPolicy,
    });
  }

  function handlePasteDraftChange(nextValue: string) {
    setPasteDraft(nextValue);
    setPreview(null);
    if (csvContent.length > 0 && nextValue !== csvContent) {
      setCsvContent("");
    }
    setLocalError(null);
    setApiError(null);
  }

  function handleToggleInputMode() {
    setInputMode((prev) => (prev === "file" ? "paste" : "file"));
    setLocalError(null);
  }

  return {
    ...dropState,
    inputMode,
    fileName,
    fileSizeBytes,
    csvContent,
    pasteDraft,
    localError,
    setLocalError,
    resetSourceInput,
    handlePreviewPastedText,
    handlePasteDraftChange,
    handleToggleInputMode,
  };
}
