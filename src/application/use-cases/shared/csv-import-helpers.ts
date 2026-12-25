import { ValidationError } from "@/domain/errors/DomainError";
import type {
  ParsedCsvResult,
  ParsedCsvRow,
} from "@/domain/services/InstrumentCsvParser";
import type {
  CsvConflictPolicy,
  CsvPreviewRowStatus,
  ReturnSource,
} from "@/shared/contracts/enums.contract";
import type {
  CsvImportPreviewResponseDto,
  CsvPreviewRowDto,
} from "@/shared/contracts/instruments.contract";

export function buildCsvImportPreviewResponse(
  parsedCsv: ParsedCsvResult,
  existingSourceByPeriod: ReadonlyMap<string, ReturnSource>,
  conflictPolicy: CsvConflictPolicy,
): CsvImportPreviewResponseDto {
  let newCount = 0;
  let overwriteCount = 0;
  let skippedCount = 0;
  let ignoredEmptyCount = 0;
  let errorCount = 0;

  const previewRows: CsvPreviewRowDto[] = parsedCsv.rows.map((row) => {
    const existingSource = existingSourceByPeriod.get(row.period) ?? null;

    if (row.kind === "error") {
      errorCount += 1;
      return {
        lineNumber: row.lineNumber,
        period: row.period,
        closePrice: row.closePrice,
        returnBps: row.returnBps,
        status: "error",
        existingSource,
        errorMessage: row.errorMessage,
      };
    }

    if (row.kind === "ignored_empty") {
      ignoredEmptyCount += 1;
      return {
        lineNumber: row.lineNumber,
        period: row.period,
        closePrice: null,
        returnBps: null,
        status: "ignored_empty",
        existingSource,
        errorMessage: null,
      };
    }

    let status: CsvPreviewRowStatus;
    if (existingSource === null) {
      status = "new";
      newCount += 1;
    } else if (conflictPolicy === "skip_conflicts") {
      status = "skipped";
      skippedCount += 1;
    } else {
      status = "overwrite";
      overwriteCount += 1;
    }

    return {
      lineNumber: row.lineNumber,
      period: row.period,
      closePrice: row.closePrice,
      returnBps: row.returnBps,
      status,
      existingSource,
      errorMessage: null,
    };
  });

  const validCount = newCount + overwriteCount + skippedCount;
  const errors = [...parsedCsv.errors];
  if (
    errors.length === 0 &&
    errorCount === 0 &&
    parsedCsv.detectedGranularity !== null &&
    validCount === 0
  ) {
    errors.push(
      "El archivo CSV no contiene ninguna fila válida para importar.",
    );
  }

  const isValid =
    errors.length === 0 &&
    errorCount === 0 &&
    parsedCsv.detectedGranularity !== null &&
    validCount > 0;

  return {
    isValid,
    detectedFormat: parsedCsv.detectedFormat,
    detectedGranularity: parsedCsv.detectedGranularity,
    totalDataRows: parsedCsv.totalDataRows,
    validCount,
    newCount,
    overwriteCount,
    skippedCount,
    ignoredEmptyCount,
    errorCount,
    rows: previewRows,
    errors,
  };
}

export function extractImportableCsvRows(parsedCsv: ParsedCsvResult): {
  readonly validRows: ParsedCsvRow[];
  readonly ignoredEmptyCount: number;
} {
  const errorRows = parsedCsv.rows.filter((row) => row.kind === "error");
  if (parsedCsv.errors.length > 0 || errorRows.length > 0) {
    throw new ValidationError(
      "El archivo CSV contiene errores bloqueantes y no se puede importar.",
      {
        errors: parsedCsv.errors,
        errorCount: errorRows.length,
      },
    );
  }

  const validRows = parsedCsv.rows.filter((row) => row.kind === "valid");
  const ignoredEmptyCount = parsedCsv.rows.filter(
    (row) => row.kind === "ignored_empty",
  ).length;

  if (validRows.length === 0) {
    throw new ValidationError(
      "El archivo CSV no contiene ninguna fila válida para importar.",
    );
  }

  return { validRows, ignoredEmptyCount };
}

export function filterCsvRowsByExistingPeriods(
  validRows: readonly ParsedCsvRow[],
  existingPeriods: ReadonlySet<string>,
): {
  readonly rowsToPersist: ParsedCsvRow[];
  readonly skippedCount: number;
} {
  let skippedCount = 0;
  const rowsToPersist = validRows.filter((row) => {
    if (existingPeriods.has(row.period)) {
      skippedCount += 1;
      return false;
    }
    return true;
  });
  return { rowsToPersist, skippedCount };
}
