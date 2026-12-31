import { buildMergedXRaySnapshotFromSummary } from "@/application/use-cases/enrichment/enrichment-target.helpers";
import type { CanonicalXRayTarget } from "@/application/use-cases/enrichment/xray-canonical-target.helpers";
import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createInstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import type { MarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import type { MarketFundSheet } from "@/domain/entities/MarketFundSheet";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type {
  MarketFullHistoryOutput,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  InstrumentDividendSnapshotRepository,
  InstrumentMonthlyReturnRepository,
  InstrumentXRaySnapshotRepository,
  MarketFundMonthlyQuoteRepository,
  MarketFundSheetRepository,
  VehicleRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { SyncMarketFundSheetPropagatedCountsDto } from "@/shared/contracts/market-fund-sheet.contract";
import {
  propagateWatchlistNullProfileFields,
  syncInstrumentMonthlySeries,
} from "./market-fund-sheet-series-propagation.helpers";

export interface SyncMarketFundSheetRepositories {
  readonly marketFundSheets: Pick<
    MarketFundSheetRepository,
    "findByTicker" | "upsert"
  >;
  readonly marketFundMonthlyQuotes: Pick<
    MarketFundMonthlyQuoteRepository,
    "findByTicker" | "deleteByTicker" | "insertMany" | "countByTicker"
  >;
  // Aislamiento patrimonial ISP: vehicles solo lectura; sin valuations ni transactions
  readonly vehicles: Pick<VehicleRepository, "findAll">;
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findAll">;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findAll" | "update"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrument" | "deleteByInstrumentAndYearMonths" | "insertMany"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrument" | "deleteByInstrumentAndYearMonths" | "insertMany"
  >;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findAll" | "findByScopeAndInstrumentId" | "upsert"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "findAll" | "findByScopeAndInstrumentId" | "upsert"
  >;
}

export interface LinkedTickerEntities {
  readonly vehicles: readonly Vehicle[];
  readonly analysisInstruments: readonly AnalysisInstrument[];
  readonly watchlistInstruments: readonly WatchlistInstrument[];
}

export function matchesYahooTicker(
  candidate: string | null,
  normalizedTicker: string,
): boolean {
  return (
    candidate !== null && candidate.trim().toUpperCase() === normalizedTicker
  );
}

export async function findLinkedEntitiesByTicker(
  repos: SyncMarketFundSheetRepositories,
  userId: string,
  yahooTicker: string,
): Promise<LinkedTickerEntities> {
  const [vehicles, analysisInstruments, watchlistInstruments] =
    await Promise.all([
      repos.vehicles.findAll(userId, { includeArchived: true }),
      repos.analysisInstruments.findAll(userId),
      repos.watchlistInstruments.findAll(userId),
    ]);

  return {
    vehicles: vehicles.filter((v) =>
      matchesYahooTicker(v.yahooTicker, yahooTicker),
    ),
    analysisInstruments: analysisInstruments.filter((a) =>
      matchesYahooTicker(a.yahooTicker, yahooTicker),
    ),
    watchlistInstruments: watchlistInstruments.filter((w) =>
      matchesYahooTicker(w.yahooTicker, yahooTicker),
    ),
  };
}

export function collectCanonicalXRayTargets(
  linked: LinkedTickerEntities,
): CanonicalXRayTarget[] {
  const byKey = new Map<string, CanonicalXRayTarget>();

  for (const vehicle of linked.vehicles) {
    byKey.set(`vehicle:${vehicle.id}`, {
      requestedScope: "vehicle",
      requestedTargetId: vehicle.id,
      canonicalScope: "vehicle",
      canonicalTargetId: vehicle.id,
      vehicleId: vehicle.id,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      displayName: vehicle.name,
      yahooTicker: vehicle.yahooTicker,
    });
  }

  for (const inst of linked.analysisInstruments) {
    if (
      typeof inst.linkedVehicleId === "string" &&
      inst.linkedVehicleId.length > 0
    ) {
      const key = `vehicle:${inst.linkedVehicleId}`;
      if (!byKey.has(key)) {
        byKey.set(key, {
          requestedScope: "analysis",
          requestedTargetId: inst.id,
          canonicalScope: "vehicle",
          canonicalTargetId: inst.linkedVehicleId,
          vehicleId: inst.linkedVehicleId,
          analysisInstrumentId: null,
          watchlistInstrumentId: null,
          displayName: inst.name,
          yahooTicker: inst.yahooTicker,
        });
      }
      continue;
    }

    byKey.set(`analysis:${inst.id}`, {
      requestedScope: "analysis",
      requestedTargetId: inst.id,
      canonicalScope: "analysis",
      canonicalTargetId: inst.id,
      vehicleId: null,
      analysisInstrumentId: inst.id,
      watchlistInstrumentId: null,
      displayName: inst.name,
      yahooTicker: inst.yahooTicker,
    });
  }

  for (const inst of linked.watchlistInstruments) {
    byKey.set(`watchlist:${inst.id}`, {
      requestedScope: "watchlist",
      requestedTargetId: inst.id,
      canonicalScope: "watchlist",
      canonicalTargetId: inst.id,
      vehicleId: null,
      analysisInstrumentId: null,
      watchlistInstrumentId: inst.id,
      displayName: inst.name,
      yahooTicker: inst.yahooTicker,
    });
  }

  return Array.from(byKey.values());
}

async function propagateXRayFromSummary(params: {
  readonly repos: SyncMarketFundSheetRepositories;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly linked: LinkedTickerEntities;
  readonly summary: MarketInstrumentSummary;
  readonly nowIso: string;
}): Promise<number> {
  const targets = collectCanonicalXRayTargets(params.linked);
  let updatedCount = 0;

  for (const target of targets) {
    const existing =
      await params.repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
        params.userId,
        target.canonicalScope,
        target.canonicalTargetId,
      );

    const snapshot = buildMergedXRaySnapshotFromSummary({
      existing,
      userId: params.userId,
      target,
      yahooTicker: params.yahooTicker,
      summary: params.summary,
      resetManual: false,
      nowIso: params.nowIso,
    });

    await params.repos.instrumentXraySnapshots.upsert(params.userId, snapshot);
    updatedCount += 1;
  }

  return updatedCount;
}

async function propagateDividendsFromHistory(params: {
  readonly repos: SyncMarketFundSheetRepositories;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly linked: LinkedTickerEntities;
  readonly history: MarketFullHistoryOutput;
  readonly fallbackCurrency: string | null;
  readonly nowIso: string;
}): Promise<number> {
  const { repos, userId, yahooTicker, linked, history, nowIso } = params;
  const currency = history.meta.currency ?? params.fallbackCurrency;
  const targets: readonly {
    readonly scope: "analysis" | "watchlist";
    readonly id: string;
  }[] = [
    ...linked.analysisInstruments.map((i) => ({
      scope: "analysis" as const,
      id: i.id,
    })),
    ...linked.watchlistInstruments.map((i) => ({
      scope: "watchlist" as const,
      id: i.id,
    })),
  ];

  for (const target of targets) {
    const existing =
      await repos.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        userId,
        target.scope,
        target.id,
      );
    const snapshot = createInstrumentDividendSnapshot({
      id: existing?.id ?? crypto.randomUUID(),
      userId,
      scope: target.scope,
      analysisInstrumentId: target.scope === "analysis" ? target.id : null,
      watchlistInstrumentId: target.scope === "watchlist" ? target.id : null,
      yahooTicker,
      currency,
      fromDate: history.fromDate,
      toDate: history.toDate,
      dividends: history.dividends,
      splits: history.splits,
      fetchedAt: nowIso,
      updatedAt: nowIso,
    });
    await repos.instrumentDividendSnapshots.upsert(userId, snapshot);
  }

  return targets.length;
}

export async function propagateFullSync(params: {
  readonly repos: SyncMarketFundSheetRepositories;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly sheet: MarketFundSheet;
  readonly summary: MarketInstrumentSummary | null;
  readonly history: MarketFullHistoryOutput | null;
  readonly monthlyQuotes: readonly MarketFundMonthlyQuote[];
  readonly nowIso: string;
}): Promise<SyncMarketFundSheetPropagatedCountsDto> {
  const { repos, userId, yahooTicker, sheet, summary, history, nowIso } =
    params;
  const linked = await findLinkedEntitiesByTicker(repos, userId, yahooTicker);

  const xrayTargetsUpdated =
    summary !== null
      ? await propagateXRayFromSummary({
          repos,
          userId,
          yahooTicker,
          linked,
          summary,
          nowIso,
        })
      : 0;

  const dividendTargetsUpdated =
    history !== null
      ? await propagateDividendsFromHistory({
          repos,
          userId,
          yahooTicker,
          linked,
          history,
          fallbackCurrency: sheet.currency,
          nowIso,
        })
      : 0;

  let analysisInstrumentsUpdated = 0;
  const updatedWatchlistIds = new Set<string>();

  if (history !== null) {
    for (const inst of linked.analysisInstruments) {
      const changed = await syncInstrumentMonthlySeries({
        mode: "replace_yahoo",
        repo: repos.instrumentMonthlyReturns,
        isWatchlist: false,
        userId,
        instrumentId: inst.id,
        monthlyQuotes: params.monthlyQuotes,
        nowIso,
      });
      if (changed) {
        analysisInstrumentsUpdated += 1;
      }
    }

    for (const inst of linked.watchlistInstruments) {
      const changed = await syncInstrumentMonthlySeries({
        mode: "replace_yahoo",
        repo: repos.watchlistMonthlyReturns,
        isWatchlist: true,
        userId,
        instrumentId: inst.id,
        monthlyQuotes: params.monthlyQuotes,
        nowIso,
      });
      if (changed) {
        updatedWatchlistIds.add(inst.id);
      }
    }
  }

  if (summary !== null) {
    await propagateWatchlistNullProfileFields({
      watchlistRepo: repos.watchlistInstruments,
      userId,
      watchlistInstruments: linked.watchlistInstruments,
      sheet,
      updatedWatchlistIds,
      nowIso,
    });
  }

  return {
    xrayTargetsUpdated,
    dividendTargetsUpdated,
    analysisInstrumentsUpdated,
    watchlistInstrumentsUpdated: updatedWatchlistIds.size,
  };
}
