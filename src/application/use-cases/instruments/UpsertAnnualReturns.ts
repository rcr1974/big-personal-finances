import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import type {
  UpsertAnnualReturnsInput,
  UpsertAnnualReturnsResponseDto,
} from "@/shared/contracts/instruments.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;

export interface UpsertAnnualReturnsRepositories {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "upsertMany" | "deleteByInstrumentAndYears"
  >;
}

export class UpsertAnnualReturnsUseCase {
  private readonly unitOfWork: UnitOfWork<UpsertAnnualReturnsRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpsertAnnualReturnsRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    instrumentId: string,
    input: UpsertAnnualReturnsInput,
  ): Promise<UpsertAnnualReturnsResponseDto> {
    const entries = input.entries ?? [];
    const rawDeletions = input.deletions ?? [];

    if (entries.length === 0 && rawDeletions.length === 0) {
      throw new ValidationError(
        "Debe incluir al menos un año a guardar o eliminar.",
      );
    }

    const entryYears = new Set<number>();
    for (const entry of entries) {
      if (entryYears.has(entry.year)) {
        throw new ValidationError(
          "No se puede repetir el mismo año en la misma solicitud.",
          { year: entry.year },
        );
      }
      entryYears.add(entry.year);
    }

    const uniqueDeletions: number[] = [];
    const seenDeletions = new Set<number>();
    for (const year of rawDeletions) {
      if (
        !Number.isSafeInteger(year) ||
        year < MIN_ANALYSIS_YEAR ||
        year > MAX_ANALYSIS_YEAR
      ) {
        throw new ValidationError(
          `El año debe ser un entero entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
          { field: "deletions", value: year },
        );
      }
      if (entryYears.has(year)) {
        throw new ValidationError(
          "Un mismo año no puede guardarse y eliminarse a la vez.",
          { year },
        );
      }
      if (!seenDeletions.has(year)) {
        seenDeletions.add(year);
        uniqueDeletions.push(year);
      }
    }

    const nowIso = this.clock.nowIso();
    const entities = entries.map((entry) =>
      createInstrumentAnnualReturn({
        id: crypto.randomUUID(),
        userId,
        instrumentId,
        year: entry.year,
        returnBps: entry.returnBps,
        source: "manual",
        updatedAt: nowIso,
      }),
    );

    return this.unitOfWork.run(async (repos) => {
      const instrument = await repos.analysisInstruments.findById(
        userId,
        instrumentId,
      );
      if (instrument === null) {
        throw new NotFoundError("Instrumento de análisis no encontrado.", {
          instrumentId,
        });
      }

      if (uniqueDeletions.length > 0) {
        await repos.instrumentAnnualReturns.deleteByInstrumentAndYears(
          userId,
          instrumentId,
          uniqueDeletions,
        );
      }

      if (entities.length > 0) {
        await repos.instrumentAnnualReturns.upsertMany(userId, entities);
      }

      return {
        instrumentId,
        upsertedCount: entities.length,
        deletedCount: uniqueDeletions.length,
      };
    });
  }
}
