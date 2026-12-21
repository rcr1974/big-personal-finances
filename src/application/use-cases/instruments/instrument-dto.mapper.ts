import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { InstrumentAnnualReturnStats } from "@/domain/ports/repositories";
import type { AnalysisInstrumentDto } from "@/shared/contracts/instruments.contract";

export interface ToAnalysisInstrumentDtoOptions {
  readonly linkedVehicleName: string | null;
  readonly stats?: InstrumentAnnualReturnStats | undefined;
}

export function toAnalysisInstrumentDto(
  instrument: AnalysisInstrument,
  options: ToAnalysisInstrumentDtoOptions,
): AnalysisInstrumentDto {
  return {
    id: instrument.id,
    name: instrument.name,
    isinOrTicker: instrument.isinOrTicker,
    type: instrument.type,
    linkedVehicleId: instrument.linkedVehicleId,
    linkedVehicleName: options.linkedVehicleName,
    benchmarkKey: instrument.benchmarkKey,
    isBenchmark: instrument.isBenchmark,
    notes: instrument.notes,
    annualYearsCount: options.stats?.count ?? 0,
    monthlyRecordsCount: 0,
    firstYear: options.stats?.firstYear ?? null,
    lastYear: options.stats?.lastYear ?? null,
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
