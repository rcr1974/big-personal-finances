import type { BackupFileV2Dto } from "@/shared/contracts/backup.contract";
import {
  validateAnnualReturnsCollection,
  validateBenchmarkKeyConsistency,
  validateMonthlyReturnsCollection,
  validateNonBlankText,
} from "./field-validators";

type AnalysisBackupData = Pick<
  BackupFileV2Dto["data"],
  | "analysisInstruments"
  | "instrumentAnnualReturns"
  | "instrumentMonthlyReturns"
>;

type BackupAnalysisInstrument =
  AnalysisBackupData["analysisInstruments"][number];

interface AnalysisInstrumentsState {
  readonly instrumentIds: Set<string>;
  readonly benchmarkKeys: Set<string>;
  readonly linkedVehicleIds: Set<string>;
  readonly vehicleIds: ReadonlySet<string>;
}

const ANALYSIS_BENCHMARK_LABELS = {
  entityLabel: "Instrumento",
  duplicateKeyPrefix: "Clave de benchmark duplicada",
} as const;

function validateAnalysisInstrumentEntry(
  errors: string[],
  instrument: BackupAnalysisInstrument,
  state: AnalysisInstrumentsState,
): void {
  if (state.instrumentIds.has(instrument.id)) {
    errors.push(
      `Instrumento de análisis duplicado con id "${instrument.id}".`,
    );
  } else {
    state.instrumentIds.add(instrument.id);
  }

  validateNonBlankText(
    errors,
    `Instrumento "${instrument.id}" (name)`,
    instrument.name,
  );

  if (instrument.linkedVehicleId !== null) {
    if (instrument.type === "index") {
      errors.push(
        `Instrumento "${instrument.id}": un índice de referencia no puede tener linkedVehicleId.`,
      );
    }
    if (!state.vehicleIds.has(instrument.linkedVehicleId)) {
      errors.push(
        `Instrumento "${instrument.id}" referencia un vehículo vinculado inexistente ("${instrument.linkedVehicleId}").`,
      );
    }
    if (state.linkedVehicleIds.has(instrument.linkedVehicleId)) {
      errors.push(
        `Vehículo vinculado duplicado ("${instrument.linkedVehicleId}") en el instrumento de análisis "${instrument.id}".`,
      );
    } else {
      state.linkedVehicleIds.add(instrument.linkedVehicleId);
    }
  }

  validateBenchmarkKeyConsistency(
    errors,
    instrument,
    state.benchmarkKeys,
    ANALYSIS_BENCHMARK_LABELS,
  );
}

export function validateAnalysisInstrumentsSection(
  errors: string[],
  data: AnalysisBackupData,
  vehicleIds: ReadonlySet<string>,
): Set<string> {
  const state: AnalysisInstrumentsState = {
    instrumentIds: new Set<string>(),
    benchmarkKeys: new Set<string>(),
    linkedVehicleIds: new Set<string>(),
    vehicleIds,
  };

  for (const instrument of data.analysisInstruments) {
    validateAnalysisInstrumentEntry(errors, instrument, state);
  }

  validateAnnualReturnsCollection(
    errors,
    data.instrumentAnnualReturns,
    state.instrumentIds,
    "Rentabilidad anual",
  );
  validateMonthlyReturnsCollection(
    errors,
    data.instrumentMonthlyReturns,
    state.instrumentIds,
    "Rentabilidad mensual",
  );

  return state.instrumentIds;
}
