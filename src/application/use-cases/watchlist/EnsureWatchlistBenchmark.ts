import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { Clock } from "@/domain/ports/Clock";
import type {
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  DefaultBenchmarkSeed,
  MSCI_WORLD_BENCHMARK_KEY,
} from "@/domain/services/DefaultBenchmarkSeed";

export interface EnsureWatchlistBenchmarkRepositories {
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findByBenchmarkKey" | "save"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "insertMany"
  >;
}

export class EnsureWatchlistBenchmarkUseCase {
  private readonly unitOfWork: UnitOfWork<EnsureWatchlistBenchmarkRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<EnsureWatchlistBenchmarkRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string): Promise<WatchlistInstrument> {
    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.watchlistInstruments.findByBenchmarkKey(
        userId,
        MSCI_WORLD_BENCHMARK_KEY,
      );

      if (existing !== null) {
        return existing;
      }

      const nowIso = this.clock.nowIso();
      const seed = DefaultBenchmarkSeed.buildWatchlist({
        userId,
        nowIso,
        generateId: () => crypto.randomUUID(),
      });

      await repos.watchlistInstruments.save(userId, seed.instrument);
      await repos.watchlistAnnualReturns.insertMany(userId, seed.annualReturns);

      return seed.instrument;
    });
  }
}
