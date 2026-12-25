import { ReturnMath } from "@/domain/services/ReturnMath";
import { parseAnnualPeriod, parseMonthlyPeriod } from "./csv-dates";
import {
  isEmptyOrNaToken,
  parseCsvLine,
  truncateSnippet,
  type RawLine,
} from "./csv-lexer";

export interface ParsedCsvRow {
  readonly lineNumber: number;
  readonly period: string;
  readonly closePrice: string | null;
  readonly returnBps: number | null;
  readonly kind: "valid" | "ignored_empty" | "error";
  readonly errorMessage: string | null;
}

export interface ParsedDataRowOutcome {
  readonly row: ParsedCsvRow;
  readonly error?: string;
}

export interface ParseAnnualDataRowParams {
  readonly lineNumber: number;
  readonly rawDate: string;
  readonly rawReturn: string | undefined;
  readonly seenPeriods: Map<string, number>;
}

export interface ParseMonthlyDataRowParams {
  readonly lineNumber: number;
  readonly rawDate: string;
  readonly rawPrice: string | undefined;
  readonly rawReturn: string | undefined;
  readonly seenPeriods: Map<string, number>;
}

export function collectSampleDateValues(
  dataLines: readonly RawLine[],
  delimiter: "," | ";",
  dateIndex: number,
  maxSamples = 20,
): string[] {
  const sampleDateValues: string[] = [];
  for (
    let i = 0;
    i < dataLines.length && sampleDateValues.length < maxSamples;
    i += 1
  ) {
    const sampleLine = dataLines[i];
    if (sampleLine === undefined) {
      continue;
    }
    const parsed = parseCsvLine(sampleLine.text, delimiter);
    if (parsed.ok) {
      const dateVal = parsed.fields[dateIndex]?.trim() ?? "";
      if (dateVal.length > 0) {
        sampleDateValues.push(dateVal);
      }
    }
  }
  return sampleDateValues;
}

function buildErrorRowOutcome(params: {
  readonly lineNumber: number;
  readonly period: string;
  readonly closePrice: string | null;
  readonly returnBps: number | null;
  readonly errorMessage: string;
}): ParsedDataRowOutcome {
  return {
    error: `Línea ${params.lineNumber}: ${params.errorMessage}`,
    row: {
      lineNumber: params.lineNumber,
      period: params.period,
      closePrice: params.closePrice,
      returnBps: params.returnBps,
      kind: "error",
      errorMessage: params.errorMessage,
    },
  };
}

export function parseAnnualDataRow(
  params: ParseAnnualDataRowParams,
): ParsedDataRowOutcome {
  const { lineNumber, rawDate, rawReturn, seenPeriods } = params;
  const period = parseAnnualPeriod(rawDate);
  if (period === null) {
    const snippet = truncateSnippet(rawDate);
    return buildErrorRowOutcome({
      lineNumber,
      period: snippet,
      closePrice: null,
      returnBps: null,
      errorMessage: `Año no válido ("${snippet}"). Formato esperado: YYYY (1900–2100).`,
    });
  }

  if (isEmptyOrNaToken(rawReturn)) {
    return {
      row: {
        lineNumber,
        period,
        closePrice: null,
        returnBps: null,
        kind: "ignored_empty",
        errorMessage: null,
      },
    };
  }

  let returnBps: number;
  try {
    returnBps = ReturnMath.parsePercentToBps(rawReturn ?? "");
  } catch {
    return buildErrorRowOutcome({
      lineNumber,
      period,
      closePrice: null,
      returnBps: null,
      errorMessage: `Rentabilidad anual no válida ("${truncateSnippet(rawReturn ?? "")}").`,
    });
  }

  const previousLine = seenPeriods.get(period);
  if (previousLine !== undefined) {
    return buildErrorRowOutcome({
      lineNumber,
      period,
      closePrice: null,
      returnBps,
      errorMessage: `Periodo duplicado (${period}), ya aparece en la línea ${previousLine}.`,
    });
  }

  seenPeriods.set(period, lineNumber);
  return {
    row: {
      lineNumber,
      period,
      closePrice: null,
      returnBps,
      kind: "valid",
      errorMessage: null,
    },
  };
}

export function parseMonthlyDataRow(
  params: ParseMonthlyDataRowParams,
): ParsedDataRowOutcome {
  const { lineNumber, rawDate, rawPrice, rawReturn, seenPeriods } = params;
  const parsedMonthlyDate = parseMonthlyPeriod(rawDate);
  if (parsedMonthlyDate === null) {
    const snippet = truncateSnippet(rawDate);
    return buildErrorRowOutcome({
      lineNumber,
      period: snippet,
      closePrice: null,
      returnBps: null,
      errorMessage: `Fecha mensual no válida ("${snippet}"). Ejemplos válidos: Dic 2026, 2026-12, 12/2026.`,
    });
  }

  const period = parsedMonthlyDate.yearMonth;
  const priceEmpty = isEmptyOrNaToken(rawPrice);
  const returnEmpty = isEmptyOrNaToken(rawReturn);

  if (priceEmpty && returnEmpty) {
    return {
      row: {
        lineNumber,
        period,
        closePrice: null,
        returnBps: null,
        kind: "ignored_empty",
        errorMessage: null,
      },
    };
  }

  let closePrice: string | null = null;
  if (!priceEmpty) {
    try {
      closePrice = ReturnMath.parseDecimalPriceToText(rawPrice ?? "");
    } catch {
      return buildErrorRowOutcome({
        lineNumber,
        period,
        closePrice: null,
        returnBps: null,
        errorMessage: `Precio de cierre no válido ("${truncateSnippet(rawPrice ?? "")}").`,
      });
    }
  }

  let returnBps: number | null = null;
  if (!returnEmpty) {
    try {
      returnBps = ReturnMath.parsePercentToBps(rawReturn ?? "");
    } catch {
      return buildErrorRowOutcome({
        lineNumber,
        period,
        closePrice,
        returnBps: null,
        errorMessage: `Variación mensual no válida ("${truncateSnippet(rawReturn ?? "")}").`,
      });
    }
  }

  const previousLine = seenPeriods.get(period);
  if (previousLine !== undefined) {
    return buildErrorRowOutcome({
      lineNumber,
      period,
      closePrice,
      returnBps,
      errorMessage: `Periodo duplicado (${period}), ya aparece en la línea ${previousLine}.`,
    });
  }

  seenPeriods.set(period, lineNumber);
  return {
    row: {
      lineNumber,
      period,
      closePrice,
      returnBps,
      kind: "valid",
      errorMessage: null,
    },
  };
}
