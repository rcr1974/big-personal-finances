import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import type {
  UpsertAnnualReturnsByYearInput,
  UpsertAnnualReturnsByYearResponseDto,
} from "@/shared/contracts/instruments.contract";

export interface UpsertAnnualReturnsByYearRepositories {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findByIds">;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "upsertMany"
  >;
}

export class UpsertAnnualReturnsByYearUseCase {
  private readonly unitOfWork: UnitOfWork<UpsertAnnualReturnsByYearRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpsertAnnualReturnsByYearRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: UpsertAnnualReturnsByYearInput,
  ): Promise<UpsertAnnualReturnsByYearResponseDto> {
    if (input.entries.length === 0) {
      throw new ValidationError("Debe incluir al menos un instrumento.");
    }

    const seenInstrumentIds = new Set<string>();
    for (const entry of input.entries) {
      if (seenInstrumentIds.has(entry.instrumentId)) {
        throw new ValidationError(
          "No se puede repetir el mismo instrumento en el mismo año.",
          { instrumentId: entry.instrumentId },
        );
      }
      seenInstrumentIds.add(entry.instrumentId);
    }

    const nowIso = this.clock.nowIso();
    const entities = input.entries.map((entry) =>
      createInstrumentAnnualReturn({
        id: crypto.randomUUID(),
        userId,
        instrumentId: entry.instrumentId,
        year: input.year,
        returnBps: entry.returnBps,
        source: "manual",
        updatedAt: nowIso,
      }),
    );

    const requestedIds = [...seenInstrumentIds];

    return this.unitOfWork.run(async (repos) => {
      const existingInstruments = await repos.analysisInstruments.findByIds(
        userId,
        requestedIds,
      );
      const foundIds = new Set(existingInstruments.map((inst) => inst.id));
      const missingInstrumentIds = requestedIds.filter(
        (id) => !foundIds.has(id),
      );

      if (missingInstrumentIds.length > 0) {
        throw new NotFoundError(
          "Uno o más instrumentos de análisis no existen.",
          { missingInstrumentIds },
        );
      }

      await repos.instrumentAnnualReturns.upsertMany(userId, entities);

      return {
        year: input.year,
        upsertedCount: entities.length,
      };
    });
  }
}
