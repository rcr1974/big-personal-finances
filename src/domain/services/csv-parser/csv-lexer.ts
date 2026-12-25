const MAX_ERROR_SNIPPET_LENGTH = 60;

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

export interface RawLine {
  readonly lineNumber: number;
  readonly text: string;
}

export type ParsedCsvLineResult =
  | { readonly ok: true; readonly fields: readonly string[] }
  | { readonly ok: false; readonly error: string };

export function truncateSnippet(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= MAX_ERROR_SNIPPET_LENGTH) {
    return trimmed;
  }
  return `${trimmed.slice(0, MAX_ERROR_SNIPPET_LENGTH)}…`;
}

export function isEmptyOrNaToken(raw: string | undefined): boolean {
  if (raw === undefined) {
    return true;
  }
  return EMPTY_NA_TOKENS.has(raw.trim().toLowerCase());
}

export function splitNonEmptyLines(csvContent: string): RawLine[] {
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

export function detectDelimiter(headerLine: string): "," | ";" {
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

export function parseCsvLine(
  line: string,
  delimiter: "," | ";",
): ParsedCsvLineResult {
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

export function hasExtraNonEmptyColumns(
  fields: readonly string[],
  headerLength: number,
): boolean {
  if (fields.length <= headerLength) {
    return false;
  }
  return fields.slice(headerLength).some((field) => field.trim().length > 0);
}
