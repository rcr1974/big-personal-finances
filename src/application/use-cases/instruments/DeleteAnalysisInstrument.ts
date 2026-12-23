import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";

export interface DeleteAnalysisInstrumentRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findById" | "delete"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "deleteByInstrument"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "deleteByInstrument"
  >;
}

export class DeleteAnalysisInstrumentUseCase {
  private readonly unitOfWork: UnitOfWork<DeleteAnalysisInstrumentRepositories>;

  constructor(unitOfWork: UnitOfWork<DeleteAnalysisInstrumentRepositories>) {
    this.unitOfWork = unitOfWork;
  }

  async execute(userId: string, instrumentId: string): Promise<void> {
    await this.unitOfWork.run(async (repos) => {
      const existing = await repos.analysisInstruments.findById(
        userId,
        instrumentId,
      );

      if (existing === null) {
        throw new NotFoundError("Instrumento de análisis no encontrado.", {
          instrumentId,
        });
      }

      if (
        existing.isBenchmark ||
        existing.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY
      ) {
        throw new ConflictError(
          "No se puede eliminar un índice de referencia del sistema.",
          {
            instrumentId,
            benchmarkKey: existing.benchmarkKey,
          },
        );
      }

      await repos.instrumentMonthlyReturns.deleteByInstrument(
        userId,
        instrumentId,
      );
      await repos.instrumentAnnualReturns.deleteByInstrument(
        userId,
        instrumentId,
      );
      await repos.analysisInstruments.delete(userId, instrumentId);
    });
  }
}
