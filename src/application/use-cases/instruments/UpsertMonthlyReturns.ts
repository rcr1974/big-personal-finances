import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  UpsertMonthlyReturnsInputSchema,
  type UpsertMonthlyReturnsInput,
  type UpsertMonthlyReturnsResponseDto,
} from "@/shared/contracts/instruments.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;

export interface UpsertMonthlyReturnsRepositories {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "upsertMany" | "deleteByInstrumentAndYearMonths"
  >;
}

export class UpsertMonthlyReturnsUseCase {
  private readonly unitOfWork: UnitOfWork<UpsertMonthlyReturnsRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpsertMonthlyReturnsRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    instrumentId: string,
    input: UpsertMonthlyReturnsInput,
  ): Promise<UpsertMonthlyReturnsResponseDto> {
    const parsed = UpsertMonthlyReturnsInputSchema.parse(input);
    const entries = parsed.entries;
    const rawDeletions = parsed.deletions;

    const entryYearMonths = new Set<string>();
    for (const entry of entries) {
      if (entryYearMonths.has(entry.yearMonth)) {
        throw new ValidationError(
          "No se puede repetir el mismo periodo mensual en la misma solicitud.",
          { yearMonth: entry.yearMonth },
        );
      }
      entryYearMonths.add(entry.yearMonth);
    }

    const uniqueDeletions: string[] = [];
    const seenDeletions = new Set<string>();
    for (const yearMonth of rawDeletions) {
      const ym = YearMonth.parse(yearMonth);
      if (ym.year < MIN_ANALYSIS_YEAR || ym.year > MAX_ANALYSIS_YEAR) {
        throw new ValidationError(
          `El año del periodo mensual debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
          { field: "deletions", value: yearMonth },
        );
      }
      if (entryYearMonths.has(yearMonth)) {
        throw new ValidationError(
          "Un mismo periodo mensual no puede guardarse y eliminarse a la vez.",
          { yearMonth },
        );
      }
      if (!seenDeletions.has(yearMonth)) {
        seenDeletions.add(yearMonth);
        uniqueDeletions.push(yearMonth);
      }
    }

    const nowIso = this.clock.nowIso();
    const entities = entries.map((entry) =>
      createInstrumentMonthlyReturn({
        id: crypto.randomUUID(),
        userId,
        instrumentId,
        yearMonth: entry.yearMonth,
        closePrice: entry.closePrice,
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
        await repos.instrumentMonthlyReturns.deleteByInstrumentAndYearMonths(
          userId,
          instrumentId,
          uniqueDeletions,
        );
      }

      if (entities.length > 0) {
        await repos.instrumentMonthlyReturns.upsertMany(userId, entities);
      }

      return {
        instrumentId,
        upsertedCount: entities.length,
        deletedCount: uniqueDeletions.length,
      };
    });
  }
}
