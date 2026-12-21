import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  DefaultBenchmarkSeed,
  MSCI_WORLD_BENCHMARK_KEY,
} from "@/domain/services/DefaultBenchmarkSeed";

export interface EnsureDefaultBenchmarkRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findByBenchmarkKey" | "save"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "insertMany"
  >;
}

export class EnsureDefaultBenchmarkUseCase {
  private readonly unitOfWork: UnitOfWork<EnsureDefaultBenchmarkRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<EnsureDefaultBenchmarkRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string): Promise<AnalysisInstrument> {
    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.analysisInstruments.findByBenchmarkKey(
        userId,
        MSCI_WORLD_BENCHMARK_KEY,
      );

      if (existing !== null) {
        return existing;
      }

      const nowIso = this.clock.nowIso();
      const seed = DefaultBenchmarkSeed.build({
        userId,
        nowIso,
        generateId: () => crypto.randomUUID(),
      });

      await repos.analysisInstruments.save(userId, seed.instrument);
      await repos.instrumentAnnualReturns.insertMany(
        userId,
        seed.annualReturns,
      );

      return seed.instrument;
    });
  }
}
