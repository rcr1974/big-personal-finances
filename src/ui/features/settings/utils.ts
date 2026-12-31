import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import type { DataCountsDto } from "@/shared/contracts/settings.contract";
import { ApiClientError } from "@/ui/api/http-client";

export const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024;

export interface BackupCountRowMeta {
  readonly key: keyof DataCountsDto;
  readonly label: string;
}

export const BACKUP_COUNT_ITEMS: readonly BackupCountRowMeta[] = [
  { key: "accounts", label: "Cuentas" },
  { key: "vehicles", label: "Vehículos de inversión" },
  { key: "monthlyFlows", label: "Flujos mensuales" },
  { key: "valuations", label: "Valoraciones" },
  { key: "transactions", label: "Movimientos de capital" },
  { key: "goals", label: "Objetivos anuales" },
  { key: "bucketTargets", label: "Objetivos de cubos" },
  { key: "analysisInstruments", label: "Instrumentos de análisis" },
  { key: "instrumentAnnualReturns", label: "Rentabilidades anuales" },
  { key: "instrumentMonthlyReturns", label: "Registros mensuales" },
  { key: "watchlistInstruments", label: "Watchlist · Instrumentos" },
  { key: "watchlistLinks", label: "Watchlist · Enlaces" },
  { key: "watchlistTags", label: "Watchlist · Etiquetas" },
  { key: "watchlistAnnualReturns", label: "Watchlist · Retornos anuales" },
  { key: "watchlistMonthlyReturns", label: "Watchlist · Series mensuales" },
  { key: "instrumentXraySnapshots", label: "Snapshots X-Ray" },
  { key: "instrumentDividendSnapshots", label: "Snapshots de dividendos" },
  { key: "stressTestAssumptions", label: "Test de estrés · Supuestos" },
  { key: "stressTestCustomCrises", label: "Test de estrés · Crisis personalizadas" },
  { key: "catalogOptions", label: "Catálogos de tipos" },
  { key: "retirementScenarios", label: "Plan de jubilación · Escenarios" },
  { key: "marketFundSheets", label: "Fichas de mercado (Yahoo)" },
  {
    key: "marketFundMonthlyQuotes",
    label: "Cotizaciones mensuales de mercado",
  },
];

const INTEGER_FORMATTER = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 0,
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatIntegerCount(value: number): string {
  return INTEGER_FORMATTER.format(value);
}

export function formatBackupDateTime(isoDateTime: string): string {
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) {
    return isoDateTime;
  }
  return DATE_TIME_FORMATTER.format(parsed);
}

export function buildBackupFilename(exportedAtIso: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(exportedAtIso);
  if (match !== null && match[1] !== undefined) {
    return `finanzas-backup-${match[1]}.json`;
  }

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `finanzas-backup-${year}-${month}-${day}.json`;
}

export function triggerJsonDownload(
  payload: BackupFileDto,
  filename: string,
): void {
  const serialized = JSON.stringify(payload, null, 2);
  const blob = new Blob([serialized], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(
        new Error(
          "No se pudo leer el archivo seleccionado como texto UTF-8.",
        ),
      );
    };
    reader.onerror = () => {
      reject(new Error("No se pudo leer el archivo seleccionado."));
    };
    reader.readAsText(file, "utf-8");
  });
}

export type ParseBackupJsonResult =
  | { readonly ok: true; readonly data: unknown }
  | { readonly ok: false; readonly error: string };

export function parseBackupJsonText(rawText: string): ParseBackupJsonResult {
  if (rawText.trim().length === 0) {
    return {
      ok: false,
      error: "El archivo seleccionado está vacío.",
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error:
        "El archivo no contiene un JSON válido. Comprueba que no esté corrupto.",
    };
  }
}

export function extractApiValidationErrors(error: unknown): string[] {
  if (!(error instanceof ApiClientError)) {
    return [];
  }

  const rawErrors = error.details?.["errors"];
  if (!Array.isArray(rawErrors)) {
    return [];
  }

  return rawErrors.filter((item): item is string => typeof item === "string");
}

export function getSettingsErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}
