import type { Vehicle } from "@/domain/entities/Vehicle";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { WatchlistLink } from "@/domain/entities/WatchlistLink";
import type { WatchlistTag } from "@/domain/entities/WatchlistTag";
import type {
  InstrumentAnnualReturnStats,
  InstrumentMonthlyReturnStats,
} from "@/domain/ports/repositories";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";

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

export interface PortfolioMatchResult {
  readonly inPortfolio: boolean;
  readonly matchedVehicleId: string | null;
  readonly matchedVehicleName: string | null;
}

export interface PortfolioMatchIndex {
  readonly byId: ReadonlyMap<string, Vehicle>;
  readonly byNormalizedIsin: ReadonlyMap<string, Vehicle>;
}

export function buildPortfolioMatchIndex(
  vehicles: readonly Vehicle[],
): PortfolioMatchIndex {
  const byId = new Map<string, Vehicle>();
  const sortedVehicles = [...vehicles].sort((a, b) => {
    const aArchived = a.archivedAt !== null;
    const bArchived = b.archivedAt !== null;
    if (aArchived !== bArchived) {
      return aArchived ? 1 : -1;
    }
    const byName = a.name.localeCompare(b.name, "es-ES", {
      sensitivity: "base",
    });
    if (byName !== 0) {
      return byName;
    }
    return a.id.localeCompare(b.id);
  });

  const byNormalizedIsin = new Map<string, Vehicle>();
  for (const vehicle of sortedVehicles) {
    byId.set(vehicle.id, vehicle);
    if (vehicle.isinOrTicker !== null) {
      const normalized = vehicle.isinOrTicker.trim().toUpperCase();
      if (normalized.length > 0 && !byNormalizedIsin.has(normalized)) {
        byNormalizedIsin.set(normalized, vehicle);
      }
    }
  }

  return { byId, byNormalizedIsin };
}

export function resolvePortfolioMatch(
  instrument: WatchlistInstrument,
  index: PortfolioMatchIndex,
): PortfolioMatchResult {
  if (instrument.type === "index") {
    return {
      inPortfolio: false,
      matchedVehicleId: null,
      matchedVehicleName: null,
    };
  }

  if (instrument.linkedVehicleId !== null) {
    const directVehicle = index.byId.get(instrument.linkedVehicleId);
    if (directVehicle !== undefined) {
      return {
        inPortfolio: true,
        matchedVehicleId: directVehicle.id,
        matchedVehicleName: directVehicle.name,
      };
    }
  }

  if (instrument.isin !== null) {
    const normalizedIsin = instrument.isin.trim().toUpperCase();
    if (normalizedIsin.length > 0) {
      const isinVehicle = index.byNormalizedIsin.get(normalizedIsin);
      if (isinVehicle !== undefined) {
        return {
          inPortfolio: true,
          matchedVehicleId: isinVehicle.id,
          matchedVehicleName: isinVehicle.name,
        };
      }
    }
  }

  return {
    inPortfolio: false,
    matchedVehicleId: null,
    matchedVehicleName: null,
  };
}

export interface ToWatchlistInstrumentDtoOptions {
  readonly benchmarkInstrumentName: string | null;
  readonly portfolioMatch: PortfolioMatchResult;
  readonly links?: readonly WatchlistLink[] | undefined;
  readonly tags?: readonly WatchlistTag[] | undefined;
  readonly stats?: InstrumentAnnualReturnStats | undefined;
  readonly monthlyStats?: InstrumentMonthlyReturnStats | undefined;
}

export function toWatchlistInstrumentDto(
  instrument: WatchlistInstrument,
  options: ToWatchlistInstrumentDtoOptions,
): WatchlistInstrumentDto {
  const sortedLinks = [...(options.links ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
    .map((link) => ({
      id: link.id,
      provider: link.provider,
      label: link.label,
      url: link.url,
      sortOrder: link.sortOrder,
    }));

  const sortedTags = [...(options.tags ?? [])]
    .sort((a, b) =>
      a.tag.localeCompare(b.tag, "es-ES", { sensitivity: "base" }),
    )
    .map((entry) => entry.tag);

  return {
    id: instrument.id,
    name: instrument.name,
    isin: instrument.isin,
    ticker: instrument.ticker,
    yahooTicker: instrument.yahooTicker,
    morningstarId: instrument.morningstarId,
    type: instrument.type,
    assetManager: instrument.assetManager,
    category: instrument.category,
    aumMillions: instrument.aumMillions,
    aumCurrency: instrument.aumCurrency,
    dividendYieldBps: instrument.dividendYieldBps,
    terBps: instrument.terBps,
    benchmarkInstrumentId: instrument.benchmarkInstrumentId,
    benchmarkInstrumentName: options.benchmarkInstrumentName,
    benchmarkLabel: instrument.benchmarkLabel,
    linkedVehicleId: instrument.linkedVehicleId,
    inPortfolio: options.portfolioMatch.inPortfolio,
    matchedVehicleId: options.portfolioMatch.matchedVehicleId,
    matchedVehicleName: options.portfolioMatch.matchedVehicleName,
    benchmarkKey: instrument.benchmarkKey,
    isBenchmark: instrument.isBenchmark,
    description: instrument.description,
    notes: instrument.notes,
    links: sortedLinks,
    tags: sortedTags,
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

export function sortWatchlistInstruments(
  instruments: readonly WatchlistInstrument[],
): WatchlistInstrument[] {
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
