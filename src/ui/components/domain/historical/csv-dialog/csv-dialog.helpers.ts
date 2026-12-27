import type {
  CsvConflictPolicy,
  CsvGranularity,
} from "@/shared/contracts/enums.contract";
import type { CsvImportPreviewResponseDto } from "@/shared/contracts/instruments.contract";
import {
  buildAnnualCsvTemplate,
  buildMonthlyCsvTemplate,
  CSV_DETECTED_FORMAT_LABELS,
  type HistoricalInstrumentLike,
  triggerCsvDownload,
} from "@/ui/components/domain/historical/historical-utils";

export const MAX_CSV_BYTES = 900_000;

export type CsvFileReadResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: string };

export async function readCsvFileText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : "");
    };
    reader.onerror = () => {
      reject(new Error("No se pudo leer el archivo CSV."));
    };
    reader.readAsText(file, "utf-8");
  });
}

export async function readAndValidateCsvFile(
  file: File,
): Promise<CsvFileReadResult> {
  if (file.size > MAX_CSV_BYTES) {
    return {
      ok: false,
      error: "El archivo CSV supera el tamaño máximo permitido (900 KB).",
    };
  }

  let text: string;
  try {
    text = await readCsvFileText(file);
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo leer el archivo seleccionado.",
    };
  }

  if (text.trim().length === 0) {
    return {
      ok: false,
      error: "El archivo CSV seleccionado está vacío.",
    };
  }

  return { ok: true, text };
}

export function resolveDefaultInstrumentId(
  instruments: readonly HistoricalInstrumentLike[],
  defaultInstrumentId?: string | null,
): string {
  if (
    defaultInstrumentId !== undefined &&
    defaultInstrumentId !== null &&
    instruments.some((item) => item.id === defaultInstrumentId)
  ) {
    return defaultInstrumentId;
  }
  const firstNonBenchmark = instruments.find((item) => !item.isBenchmark);
  return firstNonBenchmark?.id ?? instruments[0]?.id ?? "";
}

export function getPreviewSummaryText(
  preview: CsvImportPreviewResponseDto,
): string {
  const isAnnual = preview.detectedGranularity === "annual";
  const unitLabel = isAnnual
    ? preview.validCount === 1
      ? "año válido"
      : "años válidos"
    : preview.validCount === 1
      ? "mes válido"
      : "meses válidos";

  const parts = [`${preview.validCount} ${unitLabel}`];

  if (preview.ignoredEmptyCount > 0) {
    parts.push(
      `${preview.ignoredEmptyCount} ${preview.ignoredEmptyCount === 1 ? "N/D ignorado" : "N/D ignorados"}`,
    );
  }
  if (preview.errorCount > 0) {
    parts.push(
      `${preview.errorCount} ${preview.errorCount === 1 ? "error" : "errores"}`,
    );
  }

  return parts.join(" · ");
}

export function isCsvGranularity(value: string): value is CsvGranularity {
  return value === "auto" || value === "monthly" || value === "annual";
}

export function isCsvConflictPolicy(value: string): value is CsvConflictPolicy {
  return (
    value === "overwrite_conflicts" ||
    value === "skip_conflicts" ||
    value === "replace_all"
  );
}

export function downloadCsvTemplate(
  granularity: CsvGranularity,
  detectedGranularity: "monthly" | "annual" | null | undefined,
): void {
  const useAnnual =
    granularity === "annual" ||
    (granularity === "auto" && detectedGranularity === "annual");
  if (useAnnual) {
    triggerCsvDownload(buildAnnualCsvTemplate(), "plantilla_anual_fintrack.csv");
    return;
  }
  triggerCsvDownload(
    buildMonthlyCsvTemplate(),
    "plantilla_mensual_investing_fintrack.csv",
  );
}

export function computeCsvImportDerivedState(params: {
  readonly preview: CsvImportPreviewResponseDto | null;
  readonly isBusy: boolean;
  readonly instrumentId: string;
}) {
  const { preview, isBusy, instrumentId } = params;
  const recordsToImport =
    preview === null ? 0 : preview.newCount + preview.overwriteCount;
  const canImport =
    !isBusy &&
    preview !== null &&
    preview.isValid &&
    preview.detectedGranularity !== null &&
    recordsToImport > 0 &&
    instrumentId.length > 0;
  const autoOptionLabel =
    preview?.detectedFormat !== null && preview?.detectedFormat !== undefined
      ? CSV_DETECTED_FORMAT_LABELS[preview.detectedFormat]
      : "Detección automática";

  return { recordsToImport, canImport, autoOptionLabel };
}
