import { ReturnMath } from "@/domain/services/ReturnMath";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  CsvDetectedFormat,
  CsvGranularity,
} from "@/shared/contracts/enums.contract";

const MAX_CSV_DATA_ROWS = 5000;
const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;
const MAX_ERROR_SNIPPET_LENGTH = 60;

function truncateSnippet(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= MAX_ERROR_SNIPPET_LENGTH) {
    return trimmed;
  }
  return `${trimmed.slice(0, MAX_ERROR_SNIPPET_LENGTH)}…`;
}

export interface ParsedCsvRow {
  readonly lineNumber: number;
  readonly period: string;
  readonly closePrice: string | null;
  readonly returnBps: number | null;
  readonly kind: "valid" | "ignored_empty" | "error";
  readonly errorMessage: string | null;
}

export interface ParsedCsvResult {
  readonly detectedFormat: CsvDetectedFormat | null;
  readonly detectedGranularity: "annual" | "monthly" | null;
  readonly totalDataRows: number;
  readonly rows: readonly ParsedCsvRow[];
  readonly errors: readonly string[];
}

interface RawLine {
  readonly lineNumber: number;
  readonly text: string;
}

interface HeaderColumns {
  readonly dateIndex: number;
  readonly dateHeaderNormalized: string;
  readonly priceIndex: number | null;
  readonly hasAdjustedPrice: boolean;
  readonly returnIndex: number | null;
  readonly hasInvestingColumns: boolean;
}

const DATE_HEADER_ALIASES = new Set([
  "fecha",
  "date",
  "mes",
  "month",
  "periodo",
  "period",
  "yearmonth",
  "year_month",
  "year-month",
  "ano",
  "anio",
  "year",
]);

const ANNUAL_DATE_HEADERS = new Set(["ano", "anio", "year"]);

const ADJUSTED_PRICE_HEADER_ALIASES = new Set([
  "adj close",
  "adj. close",
  "adj_close",
  "adjclose",
  "adjusted close",
  "adjusted_close",
  "adjustedclose",
  "cierre ajustado",
]);

const PRICE_HEADER_ALIASES = new Set([
  "ultimo",
  "last",
  "close",
  "cierre",
  "precio",
  "precio cierre",
  "precio de cierre",
  "price",
  "valor liquidativo",
  "vl",
  "nav",
  "close_price",
  "closeprice",
]);

const RETURN_HEADER_ALIASES = new Set([
  "% var.",
  "% var",
  "var. %",
  "var %",
  "var%",
  "var",
  "change %",
  "change%",
  "variacion",
  "variacion %",
  "variacion (%)",
  "rentabilidad",
  "rentabilidad %",
  "rentabilidad (%)",
  "rentabilidad anual",
  "rentabilidad anual (%)",
  "return",
  "return %",
  "return (%)",
  "return_pct",
  "returnpct",
]);

const INVESTING_EXTRA_HEADERS = new Set([
  "apertura",
  "open",
  "maximo",
  "high",
  "minimo",
  "low",
  "vol.",
  "vol",
  "volume",
]);

const EMPTY_NA_TOKENS = new Set([
  "",
  "-",
  "\u2013",
  "\u2014",
  "\u2212",
  "n/d",
  "n/a",
  "nd",
  "na",
  "null",
]);

const MONTH_NAME_TO_NUMBER: Readonly<Record<string, number>> = {
  // Español
  ene: 1,
  enero: 1,
  feb: 2,
  febrero: 2,
  mar: 3,
  marzo: 3,
  abr: 4,
  abril: 4,
  may: 5,
  mayo: 5,
  jun: 6,
  junio: 6,
  jul: 7,
  julio: 7,
  ago: 8,
  agosto: 8,
  sep: 9,
  sept: 9,
  septiembre: 9,
  set: 9,
  setiembre: 9,
  oct: 10,
  octubre: 10,
  nov: 11,
  noviembre: 11,
  dic: 12,
  diciembre: 12,
  // Inglés
  jan: 1,
  january: 1,
  february: 2,
  march: 3,
  apr: 4,
  april: 4,
  june: 6,
  july: 7,
  aug: 8,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  dec: 12,
  december: 12,
};

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeHeader(raw: string): string {
  return stripDiacritics(raw).trim().toLowerCase().replace(/\s+/g, " ");
}

function isEmptyOrNaToken(raw: string | undefined): boolean {
  if (raw === undefined) {
    return true;
  }
  return EMPTY_NA_TOKENS.has(raw.trim().toLowerCase());
}

function splitNonEmptyLines(csvContent: string): RawLine[] {
  const withoutBom = csvContent.startsWith("\uFEFF")
    ? csvContent.slice(1)
    : csvContent;
  const normalized = withoutBom.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rawLines = normalized.split("\n");
  const result: RawLine[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const text = rawLines[i] ?? "";
    if (text.trim().length > 0) {
      result.push({ lineNumber: i + 1, text });
    }
  }

  return result;
}

function detectDelimiter(headerLine: string): "," | ";" {
  let inQuotes = false;
  let commaCount = 0;
  let semicolonCount = 0;

  for (let i = 0; i < headerLine.length; i += 1) {
    const ch = headerLine[i];
    if (ch === '"') {
      if (inQuotes && headerLine[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ",") {
        commaCount += 1;
      } else if (ch === ";") {
        semicolonCount += 1;
      }
    }
  }

  return semicolonCount > commaCount ? ";" : ",";
}

function parseCsvLine(
  line: string,
  delimiter: "," | ";",
):
  | { readonly ok: true; readonly fields: readonly string[] }
  | { readonly ok: false; readonly error: string } {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  let fieldStarted = false;
  let justClosedQuote = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? "";

    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
          justClosedQuote = true;
        }
      } else {
        current += ch;
      }
      continue;
    }

    if (justClosedQuote) {
      if (ch === delimiter) {
        fields.push(current);
        current = "";
        fieldStarted = false;
        justClosedQuote = false;
        continue;
      }
      if (ch === " " || ch === "\t") {
        continue;
      }
      return {
        ok: false,
        error: "Caracteres inesperados tras comillas de cierre en la fila CSV.",
      };
    }

    if (!fieldStarted && (ch === " " || ch === "\t")) {
      continue;
    }

    if (!fieldStarted && ch === '"') {
      inQuotes = true;
      fieldStarted = true;
      continue;
    }

    if (ch === delimiter) {
      fields.push(current);
      current = "";
      fieldStarted = false;
      continue;
    }

    if (ch === '"') {
      return {
        ok: false,
        error: "Comilla doble inesperada dentro de un campo CSV sin comillas.",
      };
    }

    current += ch;
    fieldStarted = true;
  }

  if (inQuotes) {
    return {
      ok: false,
      error: "Comilla doble sin cerrar en la fila CSV.",
    };
  }

  fields.push(current);
  return { ok: true, fields };
}

function resolveHeaderColumns(
  headers: readonly string[],
): HeaderColumns | null {
  let dateIndex: number | null = null;
  let dateHeaderNormalized = "";
  let adjustedPriceIndex: number | null = null;
  let fallbackPriceIndex: number | null = null;
  let returnIndex: number | null = null;
  let investingExtraCount = 0;

  for (let i = 0; i < headers.length; i += 1) {
    const norm = normalizeHeader(headers[i] ?? "");
    if (dateIndex === null && DATE_HEADER_ALIASES.has(norm)) {
      dateIndex = i;
      dateHeaderNormalized = norm;
      continue;
    }
    if (adjustedPriceIndex === null && ADJUSTED_PRICE_HEADER_ALIASES.has(norm)) {
      adjustedPriceIndex = i;
      continue;
    }
    if (fallbackPriceIndex === null && PRICE_HEADER_ALIASES.has(norm)) {
      fallbackPriceIndex = i;
      continue;
    }
    if (returnIndex === null && RETURN_HEADER_ALIASES.has(norm)) {
      returnIndex = i;
      continue;
    }
    if (INVESTING_EXTRA_HEADERS.has(norm)) {
      investingExtraCount += 1;
    }
  }

  const priceIndex = adjustedPriceIndex ?? fallbackPriceIndex;
  if (dateIndex === null || (priceIndex === null && returnIndex === null)) {
    return null;
  }

  return {
    dateIndex,
    dateHeaderNormalized,
    priceIndex,
    hasAdjustedPrice: adjustedPriceIndex !== null,
    returnIndex,
    hasInvestingColumns: investingExtraCount >= 2,
  };
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function isValidAnalysisYear(year: number): boolean {
  return (
    Number.isSafeInteger(year) &&
    year >= MIN_ANALYSIS_YEAR &&
    year <= MAX_ANALYSIS_YEAR
  );
}

function parseAnnualPeriod(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) {
    return null;
  }
  const year = Number.parseInt(trimmed, 10);
  if (!isValidAnalysisYear(year)) {
    return null;
  }
  return String(year);
}

function parseMonthlyPeriod(
  raw: string,
): { readonly yearMonth: string; readonly isMonthNameFormat: boolean } | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 32) {
    return null;
  }

  // 1. YYYY-MM
  const ymMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(trimmed);
  if (ymMatch !== null && ymMatch[1] !== undefined && ymMatch[2] !== undefined) {
    const year = Number.parseInt(ymMatch[1], 10);
    const month = Number.parseInt(ymMatch[2], 10);
    if (!isValidAnalysisYear(year)) {
      return null;
    }
    return {
      yearMonth: YearMonth.of(year, month).toString(),
      isMonthNameFormat: false,
    };
  }

  // 2. YYYY-MM-DD
  const isoMatch = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(
    trimmed,
  );
  if (
    isoMatch !== null &&
    isoMatch[1] !== undefined &&
    isoMatch[2] !== undefined &&
    isoMatch[3] !== undefined
  ) {
    const year = Number.parseInt(isoMatch[1], 10);
    const month = Number.parseInt(isoMatch[2], 10);
    const day = Number.parseInt(isoMatch[3], 10);
    if (!isValidAnalysisYear(year) || day > daysInMonth(year, month)) {
      return null;
    }
    return {
      yearMonth: YearMonth.of(year, month).toString(),
      isMonthNameFormat: false,
    };
  }

  // 3. MM/YYYY, MM-YYYY, MM.YYYY
  const myMatch = /^(0?[1-9]|1[0-2])[/.-](\d{4})$/.exec(trimmed);
  if (myMatch !== null && myMatch[1] !== undefined && myMatch[2] !== undefined) {
    const month = Number.parseInt(myMatch[1], 10);
    const year = Number.parseInt(myMatch[2], 10);
    if (!isValidAnalysisYear(year)) {
      return null;
    }
    return {
      yearMonth: YearMonth.of(year, month).toString(),
      isMonthNameFormat: false,
    };
  }

  // 4. DD.MM.YYYY o DD/MM/YYYY
  const dmyMatch = /^(0?[1-9]|[12]\d|3[01])[./](0?[1-9]|1[0-2])[./](\d{4})$/.exec(
    trimmed,
  );
  if (
    dmyMatch !== null &&
    dmyMatch[1] !== undefined &&
    dmyMatch[2] !== undefined &&
    dmyMatch[3] !== undefined
  ) {
    const day = Number.parseInt(dmyMatch[1], 10);
    const month = Number.parseInt(dmyMatch[2], 10);
    const year = Number.parseInt(dmyMatch[3], 10);
    if (!isValidAnalysisYear(year) || day > daysInMonth(year, month)) {
      return null;
    }
    return {
      yearMonth: YearMonth.of(year, month).toString(),
      isMonthNameFormat: false,
    };
  }

  // 5. Mes texto + Año: "Dic 2026", "Ene 2026", "Dec 2026", "Dic. 2026", "Dic-2026", "Dic/2026"
  const normalized = stripDiacritics(trimmed).toLowerCase();
  const textMonthMatch = /^([a-z]+)\.?(?:\s*[-/]\s*|\s+)(\d{4})$/.exec(
    normalized,
  );
  if (
    textMonthMatch !== null &&
    textMonthMatch[1] !== undefined &&
    textMonthMatch[2] !== undefined
  ) {
    const month = MONTH_NAME_TO_NUMBER[textMonthMatch[1]];
    const year = Number.parseInt(textMonthMatch[2], 10);
    if (month !== undefined && isValidAnalysisYear(year)) {
      return {
        yearMonth: YearMonth.of(year, month).toString(),
        isMonthNameFormat: true,
      };
    }
  }

  return null;
}

function detectGranularityAndFormat(
  requestedGranularity: CsvGranularity,
  columns: HeaderColumns,
  sampleDateValues: readonly string[],
): {
  readonly detectedGranularity: "annual" | "monthly";
  readonly detectedFormat: CsvDetectedFormat;
} {
  let annualDateMatches = 0;
  let monthlyDateMatches = 0;
  let monthNameMatches = 0;

  for (const sample of sampleDateValues) {
    if (parseAnnualPeriod(sample) !== null) {
      annualDateMatches += 1;
    }
    const monthly = parseMonthlyPeriod(sample);
    if (monthly !== null) {
      monthlyDateMatches += 1;
      if (monthly.isMonthNameFormat) {
        monthNameMatches += 1;
      }
    }
  }

  const isInvestingStyle =
    !columns.hasAdjustedPrice &&
    ((columns.hasInvestingColumns && columns.returnIndex !== null) ||
      (monthNameMatches > 0 &&
        columns.priceIndex !== null &&
        columns.returnIndex !== null));

  if (requestedGranularity === "annual") {
    return {
      detectedGranularity: "annual",
      detectedFormat: "annual",
    };
  }

  if (requestedGranularity === "monthly") {
    return {
      detectedGranularity: "monthly",
      detectedFormat: isInvestingStyle ? "investing_monthly" : "generic_monthly",
    };
  }

  // Autodetección ("auto")
  if (
    columns.priceIndex === null &&
    (ANNUAL_DATE_HEADERS.has(columns.dateHeaderNormalized) ||
      (annualDateMatches > 0 && monthlyDateMatches === 0))
  ) {
    return {
      detectedGranularity: "annual",
      detectedFormat: "annual",
    };
  }

  if (annualDateMatches > 0 && monthlyDateMatches === 0 && columns.returnIndex !== null) {
    return {
      detectedGranularity: "annual",
      detectedFormat: "annual",
    };
  }

  return {
    detectedGranularity: "monthly",
    detectedFormat: isInvestingStyle ? "investing_monthly" : "generic_monthly",
  };
}

function parse(
  csvContent: string,
  granularity: CsvGranularity = "auto",
): ParsedCsvResult {
  const lines = splitNonEmptyLines(csvContent);
  if (lines.length === 0) {
    return {
      detectedFormat: null,
      detectedGranularity: null,
      totalDataRows: 0,
      rows: [],
      errors: ["El archivo CSV está vacío."],
    };
  }

  const headerLine = lines[0];
  if (headerLine === undefined) {
    return {
      detectedFormat: null,
      detectedGranularity: null,
      totalDataRows: 0,
      rows: [],
      errors: ["El archivo CSV está vacío."],
    };
  }

  const delimiter = detectDelimiter(headerLine.text);
  const parsedHeader = parseCsvLine(headerLine.text, delimiter);
  if (!parsedHeader.ok) {
    return {
      detectedFormat: null,
      detectedGranularity: null,
      totalDataRows: 0,
      rows: [],
      errors: [`Línea ${headerLine.lineNumber}: ${parsedHeader.error}`],
    };
  }

  const columns = resolveHeaderColumns(parsedHeader.fields);
  if (columns === null) {
    return {
      detectedFormat: null,
      detectedGranularity: null,
      totalDataRows: 0,
      rows: [],
      errors: [
        "No se reconocen las cabeceras del archivo CSV. Incluye una columna de fecha/año (Fecha, Año, Periodo) y al menos Último/Precio o % var./Rentabilidad.",
      ],
    };
  }

  const dataLines = lines.slice(1);
  if (dataLines.length === 0) {
    return {
      detectedFormat: null,
      detectedGranularity: null,
      totalDataRows: 0,
      rows: [],
      errors: ["El archivo CSV no contiene filas de datos tras la cabecera."],
    };
  }

  if (dataLines.length > MAX_CSV_DATA_ROWS) {
    return {
      detectedFormat: null,
      detectedGranularity: null,
      totalDataRows: dataLines.length,
      rows: [],
      errors: [
        "El archivo CSV supera el límite máximo de seguridad de 5.000 filas de datos.",
      ],
    };
  }

  // Muestra de fechas de las primeras 20 líneas válidas para autodetectar formato
  const sampleDateValues: string[] = [];
  for (let i = 0; i < dataLines.length && sampleDateValues.length < 20; i += 1) {
    const sampleLine = dataLines[i];
    if (sampleLine === undefined) {
      continue;
    }
    const parsed = parseCsvLine(sampleLine.text, delimiter);
    if (parsed.ok) {
      const dateVal = parsed.fields[columns.dateIndex]?.trim() ?? "";
      if (dateVal.length > 0) {
        sampleDateValues.push(dateVal);
      }
    }
  }

  const { detectedGranularity, detectedFormat } = detectGranularityAndFormat(
    granularity,
    columns,
    sampleDateValues,
  );

  if (detectedGranularity === "annual" && columns.returnIndex === null) {
    return {
      detectedFormat: "annual",
      detectedGranularity: "annual",
      totalDataRows: dataLines.length,
      rows: [],
      errors: [
        "El formato anual requiere una columna de rentabilidad (% var. o Rentabilidad).",
      ],
    };
  }

  const rows: ParsedCsvRow[] = [];
  const errors: string[] = [];
  const seenPeriods = new Map<string, number>();

  for (const dataLine of dataLines) {
    const parsedLine = parseCsvLine(dataLine.text, delimiter);
    if (!parsedLine.ok) {
      const message = `Línea ${dataLine.lineNumber}: ${parsedLine.error}`;
      errors.push(message);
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

    if (parsedLine.fields.length > parsedHeader.fields.length) {
      const hasNonEmptyExtra = parsedLine.fields
        .slice(parsedHeader.fields.length)
        .some((field) => field.trim().length > 0);
      if (hasNonEmptyExtra) {
        const errMsg = `Número de columnas (${parsedLine.fields.length}) superior al de la cabecera (${parsedHeader.fields.length}). Si usas coma decimal, entrecomilla los valores o utiliza separador ";".`;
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

    if (detectedGranularity === "annual") {
      const period = parseAnnualPeriod(rawDate);
      if (period === null) {
        const snippet = truncateSnippet(rawDate);
        const errMsg = `Año no válido ("${snippet}"). Formato esperado: YYYY (1900–2100).`;
        errors.push(`Línea ${dataLine.lineNumber}: ${errMsg}`);
        rows.push({
          lineNumber: dataLine.lineNumber,
          period: snippet,
          closePrice: null,
          returnBps: null,
          kind: "error",
          errorMessage: errMsg,
        });
        continue;
      }

      if (isEmptyOrNaToken(rawReturn)) {
        rows.push({
          lineNumber: dataLine.lineNumber,
          period,
          closePrice: null,
          returnBps: null,
          kind: "ignored_empty",
          errorMessage: null,
        });
        continue;
      }

      let returnBps: number;
      try {
        returnBps = ReturnMath.parsePercentToBps(rawReturn ?? "");
      } catch {
        const errMsg = `Rentabilidad anual no válida ("${truncateSnippet(rawReturn ?? "")}").`;
        errors.push(`Línea ${dataLine.lineNumber}: ${errMsg}`);
        rows.push({
          lineNumber: dataLine.lineNumber,
          period,
          closePrice: null,
          returnBps: null,
          kind: "error",
          errorMessage: errMsg,
        });
        continue;
      }

      const previousLine = seenPeriods.get(period);
      if (previousLine !== undefined) {
        const errMsg = `Periodo duplicado (${period}), ya aparece en la línea ${previousLine}.`;
        errors.push(`Línea ${dataLine.lineNumber}: ${errMsg}`);
        rows.push({
          lineNumber: dataLine.lineNumber,
          period,
          closePrice: null,
          returnBps,
          kind: "error",
          errorMessage: errMsg,
        });
        continue;
      }

      seenPeriods.set(period, dataLine.lineNumber);
      rows.push({
        lineNumber: dataLine.lineNumber,
        period,
        closePrice: null,
        returnBps,
        kind: "valid",
        errorMessage: null,
      });
      continue;
    }

    // Modo mensual ("monthly")
    const parsedMonthlyDate = parseMonthlyPeriod(rawDate);
    if (parsedMonthlyDate === null) {
      const snippet = truncateSnippet(rawDate);
      const errMsg = `Fecha mensual no válida ("${snippet}"). Ejemplos válidos: Dic 2026, 2026-12, 12/2026.`;
      errors.push(`Línea ${dataLine.lineNumber}: ${errMsg}`);
      rows.push({
        lineNumber: dataLine.lineNumber,
        period: snippet,
        closePrice: null,
        returnBps: null,
        kind: "error",
        errorMessage: errMsg,
      });
      continue;
    }

    const period = parsedMonthlyDate.yearMonth;
    const priceEmpty = isEmptyOrNaToken(rawPrice);
    const returnEmpty = isEmptyOrNaToken(rawReturn);

    if (priceEmpty && returnEmpty) {
      rows.push({
        lineNumber: dataLine.lineNumber,
        period,
        closePrice: null,
        returnBps: null,
        kind: "ignored_empty",
        errorMessage: null,
      });
      continue;
    }

    let closePrice: string | null = null;
    if (!priceEmpty) {
      try {
        closePrice = ReturnMath.parseDecimalPriceToText(rawPrice ?? "");
      } catch {
        const errMsg = `Precio de cierre no válido ("${truncateSnippet(rawPrice ?? "")}").`;
        errors.push(`Línea ${dataLine.lineNumber}: ${errMsg}`);
        rows.push({
          lineNumber: dataLine.lineNumber,
          period,
          closePrice: null,
          returnBps: null,
          kind: "error",
          errorMessage: errMsg,
        });
        continue;
      }
    }

    let returnBps: number | null = null;
    if (!returnEmpty) {
      try {
        returnBps = ReturnMath.parsePercentToBps(rawReturn ?? "");
      } catch {
        const errMsg = `Variación mensual no válida ("${truncateSnippet(rawReturn ?? "")}").`;
        errors.push(`Línea ${dataLine.lineNumber}: ${errMsg}`);
        rows.push({
          lineNumber: dataLine.lineNumber,
          period,
          closePrice,
          returnBps: null,
          kind: "error",
          errorMessage: errMsg,
        });
        continue;
      }
    }

    const previousLine = seenPeriods.get(period);
    if (previousLine !== undefined) {
      const errMsg = `Periodo duplicado (${period}), ya aparece en la línea ${previousLine}.`;
      errors.push(`Línea ${dataLine.lineNumber}: ${errMsg}`);
      rows.push({
        lineNumber: dataLine.lineNumber,
        period,
        closePrice,
        returnBps,
        kind: "error",
        errorMessage: errMsg,
      });
      continue;
    }

    seenPeriods.set(period, dataLine.lineNumber);
    rows.push({
      lineNumber: dataLine.lineNumber,
      period,
      closePrice,
      returnBps,
      kind: "valid",
      errorMessage: null,
    });
  }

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
