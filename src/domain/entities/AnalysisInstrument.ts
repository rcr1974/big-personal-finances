import { ValidationError } from "@/domain/errors/DomainError";
import { YAHOO_TICKER_REGEX } from "@/shared/contracts/common.contract";
import {
  InstrumentTypeSchema,
  type InstrumentType,
} from "@/shared/contracts/enums.contract";

const MAX_INSTRUMENT_NAME_LENGTH = 120;
const MAX_ISIN_OR_TICKER_LENGTH = 40;
const MAX_YAHOO_TICKER_LENGTH = 24;
const MAX_BENCHMARK_KEY_LENGTH = 40;
const MAX_NOTES_LENGTH = 500;

export interface AnalysisInstrument {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isinOrTicker: string | null;
  readonly yahooTicker: string | null;
  readonly type: InstrumentType;
  readonly linkedVehicleId: string | null;
  readonly benchmarkKey: string | null;
  readonly isBenchmark: boolean;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateAnalysisInstrumentParams {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isinOrTicker?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly type: InstrumentType;
  readonly linkedVehicleId?: string | null | undefined;
  readonly benchmarkKey?: string | null | undefined;
  readonly isBenchmark?: boolean | undefined;
  readonly notes?: string | null | undefined;
  readonly nowIso: string;
}

export interface UpdateAnalysisInstrumentChanges {
  readonly name?: string | undefined;
  readonly isinOrTicker?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly type?: InstrumentType | undefined;
  readonly linkedVehicleId?: string | null | undefined;
  readonly notes?: string | null | undefined;
}

function normalizeName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new ValidationError("El nombre es obligatorio.", { field: "name" });
  }
  if (trimmed.length > MAX_INSTRUMENT_NAME_LENGTH) {
    throw new ValidationError(
      `Máximo ${MAX_INSTRUMENT_NAME_LENGTH} caracteres.`,
      { field: "name", maxLength: MAX_INSTRUMENT_NAME_LENGTH },
    );
  }
  return trimmed;
}

function normalizeOptionalText(
  raw: string | null | undefined,
  field: "isinOrTicker" | "benchmarkKey" | "notes",
  maxLength: number,
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(`Máximo ${maxLength} caracteres.`, {
      field,
      maxLength,
    });
  }
  return trimmed;
}

function normalizeYahooTicker(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_YAHOO_TICKER_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_YAHOO_TICKER_LENGTH} caracteres.`, {
      field: "yahooTicker",
      maxLength: MAX_YAHOO_TICKER_LENGTH,
    });
  }
  const normalized = trimmed.toUpperCase();
  if (!YAHOO_TICKER_REGEX.test(normalized)) {
    throw new ValidationError(
      "Formato de ticker Yahoo no válido (ej. VWCE.DE o 0P00000RQC.F).",
      { field: "yahooTicker", value: raw },
    );
  }
  return normalized;
}

function validateInstrumentType(type: InstrumentType): InstrumentType {
  const parsed = InstrumentTypeSchema.safeParse(type);
  if (!parsed.success) {
    throw new ValidationError("Tipo de instrumento no válido.", {
      field: "type",
      value: type,
    });
  }
  return parsed.data;
}

export function createAnalysisInstrument(
  params: CreateAnalysisInstrumentParams,
): AnalysisInstrument {
  const name = normalizeName(params.name);
  const isinOrTicker = normalizeOptionalText(
    params.isinOrTicker,
    "isinOrTicker",
    MAX_ISIN_OR_TICKER_LENGTH,
  );
  const yahooTicker = normalizeYahooTicker(params.yahooTicker);
  const type = validateInstrumentType(params.type);
  const benchmarkKey = normalizeOptionalText(
    params.benchmarkKey,
    "benchmarkKey",
    MAX_BENCHMARK_KEY_LENGTH,
  );
  const notes = normalizeOptionalText(params.notes, "notes", MAX_NOTES_LENGTH);
  const linkedVehicleId = params.linkedVehicleId ?? null;
  const isBenchmark = params.isBenchmark ?? false;

  return {
    id: params.id,
    userId: params.userId,
    name,
    isinOrTicker,
    yahooTicker,
    type,
    linkedVehicleId,
    benchmarkKey,
    isBenchmark,
    notes,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

export function updateAnalysisInstrument(
  instrument: AnalysisInstrument,
  changes: UpdateAnalysisInstrumentChanges,
  nowIso: string,
): AnalysisInstrument {
  const hasAnyChange =
    changes.name !== undefined ||
    changes.isinOrTicker !== undefined ||
    changes.yahooTicker !== undefined ||
    changes.type !== undefined ||
    changes.linkedVehicleId !== undefined ||
    changes.notes !== undefined;

  if (!hasAnyChange) {
    throw new ValidationError("Debe indicar al menos un campo a actualizar.");
  }

  const name =
    changes.name !== undefined ? normalizeName(changes.name) : instrument.name;

  const isinOrTicker =
    changes.isinOrTicker !== undefined
      ? normalizeOptionalText(
          changes.isinOrTicker,
          "isinOrTicker",
          MAX_ISIN_OR_TICKER_LENGTH,
        )
      : instrument.isinOrTicker;

  const yahooTicker =
    changes.yahooTicker !== undefined
      ? normalizeYahooTicker(changes.yahooTicker)
      : instrument.yahooTicker;

  const type =
    changes.type !== undefined
      ? validateInstrumentType(changes.type)
      : instrument.type;

  const linkedVehicleId =
    changes.linkedVehicleId !== undefined
      ? changes.linkedVehicleId
      : instrument.linkedVehicleId;

  const notes =
    changes.notes !== undefined
      ? normalizeOptionalText(changes.notes, "notes", MAX_NOTES_LENGTH)
      : instrument.notes;

  return {
    ...instrument,
    name,
    isinOrTicker,
    yahooTicker,
    type,
    linkedVehicleId,
    notes,
    updatedAt: nowIso,
  };
}
