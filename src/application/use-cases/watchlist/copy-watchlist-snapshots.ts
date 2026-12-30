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

function resolveXRayFreshness(
  snapshot: { readonly fetchedAt: string | null; readonly updatedAt: string } | null,
): string {
  if (snapshot === null) {
    return "";
  }
  if (snapshot.fetchedAt !== null && snapshot.fetchedAt > snapshot.updatedAt) {
    return snapshot.fetchedAt;
  }
  return snapshot.updatedAt;
}

async function copyXRaySnapshotIfNewer(params: {
  readonly repos: CopyWatchlistSnapshotsRepositories;
  readonly userId: string;
  readonly watchlistId: string;
  readonly analysisInstrumentId: string;
  readonly targetVehicleId?: string | null | undefined;
  readonly nowIso: string;
}): Promise<void> {
  const {
    repos,
    userId,
    watchlistId,
    analysisInstrumentId,
    targetVehicleId,
    nowIso,
  } = params;
  const canonicalScope =
    targetVehicleId !== undefined && targetVehicleId !== null
      ? "vehicle"
      : "analysis";
  const canonicalTargetId =
    canonicalScope === "vehicle" && targetVehicleId !== undefined && targetVehicleId !== null
      ? targetVehicleId
      : analysisInstrumentId;

  const [sourceXray, targetXray] = await Promise.all([
    repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
      userId,
      "watchlist",
      watchlistId,
    ),
    repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
      userId,
      canonicalScope,
      canonicalTargetId,
    ),
  ]);

  const sourceFreshness = resolveXRayFreshness(sourceXray);
  const targetFreshness = resolveXRayFreshness(targetXray);
  if (
    sourceXray === null ||
    (targetXray !== null && sourceFreshness <= targetFreshness)
  ) {
    return;
  }

  const copiedXray = createInstrumentXRaySnapshot({
    id: targetXray?.id ?? crypto.randomUUID(),
    userId,
    scope: canonicalScope,
    vehicleId: canonicalScope === "vehicle" ? canonicalTargetId : null,
    analysisInstrumentId:
      canonicalScope === "analysis" ? analysisInstrumentId : null,
    watchlistInstrumentId: null,
    yahooTicker: sourceXray.yahooTicker,
    coverageStatus: sourceXray.coverageStatus,
    stockBps: sourceXray.stockBps,
    bondBps: sourceXray.bondBps,
    cashBps: sourceXray.cashBps,
    otherBps: sourceXray.otherBps,
    assetAllocationSource: sourceXray.assetAllocationSource,
    peHundredths: sourceXray.peHundredths,
    pbHundredths: sourceXray.pbHundredths,
    peCategoryHundredths: sourceXray.peCategoryHundredths,
    pbCategoryHundredths: sourceXray.pbCategoryHundredths,
    topHoldings: sourceXray.topHoldings,
    sectorWeights: sourceXray.sectorWeights,
    sectorWeightsSource: sourceXray.sectorWeightsSource,
    fetchedAt: sourceXray.fetchedAt,
    updatedAt: nowIso,
  });
  await repos.instrumentXraySnapshots.upsert(userId, copiedXray);
}

async function copyDividendSnapshotIfNewer(params: {
  readonly repos: CopyWatchlistSnapshotsRepositories;
  readonly userId: string;
  readonly watchlistId: string;
  readonly analysisInstrumentId: string;
  readonly nowIso: string;
}): Promise<void> {
  const { repos, userId, watchlistId, analysisInstrumentId, nowIso } = params;
  const [sourceDividends, targetDividends] = await Promise.all([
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
    sourceDividends === null ||
    (targetDividends !== null &&
      sourceDividends.fetchedAt <= targetDividends.fetchedAt)
  ) {
    return;
  }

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

export async function copyWatchlistSnapshotsToAnalysis(params: {
  readonly repos: CopyWatchlistSnapshotsRepositories;
  readonly userId: string;
  readonly watchlistId: string;
  readonly analysisInstrumentId: string;
  readonly targetVehicleId?: string | null | undefined;
  readonly nowIso: string;
}): Promise<void> {
  await copyXRaySnapshotIfNewer(params);
  await copyDividendSnapshotIfNewer(params);
}
