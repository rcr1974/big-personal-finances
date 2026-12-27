import { ValidationError } from "@/domain/errors/DomainError";
import type { InstrumentType } from "@/shared/contracts/enums.contract";
import {
  MAX_ASSET_MANAGER_LENGTH,
  MAX_AUM_CURRENCY_LENGTH,
  MAX_BENCHMARK_KEY_LENGTH,
  MAX_BENCHMARK_LABEL_LENGTH,
  MAX_CATEGORY_LENGTH,
  MAX_ISIN_LENGTH,
  MAX_LONG_TEXT_LENGTH,
  MAX_MORNINGSTAR_ID_LENGTH,
  MAX_TICKER_LENGTH,
  normalizeOptionalText,
  normalizeRequiredName,
  normalizeYahooTicker,
  validateAumMillions,
  validateBenchmarkReference,
  validateDividendYieldBps,
  validateInstrumentType,
  validateTerBps,
} from "./watchlist-instrument.validators";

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
  readonly category: string | null;
  readonly aumMillions: number | null;
  readonly aumCurrency: string | null;
  readonly dividendYieldBps: number | null;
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
  readonly category?: string | null | undefined;
  readonly aumMillions?: number | null | undefined;
  readonly aumCurrency?: string | null | undefined;
  readonly dividendYieldBps?: number | null | undefined;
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
  readonly category?: string | null | undefined;
  readonly aumMillions?: number | null | undefined;
  readonly aumCurrency?: string | null | undefined;
  readonly dividendYieldBps?: number | null | undefined;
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

export function createWatchlistInstrument(
  params: CreateWatchlistInstrumentParams,
): WatchlistInstrument {
  return {
    id: params.id,
    userId: params.userId,
    name: normalizeRequiredName(params.name),
    isin: normalizeOptionalText(params.isin, "isin", MAX_ISIN_LENGTH, true),
    ticker: normalizeOptionalText(
      params.ticker,
      "ticker",
      MAX_TICKER_LENGTH,
      true,
    ),
    yahooTicker: normalizeYahooTicker(params.yahooTicker),
    morningstarId: normalizeOptionalText(
      params.morningstarId,
      "morningstarId",
      MAX_MORNINGSTAR_ID_LENGTH,
      true,
    ),
    type: validateInstrumentType(params.type),
    assetManager: normalizeOptionalText(
      params.assetManager,
      "assetManager",
      MAX_ASSET_MANAGER_LENGTH,
    ),
    category: normalizeOptionalText(
      params.category,
      "category",
      MAX_CATEGORY_LENGTH,
    ),
    aumMillions: validateAumMillions(params.aumMillions),
    aumCurrency: normalizeOptionalText(
      params.aumCurrency,
      "aumCurrency",
      MAX_AUM_CURRENCY_LENGTH,
      true,
    ),
    dividendYieldBps: validateDividendYieldBps(params.dividendYieldBps),
    terBps: validateTerBps(params.terBps),
    benchmarkInstrumentId: validateBenchmarkReference(
      params.id,
      params.benchmarkInstrumentId,
    ),
    benchmarkLabel: normalizeOptionalText(
      params.benchmarkLabel,
      "benchmarkLabel",
      MAX_BENCHMARK_LABEL_LENGTH,
    ),
    linkedVehicleId: params.linkedVehicleId ?? null,
    benchmarkKey: normalizeOptionalText(
      params.benchmarkKey,
      "benchmarkKey",
      MAX_BENCHMARK_KEY_LENGTH,
    ),
    isBenchmark: params.isBenchmark ?? false,
    description: normalizeOptionalText(
      params.description,
      "description",
      MAX_LONG_TEXT_LENGTH,
    ),
    notes: normalizeOptionalText(params.notes, "notes", MAX_LONG_TEXT_LENGTH),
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

function resolveUpdatedWatchlistEnrichment(
  instrument: WatchlistInstrument,
  changes: UpdateWatchlistInstrumentChanges,
): Pick<
  WatchlistInstrument,
  "assetManager" | "category" | "aumMillions" | "aumCurrency" | "dividendYieldBps" | "terBps"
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
    category:
      changes.category !== undefined
        ? normalizeOptionalText(
            changes.category,
            "category",
            MAX_CATEGORY_LENGTH,
          )
        : instrument.category,
    aumMillions:
      changes.aumMillions !== undefined
        ? validateAumMillions(changes.aumMillions)
        : instrument.aumMillions,
    aumCurrency:
      changes.aumCurrency !== undefined
        ? normalizeOptionalText(
            changes.aumCurrency,
            "aumCurrency",
            MAX_AUM_CURRENCY_LENGTH,
            true,
          )
        : instrument.aumCurrency,
    dividendYieldBps:
      changes.dividendYieldBps !== undefined
        ? validateDividendYieldBps(changes.dividendYieldBps)
        : instrument.dividendYieldBps,
    terBps:
      changes.terBps !== undefined
        ? validateTerBps(changes.terBps)
        : instrument.terBps,
  };
}

function resolveUpdatedWatchlistRelationsAndNotes(
  instrument: WatchlistInstrument,
  changes: UpdateWatchlistInstrumentChanges,
): Pick<
  WatchlistInstrument,
  "benchmarkInstrumentId" | "benchmarkLabel" | "linkedVehicleId" | "description" | "notes"
> {
  return {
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
    ...resolveUpdatedWatchlistEnrichment(instrument, changes),
    ...resolveUpdatedWatchlistRelationsAndNotes(instrument, changes),
    updatedAt: nowIso,
  };
}
