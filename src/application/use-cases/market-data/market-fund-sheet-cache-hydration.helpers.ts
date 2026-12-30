import type { CanonicalXRayTarget } from "@/application/use-cases/enrichment/xray-canonical-target.helpers";
import { createInstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import {
  createInstrumentXRaySnapshot,
  type InstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import type { MarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import type { MarketFundSheet } from "@/domain/entities/MarketFundSheet";
import { XRayCompositionMerger } from "@/domain/services/enrichment/XRayCompositionMerger";
import type { SyncMarketFundSheetPropagatedCountsDto } from "@/shared/contracts/market-fund-sheet.contract";
import {
  collectCanonicalXRayTargets,
  findLinkedEntitiesByTicker,
  matchesYahooTicker,
  type LinkedTickerEntities,
  type SyncMarketFundSheetRepositories,
} from "./market-fund-sheet-propagation.helpers";
import {
  propagateWatchlistNullProfileFields,
  syncInstrumentMonthlySeries,
} from "./market-fund-sheet-series-propagation.helpers";

function buildClonedYahooXRaySnapshot(params: {
  readonly source: InstrumentXRaySnapshot;
  readonly userId: string;
  readonly target: CanonicalXRayTarget;
  readonly yahooTicker: string;
  readonly fetchedAt: string;
  readonly nowIso: string;
}): InstrumentXRaySnapshot {
  const { source, userId, target, yahooTicker, fetchedAt, nowIso } = params;
  const yahooHoldings = source.topHoldings
    .filter((h) => h.source === "yahoo" || h.source === "manual_override")
    .map((h) => ({
      symbol: h.symbol,
      name: h.name,
      weightBps: h.yahooWeightBps ?? h.weightBps,
    }));

  const isYahooAllocation = source.assetAllocationSource === "yahoo";
  const isYahooSectors = source.sectorWeightsSource === "yahoo";

  const merged = XRayCompositionMerger.merge({
    existing: null,
    incomingYahoo: {
      yahooTicker,
      stockBps: isYahooAllocation ? source.stockBps : null,
      bondBps: isYahooAllocation ? source.bondBps : null,
      cashBps: isYahooAllocation ? source.cashBps : null,
      otherBps: isYahooAllocation ? source.otherBps : null,
      peHundredths: source.peHundredths,
      pbHundredths: source.pbHundredths,
      peCategoryHundredths: source.peCategoryHundredths,
      pbCategoryHundredths: source.pbCategoryHundredths,
      topHoldings: yahooHoldings,
      sectorWeights: isYahooSectors ? source.sectorWeights : [],
    },
    resetManual: false,
  });

  return createInstrumentXRaySnapshot({
    id: crypto.randomUUID(),
    userId,
    scope: target.canonicalScope,
    vehicleId: target.vehicleId,
    analysisInstrumentId: target.analysisInstrumentId,
    watchlistInstrumentId: target.watchlistInstrumentId,
    yahooTicker: merged.yahooTicker,
    coverageStatus: merged.coverageStatus,
    stockBps: merged.stockBps,
    bondBps: merged.bondBps,
    cashBps: merged.cashBps,
    otherBps: merged.otherBps,
    assetAllocationSource: merged.assetAllocationSource,
    peHundredths: merged.peHundredths,
    pbHundredths: merged.pbHundredths,
    peCategoryHundredths: merged.peCategoryHundredths,
    pbCategoryHundredths: merged.pbCategoryHundredths,
    topHoldings: merged.topHoldings,
    sectorWeights: merged.sectorWeights,
    sectorWeightsSource: merged.sectorWeightsSource,
    fetchedAt,
    updatedAt: nowIso,
  });
}

async function hydrateMissingXRayFromCache(params: {
  readonly repos: SyncMarketFundSheetRepositories;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly linked: LinkedTickerEntities;
  readonly fetchedAt: string;
  readonly nowIso: string;
}): Promise<number> {
  const allSnapshots = await params.repos.instrumentXraySnapshots.findAll(
    params.userId,
  );
  const template = allSnapshots.find(
    (s) =>
      matchesYahooTicker(s.yahooTicker, params.yahooTicker) &&
      s.fetchedAt !== null,
  );
  if (template === undefined) {
    return 0;
  }

  let updated = 0;
  for (const target of collectCanonicalXRayTargets(params.linked)) {
    const existing =
      await params.repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
        params.userId,
        target.canonicalScope,
        target.canonicalTargetId,
      );
    if (existing !== null) {
      continue;
    }

    const cloned = buildClonedYahooXRaySnapshot({
      source: template,
      userId: params.userId,
      target,
      yahooTicker: params.yahooTicker,
      fetchedAt: template.fetchedAt ?? params.fetchedAt,
      nowIso: params.nowIso,
    });
    await params.repos.instrumentXraySnapshots.upsert(params.userId, cloned);
    updated += 1;
  }

  return updated;
}

async function hydrateMissingDividendsFromCache(params: {
  readonly repos: SyncMarketFundSheetRepositories;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly linked: LinkedTickerEntities;
  readonly nowIso: string;
}): Promise<number> {
  const allSnapshots = await params.repos.instrumentDividendSnapshots.findAll(
    params.userId,
  );
  const template = allSnapshots.find((s) =>
    matchesYahooTicker(s.yahooTicker, params.yahooTicker),
  );
  if (template === undefined) {
    return 0;
  }

  let updated = 0;
  const targets: readonly {
    readonly scope: "analysis" | "watchlist";
    readonly id: string;
  }[] = [
    ...params.linked.analysisInstruments.map((i) => ({
      scope: "analysis" as const,
      id: i.id,
    })),
    ...params.linked.watchlistInstruments.map((i) => ({
      scope: "watchlist" as const,
      id: i.id,
    })),
  ];

  for (const target of targets) {
    const existing =
      await params.repos.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        params.userId,
        target.scope,
        target.id,
      );
    if (existing !== null) {
      continue;
    }
    const cloned = createInstrumentDividendSnapshot({
      id: crypto.randomUUID(),
      userId: params.userId,
      scope: target.scope,
      analysisInstrumentId: target.scope === "analysis" ? target.id : null,
      watchlistInstrumentId: target.scope === "watchlist" ? target.id : null,
      yahooTicker: params.yahooTicker,
      currency: template.currency,
      fromDate: template.fromDate,
      toDate: template.toDate,
      dividends: template.dividends,
      splits: template.splits,
      fetchedAt: template.fetchedAt,
      updatedAt: params.nowIso,
    });
    await params.repos.instrumentDividendSnapshots.upsert(
      params.userId,
      cloned,
    );
    updated += 1;
  }

  return updated;
}

export async function propagateIdempotentFromCache(params: {
  readonly repos: SyncMarketFundSheetRepositories;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly sheet: MarketFundSheet;
  readonly monthlyQuotes: readonly MarketFundMonthlyQuote[];
  readonly nowIso: string;
}): Promise<SyncMarketFundSheetPropagatedCountsDto> {
  const { repos, userId, yahooTicker, sheet, monthlyQuotes, nowIso } = params;
  const linked = await findLinkedEntitiesByTicker(repos, userId, yahooTicker);

  const xrayTargetsUpdated = await hydrateMissingXRayFromCache({
    repos,
    userId,
    yahooTicker,
    linked,
    fetchedAt: sheet.fetchedAt ?? nowIso,
    nowIso,
  });

  const dividendTargetsUpdated = await hydrateMissingDividendsFromCache({
    repos,
    userId,
    yahooTicker,
    linked,
    nowIso,
  });

  let analysisInstrumentsUpdated = 0;
  const updatedWatchlistIds = new Set<string>();

  for (const inst of linked.analysisInstruments) {
    const changed = await syncInstrumentMonthlySeries({
      mode: "hydrate_if_missing",
      repo: repos.instrumentMonthlyReturns,
      isWatchlist: false,
      userId,
      instrumentId: inst.id,
      monthlyQuotes,
      nowIso,
    });
    if (changed) {
      analysisInstrumentsUpdated += 1;
    }
  }

  for (const inst of linked.watchlistInstruments) {
    const changed = await syncInstrumentMonthlySeries({
      mode: "hydrate_if_missing",
      repo: repos.watchlistMonthlyReturns,
      isWatchlist: true,
      userId,
      instrumentId: inst.id,
      monthlyQuotes,
      nowIso,
    });
    if (changed) {
      updatedWatchlistIds.add(inst.id);
    }
  }

  await propagateWatchlistNullProfileFields({
    watchlistRepo: repos.watchlistInstruments,
    userId,
    watchlistInstruments: linked.watchlistInstruments,
    sheet,
    updatedWatchlistIds,
    nowIso,
  });

  return {
    xrayTargetsUpdated,
    dividendTargetsUpdated,
    analysisInstrumentsUpdated,
    watchlistInstrumentsUpdated: updatedWatchlistIds.size,
  };
}
