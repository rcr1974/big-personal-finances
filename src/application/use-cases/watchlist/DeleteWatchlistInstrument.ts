import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type {
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";

export interface DeleteWatchlistInstrumentRepositories {
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "delete"
  >;
  readonly watchlistLinks: Pick<WatchlistLinkRepository, "deleteByInstrument">;
  readonly watchlistTags: Pick<WatchlistTagRepository, "deleteByInstrument">;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "deleteByInstrument"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "deleteByInstrument"
  >;
}

export class DeleteWatchlistInstrumentUseCase {
  private readonly unitOfWork: UnitOfWork<DeleteWatchlistInstrumentRepositories>;

  constructor(unitOfWork: UnitOfWork<DeleteWatchlistInstrumentRepositories>) {
    this.unitOfWork = unitOfWork;
  }

  async execute(userId: string, instrumentId: string): Promise<void> {
    await this.unitOfWork.run(async (repos) => {
      const existing = await repos.watchlistInstruments.findById(
        userId,
        instrumentId,
      );

      if (existing === null) {
        throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
          instrumentId,
        });
      }

      if (
        existing.isBenchmark ||
        existing.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY
      ) {
        throw new ConflictError(
          "No se puede eliminar el índice de referencia del sistema.",
          {
            instrumentId,
            benchmarkKey: existing.benchmarkKey,
          },
        );
      }

      await repos.watchlistLinks.deleteByInstrument(userId, instrumentId);
      await repos.watchlistTags.deleteByInstrument(userId, instrumentId);
      await repos.watchlistAnnualReturns.deleteByInstrument(
        userId,
        instrumentId,
      );
      await repos.watchlistMonthlyReturns.deleteByInstrument(
        userId,
        instrumentId,
      );
      await repos.watchlistInstruments.delete(userId, instrumentId);
    });
  }
}
