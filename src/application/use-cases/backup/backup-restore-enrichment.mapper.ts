import type {
  InstrumentDividendSnapshot,
  InstrumentXRaySnapshot,
  WatchlistAnnualReturn,
  WatchlistInstrument,
  WatchlistLink,
  WatchlistMonthlyReturn,
  WatchlistTag,
} from "@/domain/entities";
import { normalizeWatchlistTag } from "@/domain/entities/WatchlistTag";
import {
  DefaultBenchmarkSeed,
  MSCI_WORLD_BENCHMARK_KEY,
} from "@/domain/services/DefaultBenchmarkSeed";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

export interface RestoredWatchlistEntities {
  readonly watchlistInstruments: WatchlistInstrument[];
  readonly watchlistLinks: WatchlistLink[];
  readonly watchlistTags: WatchlistTag[];
  readonly watchlistAnnualReturns: WatchlistAnnualReturn[];
  readonly watchlistMonthlyReturns: WatchlistMonthlyReturn[];
}

export interface RestoredEnrichmentSnapshots {
  readonly instrumentXraySnapshots: InstrumentXRaySnapshot[];
  readonly instrumentDividendSnapshots: InstrumentDividendSnapshot[];
}

function normalizeOptionalTrimmed(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalUppercase(value: string | null): string | null {
  const trimmed = normalizeOptionalTrimmed(value);
  return trimmed !== null ? trimmed.toUpperCase() : null;
}

function normalizeZeroBps(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function orderWatchlistInstrumentsForInsert(
  instruments: readonly WatchlistInstrument[],
): WatchlistInstrument[] {
  const byId = new Map<string, WatchlistInstrument>();
  for (const item of instruments) {
    byId.set(item.id, item);
  }

  const ordered: WatchlistInstrument[] = [];
  const visited = new Set<string>();

  const visit = (item: WatchlistInstrument): void => {
    if (visited.has(item.id)) {
      return;
    }
    visited.add(item.id);
    if (item.benchmarkInstrumentId !== null) {
      const parent = byId.get(item.benchmarkInstrumentId);
      if (parent !== undefined) {
        visit(parent);
      }
    }
    ordered.push(item);
  };

  for (const item of instruments) {
    visit(item);
  }

  return ordered;
}

function mapWatchlistInstrumentRows(
  backup: Exclude<BackupFileDto, { schemaVersion: 1 | 2 }>,
  userId: string,
): WatchlistInstrument[] {
  if (
    backup.schemaVersion === 6 ||
    backup.schemaVersion === 7 ||
    backup.schemaVersion === 8 ||
    backup.schemaVersion === 9 ||
    backup.schemaVersion === 10 ||
    backup.schemaVersion === 11
  ) {
    return backup.data.watchlistInstruments.map((item) => ({
      ...item,
      name: item.name.trim(),
      isin: normalizeOptionalUppercase(item.isin),
      ticker: normalizeOptionalUppercase(item.ticker),
      yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
      morningstarId: normalizeOptionalUppercase(item.morningstarId),
      assetManager: normalizeOptionalTrimmed(item.assetManager),
      category: normalizeOptionalTrimmed(item.category),
      aumMillions: item.aumMillions,
      aumCurrency: normalizeOptionalUppercase(item.aumCurrency),
      dividendYieldBps: item.dividendYieldBps,
      benchmarkLabel: normalizeOptionalTrimmed(item.benchmarkLabel),
      benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
      description: normalizeOptionalTrimmed(item.description),
      notes: normalizeOptionalTrimmed(item.notes),
      userId,
    }));
  }

  if (backup.schemaVersion === 5) {
    return backup.data.watchlistInstruments.map((item) => ({
      ...item,
      name: item.name.trim(),
      isin: normalizeOptionalUppercase(item.isin),
      ticker: normalizeOptionalUppercase(item.ticker),
      yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
      morningstarId: normalizeOptionalUppercase(item.morningstarId),
      assetManager: normalizeOptionalTrimmed(item.assetManager),
      category: null,
      aumMillions: null,
      aumCurrency: null,
      dividendYieldBps: null,
      benchmarkLabel: normalizeOptionalTrimmed(item.benchmarkLabel),
      benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
      description: normalizeOptionalTrimmed(item.description),
      notes: normalizeOptionalTrimmed(item.notes),
      userId,
    }));
  }

  return backup.data.watchlistInstruments.map((item) => ({
    ...item,
    name: item.name.trim(),
    isin: normalizeOptionalUppercase(item.isin),
    ticker: normalizeOptionalUppercase(item.ticker),
    yahooTicker: null,
    morningstarId: normalizeOptionalUppercase(item.morningstarId),
    assetManager: normalizeOptionalTrimmed(item.assetManager),
    category: null,
    aumMillions: null,
    aumCurrency: null,
    dividendYieldBps: null,
    benchmarkLabel: normalizeOptionalTrimmed(item.benchmarkLabel),
    benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
    description: normalizeOptionalTrimmed(item.description),
    notes: normalizeOptionalTrimmed(item.notes),
    userId,
  }));
}

export function mapWatchlistBackupEntities(
  backup: BackupFileDto,
  userId: string,
  nowIso: string,
): RestoredWatchlistEntities {
  if (backup.schemaVersion === 1 || backup.schemaVersion === 2) {
    const wlBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });
    return {
      watchlistInstruments: [wlBenchmarkSeed.instrument],
      watchlistLinks: [],
      watchlistTags: [],
      watchlistAnnualReturns: [...wlBenchmarkSeed.annualReturns],
      watchlistMonthlyReturns: [],
    };
  }

  const mappedWlInstruments = mapWatchlistInstrumentRows(backup, userId);

  const watchlistLinks: WatchlistLink[] = backup.data.watchlistLinks.map(
    (item) => ({
      ...item,
      label: item.label.trim(),
      url: item.url.trim(),
      userId,
    }),
  );

  const watchlistTags: WatchlistTag[] = backup.data.watchlistTags.map(
    (item) => {
      const normalized = normalizeWatchlistTag(item.tag);
      return {
        ...item,
        tag: normalized.tag,
        normalizedTag: normalized.normalizedTag,
        userId,
      };
    },
  );

  const watchlistAnnualReturns: WatchlistAnnualReturn[] =
    backup.data.watchlistAnnualReturns.map((item) => ({
      ...item,
      returnBps: normalizeZeroBps(item.returnBps),
      userId,
    }));

  const watchlistMonthlyReturns: WatchlistMonthlyReturn[] =
    backup.data.watchlistMonthlyReturns.map((item) => ({
      ...item,
      returnBps:
        item.returnBps === null ? null : normalizeZeroBps(item.returnBps),
      userId,
    }));

  const hasDefaultWatchlistBenchmark = mappedWlInstruments.some(
    (item) => item.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
  );
  if (!hasDefaultWatchlistBenchmark) {
    const wlBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });
    mappedWlInstruments.push(wlBenchmarkSeed.instrument);
    watchlistAnnualReturns.push(...wlBenchmarkSeed.annualReturns);
  }

  return {
    watchlistInstruments:
      orderWatchlistInstrumentsForInsert(mappedWlInstruments),
    watchlistLinks,
    watchlistTags,
    watchlistAnnualReturns,
    watchlistMonthlyReturns,
  };
}

function mapV10XRaySnapshots(
  backup: Extract<BackupFileDto, { schemaVersion: 10 | 11 }>,
  userId: string,
): InstrumentXRaySnapshot[] {
  return backup.data.instrumentXraySnapshots.map((item) => ({
    ...item,
    yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
    topHoldings: item.topHoldings.map((h) => ({
      symbol: normalizeOptionalUppercase(h.symbol),
      name: h.name.trim(),
      weightBps: h.weightBps,
      source: h.source,
      yahooWeightBps: h.source === "manual_override" ? h.yahooWeightBps : null,
    })),
    sectorWeights: item.sectorWeights.map((sw) => ({ ...sw })),
    userId,
  }));
}

function mapLegacyV6ToV9XRaySnapshots(
  backup: Extract<BackupFileDto, { schemaVersion: 6 | 7 | 8 | 9 }>,
  userId: string,
): InstrumentXRaySnapshot[] {
  const linkedVehicleByAnalysisId = new Map<string, string>();
  for (const instrument of backup.data.analysisInstruments) {
    if (instrument.linkedVehicleId !== null) {
      linkedVehicleByAnalysisId.set(instrument.id, instrument.linkedVehicleId);
    }
  }

  return backup.data.instrumentXraySnapshots.map((item) => {
    const promotedVehicleId =
      item.scope === "analysis" && item.analysisInstrumentId !== null
        ? (linkedVehicleByAnalysisId.get(item.analysisInstrumentId) ?? null)
        : null;

    return {
      ...item,
      scope: promotedVehicleId !== null ? "vehicle" : item.scope,
      vehicleId: promotedVehicleId,
      analysisInstrumentId:
        promotedVehicleId !== null ? null : item.analysisInstrumentId,
      watchlistInstrumentId:
        promotedVehicleId !== null ? null : item.watchlistInstrumentId,
      yahooTicker: item.yahooTicker.trim().toUpperCase(),
      assetAllocationSource: "yahoo",
      sectorWeightsSource: "yahoo",
      topHoldings: item.topHoldings.map((h) => ({
        symbol: normalizeOptionalUppercase(h.symbol),
        name: h.name.trim(),
        weightBps: h.weightBps,
        source: "yahoo",
        yahooWeightBps: null,
      })),
      sectorWeights: item.sectorWeights.map((sw) => ({ ...sw })),
      userId,
    };
  });
}

export function mapEnrichmentBackupSnapshots(
  backup: BackupFileDto,
  userId: string,
): RestoredEnrichmentSnapshots {
  if (
    backup.schemaVersion !== 6 &&
    backup.schemaVersion !== 7 &&
    backup.schemaVersion !== 8 &&
    backup.schemaVersion !== 9 &&
    backup.schemaVersion !== 10 &&
    backup.schemaVersion !== 11
  ) {
    return {
      instrumentXraySnapshots: [],
      instrumentDividendSnapshots: [],
    };
  }

  const instrumentXraySnapshots =
    backup.schemaVersion === 10 || backup.schemaVersion === 11
      ? mapV10XRaySnapshots(backup, userId)
      : mapLegacyV6ToV9XRaySnapshots(backup, userId);

  const instrumentDividendSnapshots: InstrumentDividendSnapshot[] =
    backup.data.instrumentDividendSnapshots.map((item) => ({
      ...item,
      yahooTicker: item.yahooTicker.trim().toUpperCase(),
      currency: normalizeOptionalUppercase(item.currency),
      dividends: item.dividends.map((d) => ({ ...d })),
      splits: item.splits.map((s) => ({
        ...s,
        splitRatio: s.splitRatio.trim(),
      })),
      userId,
    }));

  return {
    instrumentXraySnapshots,
    instrumentDividendSnapshots,
  };
}
