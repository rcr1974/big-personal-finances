import { MAX_XRAY_PASTE_LINES } from "@/shared/contracts/xray.contract";
import { parsePercentInputToBps } from "./percent";

const MAX_HOLDING_NAME_LENGTH = 120;
const MAX_HOLDING_SYMBOL_LENGTH = 24;
const MIN_HOLDING_WEIGHT_BPS = 1;
const MAX_HOLDING_WEIGHT_BPS = 10_000;

const DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const TRAILING_WEIGHT_TOKEN_REGEX = /^[+-]?\d[\d.,]*%?$/;
const WHITESPACE_CHAR_REGEX = /\s/;
const DECIMAL_TAIL_REGEX = /^\d+%?$/;
const DIGIT_CHAR_REGEX = /\d/;

const HEADER_LABEL_TOKENS = new Set([
  "posicion",
  "nombre",
  "empresa",
  "compania",
  "valor",
  "activo",
  "holding",
  "name",
  "company",
  "security",
  "ticker",
  "simbolo",
  "symbol",
  "codigo",
  "peso",
  "peso %",
  "peso%",
  "weight",
  "weight %",
  "weight%",
  "porcentaje",
  "%",
]);

export interface ParsedXRayHoldingPasteItem {
  readonly lineNumber: number;
  readonly symbol: string | null;
  readonly name: string;
  readonly weightBps: number;
}

export interface XRayHoldingPasteError {
  readonly lineNumber: number;
  readonly rawLine: string;
  readonly message: string;
}

export interface ParseXRayHoldingsPasteResult {
  readonly items: readonly ParsedXRayHoldingPasteItem[];
  readonly errors: readonly XRayHoldingPasteError[];
  readonly totalWeightBps: number;
  readonly skippedHeadersCount: number;
}

function unquoteCell(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    trimmed.startsWith('"') &&
    trimmed.endsWith('"')
  ) {
    return trimmed.slice(1, -1).replaceAll('""', '"').trim();
  }
  return trimmed;
}

function splitDelimitedQuoted(
  line: string,
  delimiter: string,
  preserveDecimalComma: boolean,
): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? "";
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }

    if (!inQuotes && ch === delimiter) {
      const prev = line[i - 1] ?? "";
      const rest = line.slice(i + 1).trim();
      const isDecimalComma =
        preserveDecimalComma &&
        delimiter === "," &&
        DIGIT_CHAR_REGEX.test(prev) &&
        DECIMAL_TAIL_REGEX.test(rest);
      if (!isDecimalComma) {
        cells.push(unquoteCell(current));
        current = "";
        continue;
      }
    }

    current += ch;
  }

  cells.push(unquoteCell(current));
  return cells;
}

function splitTrailingWeight(line: string): [string, string] | null {
  let splitIndex = line.length - 1;
  while (splitIndex >= 0 && !WHITESPACE_CHAR_REGEX.test(line[splitIndex] ?? "")) {
    splitIndex -= 1;
  }
  if (splitIndex <= 0) {
    return null;
  }
  const weightToken = line.slice(splitIndex + 1);
  if (!TRAILING_WEIGHT_TOKEN_REGEX.test(weightToken)) {
    return null;
  }
  const namePart = line.slice(0, splitIndex).trimEnd();
  if (namePart.length === 0) {
    return null;
  }
  return [unquoteCell(namePart), unquoteCell(weightToken)];
}

function splitLineColumns(line: string): string[] {
  if (line.includes(";")) {
    return splitDelimitedQuoted(line, ";", false);
  }
  if (line.includes("\t")) {
    return splitDelimitedQuoted(line, "\t", false);
  }
  if (line.includes("|")) {
    return splitDelimitedQuoted(line, "|", false);
  }
  if (line.includes(",")) {
    const commaCells = splitDelimitedQuoted(line, ",", true);
    if (commaCells.length >= 2) {
      return commaCells;
    }
  }

  const multiSpaceCells = line
    .split(/\s{2,}/)
    .map((cell) => unquoteCell(cell))
    .filter((cell) => cell.length > 0);
  if (multiSpaceCells.length >= 2) {
    return multiSpaceCells;
  }

  const trailingPair = splitTrailingWeight(line);
  if (trailingPair !== null) {
    return trailingPair;
  }

  return [unquoteCell(line)];
}

function normalizeHeaderToken(cell: string): string {
  return cell
    .normalize("NFD")
    .replace(DIACRITICS_REGEX, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function isHeaderRow(columns: readonly string[]): boolean {
  if (columns.length < 2 || columns.length > 3) {
    return false;
  }
  const weightCell = columns[columns.length - 1] ?? "";
  if (parsePercentInputToBps(weightCell) !== null) {
    return false;
  }
  return columns.every((cell) =>
    HEADER_LABEL_TOKENS.has(normalizeHeaderToken(cell)),
  );
}

function parseSymbolCell(
  rawSymbol: string,
): { readonly ok: true; readonly symbol: string | null } | { readonly ok: false; readonly message: string } {
  const trimmed = rawSymbol.trim();
  if (trimmed.length === 0 || trimmed === "-") {
    return { ok: true, symbol: null };
  }
  if (/\s/.test(trimmed)) {
    return {
      ok: false,
      message: "El ticker no puede contener espacios.",
    };
  }
  if (trimmed.length > MAX_HOLDING_SYMBOL_LENGTH) {
    return {
      ok: false,
      message: `El ticker supera el máximo de ${MAX_HOLDING_SYMBOL_LENGTH} caracteres.`,
    };
  }
  return { ok: true, symbol: trimmed.toUpperCase() };
}

type LineParseOutcome =
  | { readonly kind: "header" }
  | { readonly kind: "item"; readonly item: ParsedXRayHoldingPasteItem }
  | { readonly kind: "error"; readonly error: XRayHoldingPasteError };

function parseSingleLine(
  trimmedLine: string,
  lineNumber: number,
): LineParseOutcome {
  const columns = splitLineColumns(trimmedLine);

  if (isHeaderRow(columns)) {
    return { kind: "header" };
  }

  if (columns.length !== 2 && columns.length !== 3) {
    return {
      kind: "error",
      error: {
        lineNumber,
        rawLine: trimmedLine,
        message: "Usa el formato «Ticker; Nombre; Peso%» o «Nombre; Peso%».",
      },
    };
  }

  let symbol: string | null = null;
  let rawName: string;
  let rawWeight: string;

  if (columns.length === 3) {
    const symbolResult = parseSymbolCell(columns[0] ?? "");
    if (!symbolResult.ok) {
      return {
        kind: "error",
        error: {
          lineNumber,
          rawLine: trimmedLine,
          message: symbolResult.message,
        },
      };
    }
    symbol = symbolResult.symbol;
    rawName = columns[1] ?? "";
    rawWeight = columns[2] ?? "";
  } else {
    rawName = columns[0] ?? "";
    rawWeight = columns[1] ?? "";
  }

  const name = rawName.trim();
  if (name.length === 0) {
    return {
      kind: "error",
      error: {
        lineNumber,
        rawLine: trimmedLine,
        message: "El nombre de la posición no puede estar vacío.",
      },
    };
  }
  if (name.length > MAX_HOLDING_NAME_LENGTH) {
    return {
      kind: "error",
      error: {
        lineNumber,
        rawLine: trimmedLine,
        message: `El nombre supera el máximo de ${MAX_HOLDING_NAME_LENGTH} caracteres.`,
      },
    };
  }

  const weightBps = parsePercentInputToBps(rawWeight);
  if (
    weightBps === null ||
    weightBps < MIN_HOLDING_WEIGHT_BPS ||
    weightBps > MAX_HOLDING_WEIGHT_BPS
  ) {
    return {
      kind: "error",
      error: {
        lineNumber,
        rawLine: trimmedLine,
        message: "El peso debe ser un porcentaje entre 0,01% y 100,00%.",
      },
    };
  }

  return {
    kind: "item",
    item: {
      lineNumber,
      symbol,
      name,
      weightBps,
    },
  };
}

export function parseXRayHoldingsPaste(
  rawText: string,
): ParseXRayHoldingsPasteResult {
  const lines = rawText.split(/\r?\n/);
  const items: ParsedXRayHoldingPasteItem[] = [];
  const errors: XRayHoldingPasteError[] = [];
  let totalWeightBps = 0;
  let skippedHeadersCount = 0;
  let nonEmptyProcessed = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = (lines[index] ?? "").trim();
    if (trimmed.length === 0) {
      continue;
    }

    const lineNumber = index + 1;
    if (nonEmptyProcessed >= MAX_XRAY_PASTE_LINES) {
      errors.push({
        lineNumber,
        rawLine: trimmed,
        message: `Límite máximo de ${MAX_XRAY_PASTE_LINES} líneas superado; el resto de líneas se ha omitido.`,
      });
      break;
    }
    nonEmptyProcessed += 1;

    const outcome = parseSingleLine(trimmed, lineNumber);
    if (outcome.kind === "header") {
      skippedHeadersCount += 1;
      continue;
    }
    if (outcome.kind === "error") {
      errors.push(outcome.error);
      continue;
    }

    items.push(outcome.item);
    totalWeightBps += outcome.item.weightBps;
  }

  return {
    items,
    errors,
    totalWeightBps,
    skippedHeadersCount,
  };
}
