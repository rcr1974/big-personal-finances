import { ValidationError } from "@/domain/errors/DomainError";
import { IsoDateSchema } from "@/shared/contracts/common.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import {
  MAX_MARKET_FUND_QUARTERLY_RETURNS,
  MAX_MARKET_FUND_RISK_STATS,
  MarketFundQuarterlyReturnSchema,
  MarketFundRiskStatSchema,
  type MarketFundQuarterlyReturn,
  type MarketFundRiskStat,
  type MarketSheetRiskPeriod,
} from "@/shared/contracts/market-fund-sheet.contract";

const RISK_PERIOD_ORDER: Readonly<Record<MarketSheetRiskPeriod, number>> = {
  "3y": 0,
  "5y": 1,
  "10y": 2,
};

function isUnsafeControlOrBidiCode(code: number): boolean {
  return (
    code <= 0x1f ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069)
  );
}

export function stripUnsafeMarketSheetChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (!isUnsafeControlOrBidiCode(code)) {
      out += raw.charAt(i);
    }
  }
  return out.trim();
}

export function validateOptionalText(
  value: string | null | undefined,
  field: string,
  maxLength: number,
  uppercase = false,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const cleaned = stripUnsafeMarketSheetChars(value);
  if (cleaned.length === 0) {
    return null;
  }
  if (cleaned.length > maxLength) {
    throw new ValidationError(
      `${field} supera el máximo de ${maxLength} caracteres.`,
      { field },
    );
  }
  return uppercase ? cleaned.toUpperCase() : cleaned;
}

export function validateOptionalIsoDate(
  value: string | null | undefined,
  field: string,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = IsoDateSchema.safeParse(trimmed);
  if (!parsed.success) {
    throw new ValidationError(
      `${field} debe ser una fecha ISO YYYY-MM-DD válida.`,
      { field, value: trimmed },
    );
  }
  return parsed.data;
}

export function validateOptionalPriceText(
  value: string | null | undefined,
  field: string,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = ClosePriceTextSchema.safeParse(trimmed);
  if (!parsed.success) {
    throw new ValidationError(
      `${field} debe ser un precio decimal exacto mayor que cero.`,
      { field, value: trimmed },
    );
  }
  return parsed.data;
}

export function validateOptionalIntRange(
  value: number | null | undefined,
  field: string,
  min: number,
  max: number,
): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new ValidationError(
      `${field} debe ser un entero entre ${min} y ${max}.`,
      { field, value },
    );
  }
  return Object.is(value, -0) ? 0 : value;
}

export function validateOptionalBlock<T>(
  value: T | null | undefined,
  schema: {
    safeParse: (v: unknown) => { success: true; data: T } | { success: false };
  },
  field: string,
): T | null {
  if (value === undefined || value === null) {
    return null;
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError(`Bloque ${field} no válido en ficha de mercado.`, {
      field,
    });
  }
  return parsed.data;
}

export function normalizeMarketSheetRiskStats(
  raw: readonly MarketFundRiskStat[] | undefined,
): MarketFundRiskStat[] {
  const items = raw ?? [];
  if (items.length > MAX_MARKET_FUND_RISK_STATS) {
    throw new ValidationError(
      `Máximo ${MAX_MARKET_FUND_RISK_STATS} bloques de riesgo permitidos.`,
      { field: "riskStats" },
    );
  }
  const seen = new Set<MarketSheetRiskPeriod>();
  const normalized: MarketFundRiskStat[] = [];
  for (const item of items) {
    const parsed = MarketFundRiskStatSchema.safeParse(item);
    if (!parsed.success) {
      throw new ValidationError("Estadística de riesgo no válida.", {
        field: "riskStats",
      });
    }
    if (seen.has(parsed.data.period)) {
      throw new ValidationError(
        `Periodo de riesgo duplicado (${parsed.data.period}).`,
        { field: "riskStats", period: parsed.data.period },
      );
    }
    seen.add(parsed.data.period);
    normalized.push(parsed.data);
  }
  return normalized.sort(
    (a, b) => RISK_PERIOD_ORDER[a.period] - RISK_PERIOD_ORDER[b.period],
  );
}

export function normalizeMarketSheetQuarterlyReturns(
  raw: readonly MarketFundQuarterlyReturn[] | undefined,
): MarketFundQuarterlyReturn[] {
  const items = raw ?? [];
  if (items.length > MAX_MARKET_FUND_QUARTERLY_RETURNS) {
    throw new ValidationError(
      `Máximo ${MAX_MARKET_FUND_QUARTERLY_RETURNS} años de retornos trimestrales permitidos.`,
      { field: "quarterlyReturns" },
    );
  }
  const seen = new Set<number>();
  const normalized: MarketFundQuarterlyReturn[] = [];
  for (const item of items) {
    const parsed = MarketFundQuarterlyReturnSchema.safeParse(item);
    if (!parsed.success) {
      throw new ValidationError("Retorno trimestral no válido.", {
        field: "quarterlyReturns",
      });
    }
    if (seen.has(parsed.data.year)) {
      throw new ValidationError(
        `Año de retornos trimestrales duplicado (${String(parsed.data.year)}).`,
        { field: "quarterlyReturns", year: parsed.data.year },
      );
    }
    seen.add(parsed.data.year);
    normalized.push(parsed.data);
  }
  return normalized.sort((a, b) => b.year - a.year);
}
