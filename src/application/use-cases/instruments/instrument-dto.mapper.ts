import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type {
  InstrumentAnnualReturnStats,
  InstrumentMonthlyReturnStats,
} from "@/domain/ports/repositories";
import type { AnalysisInstrumentDto } from "@/shared/contracts/instruments.contract";

export interface ToAnalysisInstrumentDtoOptions {
  readonly linkedVehicleName: string | null;
  readonly stats?: InstrumentAnnualReturnStats | undefined;
  readonly monthlyStats?: InstrumentMonthlyReturnStats | undefined;
}

function minNullableYear(
  a: number | null | undefined,
  b: number | null | undefined,
): number | null {
  if (a != null && b != null) {
    return Math.min(a, b);
  }
  return a ?? b ?? null;
}

function maxNullableYear(
  a: number | null | undefined,
  b: number | null | undefined,
): number | null {
  if (a != null && b != null) {
    return Math.max(a, b);
  }
  return a ?? b ?? null;
}

export function toAnalysisInstrumentDto(
  instrument: AnalysisInstrument,
  options: ToAnalysisInstrumentDtoOptions,
): AnalysisInstrumentDto {
  return {
    id: instrument.id,
    name: instrument.name,
    isinOrTicker: instrument.isinOrTicker,
    yahooTicker: instrument.yahooTicker,
    type: instrument.type,
    linkedVehicleId: instrument.linkedVehicleId,
    linkedVehicleName: options.linkedVehicleName,
    benchmarkKey: instrument.benchmarkKey,
    isBenchmark: instrument.isBenchmark,
    notes: instrument.notes,
    annualYearsCount: options.stats?.count ?? 0,
    monthlyRecordsCount: options.monthlyStats?.count ?? 0,
    firstYear: minNullableYear(
      options.stats?.firstYear,
      options.monthlyStats?.firstYear,
    ),
    lastYear: maxNullableYear(
      options.stats?.lastYear,
      options.monthlyStats?.lastYear,
    ),
    createdAt: instrument.createdAt,
    updatedAt: instrument.updatedAt,
  };
}

export function sortAnalysisInstruments(
  instruments: readonly AnalysisInstrument[],
): AnalysisInstrument[] {
  return [...instruments].sort((a, b) => {
    if (a.isBenchmark !== b.isBenchmark) {
      return a.isBenchmark ? -1 : 1;
    }
    const byName = a.name.localeCompare(b.name, "es-ES", {
      sensitivity: "base",
    });
    if (byName !== 0) {
      return byName;
    }
    return a.id.localeCompare(b.id);
  });
}
