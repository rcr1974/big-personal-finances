import type {
  CsvDetectedFormat,
  CsvGranularity,
} from "@/shared/contracts/enums.contract";
import { detectGranularityAndFormat } from "./csv-parser/csv-dates";
import {
  resolveHeaderColumns,
  type HeaderColumns,
} from "./csv-parser/csv-headers";
import {
  detectDelimiter,
  hasExtraNonEmptyColumns,
  parseCsvLine,
  splitNonEmptyLines,
  type RawLine,
} from "./csv-parser/csv-lexer";
import {
  collectSampleDateValues,
  parseAnnualDataRow,
  parseMonthlyDataRow,
  type ParsedCsvRow,
} from "./csv-parser/csv-row-parsers";

export type { ParsedCsvRow };

const MAX_CSV_DATA_ROWS = 5000;

export interface ParsedCsvResult {
  readonly detectedFormat: CsvDetectedFormat | null;
  readonly detectedGranularity: "annual" | "monthly" | null;
  readonly totalDataRows: number;
  readonly rows: readonly ParsedCsvRow[];
  readonly errors: readonly string[];
}

function emptyFailure(
  error: string,
  totalDataRows = 0,
  detectedFormat: CsvDetectedFormat | null = null,
  detectedGranularity: "annual" | "monthly" | null = null,
): ParsedCsvResult {
  return {
    detectedFormat,
    detectedGranularity,
    totalDataRows,
    rows: [],
    errors: [error],
  };
}

function parseDataLines(params: {
  readonly dataLines: readonly RawLine[];
  readonly delimiter: "," | ";";
  readonly headerLength: number;
  readonly columns: HeaderColumns;
  readonly detectedGranularity: "annual" | "monthly";
}): { readonly rows: ParsedCsvRow[]; readonly errors: string[] } {
  const { dataLines, delimiter, headerLength, columns, detectedGranularity } =
    params;
  const rows: ParsedCsvRow[] = [];
  const errors: string[] = [];
  const seenPeriods = new Map<string, number>();

  for (const dataLine of dataLines) {
    const parsedLine = parseCsvLine(dataLine.text, delimiter);
    if (!parsedLine.ok) {
      errors.push(`Línea ${dataLine.lineNumber}: ${parsedLine.error}`);
      rows.push({
        lineNumber: dataLine.lineNumber,
        period: "",
        closePrice: null,
        returnBps: null,
        kind: "error",
        errorMessage: parsedLine.error,
      });
      continue;
    }

    if (hasExtraNonEmptyColumns(parsedLine.fields, headerLength)) {
      const errMsg = `Número de columnas (${parsedLine.fields.length}) superior al de la cabecera (${headerLength}). Si usas coma decimal, entrecomilla los valores o utiliza separador ";".`;
      errors.push(`Línea ${dataLine.lineNumber}: ${errMsg}`);
      rows.push({
        lineNumber: dataLine.lineNumber,
        period: (parsedLine.fields[columns.dateIndex] ?? "").trim(),
        closePrice: null,
        returnBps: null,
        kind: "error",
        errorMessage: errMsg,
      });
      continue;
    }

    const rawDate = (parsedLine.fields[columns.dateIndex] ?? "").trim();
    const rawPrice =
      columns.priceIndex !== null
        ? parsedLine.fields[columns.priceIndex]
        : undefined;
    const rawReturn =
      columns.returnIndex !== null
        ? parsedLine.fields[columns.returnIndex]
        : undefined;

    const outcome =
      detectedGranularity === "annual"
        ? parseAnnualDataRow({
            lineNumber: dataLine.lineNumber,
            rawDate,
            rawReturn,
            seenPeriods,
          })
        : parseMonthlyDataRow({
            lineNumber: dataLine.lineNumber,
            rawDate,
            rawPrice,
            rawReturn,
            seenPeriods,
          });

    if (outcome.error !== undefined) {
      errors.push(outcome.error);
    }
    rows.push(outcome.row);
  }

  return { rows, errors };
}

function parse(
  csvContent: string,
  granularity: CsvGranularity = "auto",
): ParsedCsvResult {
  const lines = splitNonEmptyLines(csvContent);
  const headerLine = lines[0];
  if (headerLine === undefined) {
    return emptyFailure("El archivo CSV está vacío.");
  }

  const delimiter = detectDelimiter(headerLine.text);
  const parsedHeader = parseCsvLine(headerLine.text, delimiter);
  if (!parsedHeader.ok) {
    return emptyFailure(`Línea ${headerLine.lineNumber}: ${parsedHeader.error}`);
  }

  const columns = resolveHeaderColumns(parsedHeader.fields);
  if (columns === null) {
    return emptyFailure(
      "No se reconocen las cabeceras del archivo CSV. Incluye una columna de fecha/año (Fecha, Año, Periodo) y al menos Último/Precio o % var./Rentabilidad.",
    );
  }

  const dataLines = lines.slice(1);
  if (dataLines.length === 0) {
    return emptyFailure(
      "El archivo CSV no contiene filas de datos tras la cabecera.",
    );
  }

  if (dataLines.length > MAX_CSV_DATA_ROWS) {
    return emptyFailure(
      "El archivo CSV supera el límite máximo de seguridad de 5.000 filas de datos.",
      dataLines.length,
    );
  }

  const sampleDateValues = collectSampleDateValues(
    dataLines,
    delimiter,
    columns.dateIndex,
  );
  const { detectedGranularity, detectedFormat } = detectGranularityAndFormat(
    granularity,
    columns,
    sampleDateValues,
  );

  if (detectedGranularity === "annual" && columns.returnIndex === null) {
    return emptyFailure(
      "El formato anual requiere una columna de rentabilidad (% var. o Rentabilidad).",
      dataLines.length,
      "annual",
      "annual",
    );
  }

  const { rows, errors } = parseDataLines({
    dataLines,
    delimiter,
    headerLength: parsedHeader.fields.length,
    columns,
    detectedGranularity,
  });

  return {
    detectedFormat,
    detectedGranularity,
    totalDataRows: dataLines.length,
    rows,
    errors,
  };
}

export const InstrumentCsvParser = {
  parse,
} as const;
