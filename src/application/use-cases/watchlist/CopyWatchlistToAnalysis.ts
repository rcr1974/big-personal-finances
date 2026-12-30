import {
  createAnalysisInstrument,
  type AnalysisInstrument,
} from "@/domain/entities/AnalysisInstrument";
import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type { Vehicle } from "@/domain/entities/Vehicle";
import {
  updateWatchlistInstrument,
  type WatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentDividendSnapshotRepository,
  InstrumentMonthlyReturnRepository,
  InstrumentXRaySnapshotRepository,
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import type { CsvConflictPolicy } from "@/shared/contracts/enums.contract";
import {
  CopyWatchlistToAnalysisInputSchema,
  type CopyWatchlistToAnalysisInput,
  type CopyWatchlistToAnalysisResponseDto,
} from "@/shared/contracts/watchlist.contract";
import { copyWatchlistSnapshotsToAnalysis } from "./copy-watchlist-snapshots";

export interface CopyWatchlistToAnalysisRepositories {
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "update"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "findByInstrument"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrument"
  >;
  readonly vehicles: Pick<VehicleRepository, "findById">;
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findByLinkedVehicleId" | "save"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findByScopeAndInstrumentId" | "upsert"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "findByScopeAndInstrumentId" | "upsert"
  >;
}

async function resolveOrCreateAnalysisInstrument(params: {
  readonly repos: CopyWatchlistToAnalysisRepositories;
  readonly userId: string;
  readonly vehicle: Vehicle;
  readonly watchlist: WatchlistInstrument;
  readonly nowIso: string;
}): Promise<{
  readonly analysisInstrument: AnalysisInstrument;
  readonly created: boolean;
}> {
  const { repos, userId, vehicle, watchlist, nowIso } = params;
  const existing = await repos.analysisInstruments.findByLinkedVehicleId(
    userId,
    vehicle.id,
  );
  if (existing !== null) {
    return { analysisInstrument: existing, created: false };
  }

  const created = createAnalysisInstrument({
    id: crypto.randomUUID(),
    userId,
    name: vehicle.name,
    isinOrTicker: vehicle.isinOrTicker ?? watchlist.isin ?? watchlist.ticker,
    yahooTicker: vehicle.yahooTicker ?? watchlist.yahooTicker,
    type: vehicle.type,
    linkedVehicleId: vehicle.id,
    isBenchmark: false,
    benchmarkKey: null,
    notes: null,
    nowIso,
  });
  await repos.analysisInstruments.save(userId, created);
  return { analysisInstrument: created, created: true };
}

async function copyWatchlistReturnsToAnalysis(params: {
  readonly repos: CopyWatchlistToAnalysisRepositories;
  readonly userId: string;
  readonly watchlistId: string;
  readonly analysisInstrumentId: string;
  readonly conflictPolicy: CsvConflictPolicy;
  readonly nowIso: string;
}): Promise<{
  readonly annualCopiedCount: number;
  readonly annualSkippedCount: number;
  readonly monthlyCopiedCount: number;
  readonly monthlySkippedCount: number;
}> {
  const {
    repos,
    userId,
    watchlistId,
    analysisInstrumentId,
    conflictPolicy,
    nowIso,
  } = params;

  const [sourceAnnuals, sourceMonthlies] = await Promise.all([
    repos.watchlistAnnualReturns.findByInstrument(userId, watchlistId),
    repos.watchlistMonthlyReturns.findByInstrument(userId, watchlistId),
  ]);

  let annualsToCopy = sourceAnnuals;
  let annualSkippedCount = 0;
  let monthliesToCopy = sourceMonthlies;
  let monthlySkippedCount = 0;

  if (conflictPolicy === "replace_all") {
    await repos.instrumentAnnualReturns.deleteByInstrument(
      userId,
      analysisInstrumentId,
    );
    await repos.instrumentMonthlyReturns.deleteByInstrument(
      userId,
      analysisInstrumentId,
    );
  } else if (conflictPolicy === "skip_conflicts") {
    const [existingAnnuals, existingMonthlies] = await Promise.all([
      repos.instrumentAnnualReturns.findByInstrument(
        userId,
        analysisInstrumentId,
      ),
      repos.instrumentMonthlyReturns.findByInstrument(
        userId,
        analysisInstrumentId,
      ),
    ]);

    const existingYears = new Set(existingAnnuals.map((e) => e.year));
    annualsToCopy = sourceAnnuals.filter((entry) => {
      if (existingYears.has(entry.year)) {
        annualSkippedCount += 1;
        return false;
      }
      return true;
    });

    const existingYearMonths = new Set(
      existingMonthlies.map((e) => e.yearMonth),
    );
    monthliesToCopy = sourceMonthlies.filter((entry) => {
      if (existingYearMonths.has(entry.yearMonth)) {
        monthlySkippedCount += 1;
        return false;
      }
      return true;
    });
  }

  const annualEntities = annualsToCopy.map((entry) =>
    createInstrumentAnnualReturn({
      id: crypto.randomUUID(),
      userId,
      instrumentId: analysisInstrumentId,
      year: entry.year,
      returnBps: entry.returnBps,
      source: entry.source,
      updatedAt: nowIso,
    }),
  );
  if (annualEntities.length > 0) {
    await repos.instrumentAnnualReturns.upsertMany(userId, annualEntities);
  }

  const monthlyEntities = monthliesToCopy.map((entry) =>
    createInstrumentMonthlyReturn({
      id: crypto.randomUUID(),
      userId,
      instrumentId: analysisInstrumentId,
      yearMonth: entry.yearMonth,
      closePrice: entry.closePrice,
      returnBps: entry.returnBps,
      source: entry.source,
      updatedAt: nowIso,
    }),
  );
  if (monthlyEntities.length > 0) {
    await repos.instrumentMonthlyReturns.upsertMany(userId, monthlyEntities);
  }

  return {
    annualCopiedCount: annualEntities.length,
    annualSkippedCount,
    monthlyCopiedCount: monthlyEntities.length,
    monthlySkippedCount,
  };
}

export class CopyWatchlistToAnalysisUseCase {
  private readonly unitOfWork: UnitOfWork<CopyWatchlistToAnalysisRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<CopyWatchlistToAnalysisRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    watchlistInstrumentId: string,
    input: CopyWatchlistToAnalysisInput,
  ): Promise<CopyWatchlistToAnalysisResponseDto> {
    const parsed = CopyWatchlistToAnalysisInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const watchlist = await repos.watchlistInstruments.findById(
        userId,
        watchlistInstrumentId,
      );
      if (watchlist === null) {
        throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
          instrumentId: watchlistInstrumentId,
        });
      }

      if (
        watchlist.type === "index" ||
        watchlist.isBenchmark ||
        watchlist.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY
      ) {
        throw new ConflictError(
          "Los índices de referencia no se pueden copiar a un vehículo de Cartera.",
          { instrumentId: watchlistInstrumentId, type: watchlist.type },
        );
      }

      const vehicle = await repos.vehicles.findById(
        userId,
        parsed.targetVehicleId,
      );
      if (vehicle === null) {
        throw new NotFoundError("Vehículo de Cartera no encontrado.", {
          targetVehicleId: parsed.targetVehicleId,
        });
      }

      const { analysisInstrument, created: analysisInstrumentCreated } =
        await resolveOrCreateAnalysisInstrument({
          repos,
          userId,
          vehicle,
          watchlist,
          nowIso,
        });

      const copyCounts = await copyWatchlistReturnsToAnalysis({
        repos,
        userId,
        watchlistId: watchlist.id,
        analysisInstrumentId: analysisInstrument.id,
        conflictPolicy: parsed.conflictPolicy,
        nowIso,
      });

      await copyWatchlistSnapshotsToAnalysis({
        repos,
        userId,
        watchlistId: watchlist.id,
        analysisInstrumentId: analysisInstrument.id,
        targetVehicleId: vehicle.id,
        nowIso,
      });

      if (parsed.linkVehicle && watchlist.linkedVehicleId !== vehicle.id) {
        const updatedWatchlist = updateWatchlistInstrument(
          watchlist,
          { linkedVehicleId: vehicle.id },
          nowIso,
        );
        await repos.watchlistInstruments.update(userId, updatedWatchlist);
      }

      return {
        analysisInstrumentId: analysisInstrument.id,
        analysisInstrumentCreated,
        ...copyCounts,
      };
    });
  }
}
