import { ValidationError } from "@/domain/errors/DomainError";
import { YAHOO_TICKER_REGEX } from "@/shared/contracts/common.contract";
import {
  InstrumentTypeSchema,
  type InstrumentType,
} from "@/shared/contracts/enums.contract";

const MAX_NAME_LENGTH = 120;
const MAX_ISIN_LENGTH = 20;
const MAX_TICKER_LENGTH = 24;
const MAX_YAHOO_TICKER_LENGTH = 24;
const MAX_MORNINGSTAR_ID_LENGTH = 32;
const MAX_ASSET_MANAGER_LENGTH = 100;
const MAX_BENCHMARK_LABEL_LENGTH = 120;
const MAX_BENCHMARK_KEY_LENGTH = 40;
const MAX_LONG_TEXT_LENGTH = 2000;
const MIN_TER_BPS = 0;
const MAX_TER_BPS = 10000;

export interface WatchlistInstrument {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isin: string | null;
  readonly ticker: string | null;
  readonly yahooTicker: string | null;
  readonly morningstarId: string | null;
  readonly type: InstrumentType;
  readonly assetManager: string | null;
  readonly terBps: number | null;
  readonly benchmarkInstrumentId: string | null;
  readonly benchmarkLabel: string | null;
  readonly linkedVehicleId: string | null;
  readonly benchmarkKey: string | null;
  readonly isBenchmark: boolean;
  readonly description: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateWatchlistInstrumentParams {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isin?: string | null | undefined;
  readonly ticker?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly morningstarId?: string | null | undefined;
  readonly type: InstrumentType;
  readonly assetManager?: string | null | undefined;
  readonly terBps?: number | null | undefined;
  readonly benchmarkInstrumentId?: string | null | undefined;
  readonly benchmarkLabel?: string | null | undefined;
  readonly linkedVehicleId?: string | null | undefined;
  readonly benchmarkKey?: string | null | undefined;
  readonly isBenchmark?: boolean | undefined;
  readonly description?: string | null | undefined;
  readonly notes?: string | null | undefined;
  readonly nowIso: string;
}

export interface UpdateWatchlistInstrumentChanges {
  readonly name?: string | undefined;
  readonly isin?: string | null | undefined;
  readonly ticker?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly morningstarId?: string | null | undefined;
  readonly type?: InstrumentType | undefined;
  readonly assetManager?: string | null | undefined;
  readonly terBps?: number | null | undefined;
  readonly benchmarkInstrumentId?: string | null | undefined;
  readonly benchmarkLabel?: string | null | undefined;
  readonly linkedVehicleId?: string | null | undefined;
  readonly description?: string | null | undefined;
  readonly notes?: string | null | undefined;
}

export interface UpdateWatchlistInstrumentOptions {
  readonly allowNoScalarChanges?: boolean | undefined;
}

function normalizeRequiredName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new ValidationError("El nombre es obligatorio.", { field: "name" });
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_NAME_LENGTH} caracteres.`, {
      field: "name",
      maxLength: MAX_NAME_LENGTH,
    });
  }
  return trimmed;
}

function normalizeOptionalText(
  raw: string | null | undefined,
  field: string,
  maxLength: number,
  uppercase = false,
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
  return uppercase ? trimmed.toUpperCase() : trimmed;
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

function validateTerBps(terBps: number | null | undefined): number | null {
  if (terBps === undefined || terBps === null) {
    return null;
  }
  if (
    !Number.isSafeInteger(terBps) ||
    terBps < MIN_TER_BPS ||
    terBps > MAX_TER_BPS
  ) {
    throw new ValidationError(
      `El TER en puntos básicos debe ser un entero entre ${MIN_TER_BPS} y ${MAX_TER_BPS}.`,
      { field: "terBps", value: terBps },
    );
  }
  return terBps;
}

function validateBenchmarkReference(
  instrumentId: string,
  benchmarkInstrumentId: string | null | undefined,
): string | null {
  if (benchmarkInstrumentId === undefined || benchmarkInstrumentId === null) {
    return null;
  }
  const trimmed = benchmarkInstrumentId.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed === instrumentId) {
    throw new ValidationError(
      "Un instrumento no puede apuntar a sí mismo como benchmark de referencia.",
      { field: "benchmarkInstrumentId", value: trimmed },
    );
  }
  return trimmed;
}

export function createWatchlistInstrument(
  params: CreateWatchlistInstrumentParams,
): WatchlistInstrument {
  const name = normalizeRequiredName(params.name);
  const isin = normalizeOptionalText(params.isin, "isin", MAX_ISIN_LENGTH, true);
  const ticker = normalizeOptionalText(
    params.ticker,
    "ticker",
    MAX_TICKER_LENGTH,
    true,
  );
  const yahooTicker = normalizeYahooTicker(params.yahooTicker);
  const morningstarId = normalizeOptionalText(
    params.morningstarId,
    "morningstarId",
    MAX_MORNINGSTAR_ID_LENGTH,
    true,
  );
  const type = validateInstrumentType(params.type);
  const assetManager = normalizeOptionalText(
    params.assetManager,
    "assetManager",
    MAX_ASSET_MANAGER_LENGTH,
  );
  const terBps = validateTerBps(params.terBps);
  const benchmarkInstrumentId = validateBenchmarkReference(
    params.id,
    params.benchmarkInstrumentId,
  );
  const benchmarkLabel = normalizeOptionalText(
    params.benchmarkLabel,
    "benchmarkLabel",
    MAX_BENCHMARK_LABEL_LENGTH,
  );
  const linkedVehicleId = params.linkedVehicleId ?? null;
  const benchmarkKey = normalizeOptionalText(
    params.benchmarkKey,
    "benchmarkKey",
    MAX_BENCHMARK_KEY_LENGTH,
  );
  const isBenchmark = params.isBenchmark ?? false;
  const description = normalizeOptionalText(
    params.description,
    "description",
    MAX_LONG_TEXT_LENGTH,
  );
  const notes = normalizeOptionalText(
    params.notes,
    "notes",
    MAX_LONG_TEXT_LENGTH,
  );

  return {
    id: params.id,
    userId: params.userId,
    name,
    isin,
    ticker,
    yahooTicker,
    morningstarId,
    type,
    assetManager,
    terBps,
    benchmarkInstrumentId,
    benchmarkLabel,
    linkedVehicleId,
    benchmarkKey,
    isBenchmark,
    description,
    notes,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

function hasAnyWatchlistScalarChange(
  changes: UpdateWatchlistInstrumentChanges,
): boolean {
  return Object.values(changes).some((value) => value !== undefined);
}

function resolveUpdatedWatchlistIdentity(
  instrument: WatchlistInstrument,
  changes: UpdateWatchlistInstrumentChanges,
): Pick<
  WatchlistInstrument,
  "name" | "isin" | "ticker" | "yahooTicker" | "morningstarId" | "type"
> {
  return {
    name:
      changes.name !== undefined
        ? normalizeRequiredName(changes.name)
        : instrument.name,
    isin:
      changes.isin !== undefined
        ? normalizeOptionalText(changes.isin, "isin", MAX_ISIN_LENGTH, true)
        : instrument.isin,
    ticker:
      changes.ticker !== undefined
        ? normalizeOptionalText(
            changes.ticker,
            "ticker",
            MAX_TICKER_LENGTH,
            true,
          )
        : instrument.ticker,
    yahooTicker:
      changes.yahooTicker !== undefined
        ? normalizeYahooTicker(changes.yahooTicker)
        : instrument.yahooTicker,
    morningstarId:
      changes.morningstarId !== undefined
        ? normalizeOptionalText(
            changes.morningstarId,
            "morningstarId",
            MAX_MORNINGSTAR_ID_LENGTH,
            true,
          )
        : instrument.morningstarId,
    type:
      changes.type !== undefined
        ? validateInstrumentType(changes.type)
        : instrument.type,
  };
}

function resolveUpdatedWatchlistMetadata(
  instrument: WatchlistInstrument,
  changes: UpdateWatchlistInstrumentChanges,
): Pick<
  WatchlistInstrument,
  | "assetManager"
  | "terBps"
  | "benchmarkInstrumentId"
  | "benchmarkLabel"
  | "linkedVehicleId"
  | "description"
  | "notes"
> {
  return {
    assetManager:
      changes.assetManager !== undefined
        ? normalizeOptionalText(
            changes.assetManager,
            "assetManager",
            MAX_ASSET_MANAGER_LENGTH,
          )
        : instrument.assetManager,
    terBps:
      changes.terBps !== undefined
        ? validateTerBps(changes.terBps)
        : instrument.terBps,
    benchmarkInstrumentId:
      changes.benchmarkInstrumentId !== undefined
        ? validateBenchmarkReference(
            instrument.id,
            changes.benchmarkInstrumentId,
          )
        : instrument.benchmarkInstrumentId,
    benchmarkLabel:
      changes.benchmarkLabel !== undefined
        ? normalizeOptionalText(
            changes.benchmarkLabel,
            "benchmarkLabel",
            MAX_BENCHMARK_LABEL_LENGTH,
          )
        : instrument.benchmarkLabel,
    linkedVehicleId:
      changes.linkedVehicleId !== undefined
        ? changes.linkedVehicleId
        : instrument.linkedVehicleId,
    description:
      changes.description !== undefined
        ? normalizeOptionalText(
            changes.description,
            "description",
            MAX_LONG_TEXT_LENGTH,
          )
        : instrument.description,
    notes:
      changes.notes !== undefined
        ? normalizeOptionalText(changes.notes, "notes", MAX_LONG_TEXT_LENGTH)
        : instrument.notes,
  };
}

export function updateWatchlistInstrument(
  instrument: WatchlistInstrument,
  changes: UpdateWatchlistInstrumentChanges,
  nowIso: string,
  options?: UpdateWatchlistInstrumentOptions,
): WatchlistInstrument {
  if (
    !hasAnyWatchlistScalarChange(changes) &&
    !options?.allowNoScalarChanges
  ) {
    throw new ValidationError("Debe indicar al menos un campo a actualizar.");
  }

  return {
    ...instrument,
    ...resolveUpdatedWatchlistIdentity(instrument, changes),
    ...resolveUpdatedWatchlistMetadata(instrument, changes),
    updatedAt: nowIso,
  };
}
