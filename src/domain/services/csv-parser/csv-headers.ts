export interface HeaderColumns {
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

export const ANNUAL_DATE_HEADERS = new Set(["ano", "anio", "year"]);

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

export function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeHeader(raw: string): string {
  return stripDiacritics(raw).trim().toLowerCase().replace(/\s+/g, " ");
}

export function resolveHeaderColumns(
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
    if (
      adjustedPriceIndex === null &&
      ADJUSTED_PRICE_HEADER_ALIASES.has(norm)
    ) {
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
