import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  QuantitativeAnalyticsQuerySchema,
  type QuantitativeInstrumentRefDto,
} from "@/shared/contracts/quantitative-analytics.contract";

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

export function normalizeQuantitativeAnalyticsQuery(
  query?: QuantitativeAnalyticsQueryInput,
): NormalizedQuantitativeAnalyticsQuery {
  const parsed = QuantitativeAnalyticsQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    throw new ValidationError(
      issue?.message ?? "Parámetros de analítica cuantitativa no válidos.",
      field !== undefined ? { field: String(field) } : undefined,
    );
  }

  return {
    fromYear: parsed.data.fromYear,
    toYear: parsed.data.toYear,
    benchmarkId: parsed.data.benchmarkId,
    riskFreeRateBps: parsed.data.riskFreeRateBps,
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
