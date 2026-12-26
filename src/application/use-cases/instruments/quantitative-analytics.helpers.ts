import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  DEFAULT_RISK_FREE_RATE_BPS,
  type QuantitativeInstrumentRefDto,
} from "@/shared/contracts/quantitative-analytics.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;
const MIN_RISK_FREE_RATE_BPS = 0;
const MAX_RISK_FREE_RATE_BPS = 2000;

export interface QuantitativeAnalyticsQueryInput {
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly benchmarkId?: string | undefined;
  readonly riskFreeRateBps?: number | undefined;
}

export interface NormalizedQuantitativeAnalyticsQuery {
  readonly fromYear: number | undefined;
  readonly toYear: number | undefined;
  readonly benchmarkId: string | undefined;
  readonly riskFreeRateBps: number;
}

function validateYear(
  value: number | undefined,
  field: "fromYear" | "toYear",
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (
    !Number.isSafeInteger(value) ||
    value < MIN_ANALYSIS_YEAR ||
    value > MAX_ANALYSIS_YEAR
  ) {
    throw new ValidationError(
      `El año debe ser un entero entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
      { field, value },
    );
  }
  return value;
}

export function normalizeQuantitativeAnalyticsQuery(
  query?: QuantitativeAnalyticsQueryInput,
): NormalizedQuantitativeAnalyticsQuery {
  const fromYear = validateYear(query?.fromYear, "fromYear");
  const toYear = validateYear(query?.toYear, "toYear");

  if (fromYear !== undefined && toYear !== undefined && fromYear > toYear) {
    throw new ValidationError(
      "El año inicial no puede ser mayor que el final.",
      { field: "fromYear", fromYear, toYear },
    );
  }

  const riskFreeRateBps = query?.riskFreeRateBps ?? DEFAULT_RISK_FREE_RATE_BPS;
  if (
    !Number.isSafeInteger(riskFreeRateBps) ||
    riskFreeRateBps < MIN_RISK_FREE_RATE_BPS ||
    riskFreeRateBps > MAX_RISK_FREE_RATE_BPS
  ) {
    throw new ValidationError(
      `La tasa libre de riesgo debe ser un entero entre ${MIN_RISK_FREE_RATE_BPS} y ${MAX_RISK_FREE_RATE_BPS} bps.`,
      { field: "riskFreeRateBps", value: riskFreeRateBps },
    );
  }

  return {
    fromYear,
    toYear,
    benchmarkId: query?.benchmarkId,
    riskFreeRateBps,
  };
}

export function isScopedAnalysisInstrument(
  instrument: AnalysisInstrument,
): boolean {
  return instrument.type === "index" || instrument.linkedVehicleId !== null;
}

export function toAnalysisQuantitativeRef(
  instrument: AnalysisInstrument,
): QuantitativeInstrumentRefDto {
  return {
    id: instrument.id,
    name: instrument.name,
    isinOrTicker: instrument.isinOrTicker,
    yahooTicker: instrument.yahooTicker,
    type: instrument.type,
    isBenchmark: instrument.isBenchmark,
  };
}
