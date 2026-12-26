import { createInstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import { createInstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import type {
  InstrumentDividendSnapshotRepository,
  InstrumentXRaySnapshotRepository,
} from "@/domain/ports/repositories";

export interface CopyWatchlistSnapshotsRepositories {
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findByScopeAndInstrumentId" | "upsert"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "findByScopeAndInstrumentId" | "upsert"
  >;
}

export async function copyWatchlistSnapshotsToAnalysis(params: {
  readonly repos: CopyWatchlistSnapshotsRepositories;
  readonly userId: string;
  readonly watchlistId: string;
  readonly analysisInstrumentId: string;
  readonly nowIso: string;
}): Promise<void> {
  const { repos, userId, watchlistId, analysisInstrumentId, nowIso } = params;

  const [sourceXray, targetXray, sourceDividends, targetDividends] =
    await Promise.all([
      repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
        userId,
        "watchlist",
        watchlistId,
      ),
      repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
        userId,
        "analysis",
        analysisInstrumentId,
      ),
      repos.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        userId,
        "watchlist",
        watchlistId,
      ),
      repos.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        userId,
        "analysis",
        analysisInstrumentId,
      ),
    ]);

  if (
    sourceXray !== null &&
    (targetXray === null || sourceXray.fetchedAt > targetXray.fetchedAt)
  ) {
    const copiedXray = createInstrumentXRaySnapshot({
      id: targetXray?.id ?? crypto.randomUUID(),
      userId,
      scope: "analysis",
      analysisInstrumentId,
      watchlistInstrumentId: null,
      yahooTicker: sourceXray.yahooTicker,
      coverageStatus: sourceXray.coverageStatus,
      stockBps: sourceXray.stockBps,
      bondBps: sourceXray.bondBps,
      cashBps: sourceXray.cashBps,
      otherBps: sourceXray.otherBps,
      peHundredths: sourceXray.peHundredths,
      pbHundredths: sourceXray.pbHundredths,
      peCategoryHundredths: sourceXray.peCategoryHundredths,
      pbCategoryHundredths: sourceXray.pbCategoryHundredths,
      topHoldings: sourceXray.topHoldings,
      sectorWeights: sourceXray.sectorWeights,
      fetchedAt: sourceXray.fetchedAt,
      updatedAt: nowIso,
    });
    await repos.instrumentXraySnapshots.upsert(userId, copiedXray);
  }

  if (
    sourceDividends !== null &&
    (targetDividends === null ||
      sourceDividends.fetchedAt > targetDividends.fetchedAt)
  ) {
    const copiedDividends = createInstrumentDividendSnapshot({
      id: targetDividends?.id ?? crypto.randomUUID(),
      userId,
      scope: "analysis",
      analysisInstrumentId,
      watchlistInstrumentId: null,
      yahooTicker: sourceDividends.yahooTicker,
      currency: sourceDividends.currency,
      fromDate: sourceDividends.fromDate,
      toDate: sourceDividends.toDate,
      dividends: sourceDividends.dividends,
      splits: sourceDividends.splits,
      fetchedAt: sourceDividends.fetchedAt,
      updatedAt: nowIso,
    });
    await repos.instrumentDividendSnapshots.upsert(userId, copiedDividends);
  }
}
