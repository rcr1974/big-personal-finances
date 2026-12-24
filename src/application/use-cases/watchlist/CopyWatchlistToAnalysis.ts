import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import {
  CopyWatchlistToAnalysisInputSchema,
  type CopyWatchlistToAnalysisInput,
  type CopyWatchlistToAnalysisResponseDto,
} from "@/shared/contracts/watchlist.contract";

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
          {
            instrumentId: watchlistInstrumentId,
            type: watchlist.type,
          },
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

      let analysisInstrument =
        await repos.analysisInstruments.findByLinkedVehicleId(
          userId,
          vehicle.id,
        );
      let analysisInstrumentCreated = false;

      if (analysisInstrument === null) {
        analysisInstrument = createAnalysisInstrument({
          id: crypto.randomUUID(),
          userId,
          name: vehicle.name,
          isinOrTicker:
            vehicle.isinOrTicker ?? watchlist.isin ?? watchlist.ticker,
          yahooTicker: vehicle.yahooTicker ?? watchlist.yahooTicker,
          type: vehicle.type,
          linkedVehicleId: vehicle.id,
          isBenchmark: false,
          benchmarkKey: null,
          notes: null,
          nowIso,
        });
        await repos.analysisInstruments.save(userId, analysisInstrument);
        analysisInstrumentCreated = true;
      }

      const [sourceAnnuals, sourceMonthlies] = await Promise.all([
        repos.watchlistAnnualReturns.findByInstrument(userId, watchlist.id),
        repos.watchlistMonthlyReturns.findByInstrument(userId, watchlist.id),
      ]);

      let annualsToCopy = sourceAnnuals;
      let annualSkippedCount = 0;
      let monthliesToCopy = sourceMonthlies;
      let monthlySkippedCount = 0;

      if (parsed.conflictPolicy === "replace_all") {
        await repos.instrumentAnnualReturns.deleteByInstrument(
          userId,
          analysisInstrument.id,
        );
        await repos.instrumentMonthlyReturns.deleteByInstrument(
          userId,
          analysisInstrument.id,
        );
      } else if (parsed.conflictPolicy === "skip_conflicts") {
        const [existingAnnuals, existingMonthlies] = await Promise.all([
          repos.instrumentAnnualReturns.findByInstrument(
            userId,
            analysisInstrument.id,
          ),
          repos.instrumentMonthlyReturns.findByInstrument(
            userId,
            analysisInstrument.id,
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
          instrumentId: analysisInstrument.id,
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
          instrumentId: analysisInstrument.id,
          yearMonth: entry.yearMonth,
          closePrice: entry.closePrice,
          returnBps: entry.returnBps,
          source: entry.source,
          updatedAt: nowIso,
        }),
      );

      if (monthlyEntities.length > 0) {
        await repos.instrumentMonthlyReturns.upsertMany(
          userId,
          monthlyEntities,
        );
      }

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
        annualCopiedCount: annualEntities.length,
        annualSkippedCount,
        monthlyCopiedCount: monthlyEntities.length,
        monthlySkippedCount,
      };
    });
  }
}
