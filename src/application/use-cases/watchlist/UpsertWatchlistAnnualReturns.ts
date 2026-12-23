import { createWatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  UpsertAnnualReturnsInputSchema,
  type UpsertAnnualReturnsInput,
  type UpsertAnnualReturnsResponseDto,
} from "@/shared/contracts/instruments.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;

export interface UpsertWatchlistAnnualReturnsRepositories {
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "upsertMany" | "deleteByInstrumentAndYears"
  >;
}

export class UpsertWatchlistAnnualReturnsUseCase {
  private readonly unitOfWork: UnitOfWork<UpsertWatchlistAnnualReturnsRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpsertWatchlistAnnualReturnsRepositories>,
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
    const parsed = UpsertAnnualReturnsInputSchema.parse(input);
    const entries = parsed.entries;
    const rawDeletions = parsed.deletions;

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
      createWatchlistAnnualReturn({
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
      const instrument = await repos.watchlistInstruments.findById(
        userId,
        instrumentId,
      );
      if (instrument === null) {
        throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
          instrumentId,
        });
      }

      if (uniqueDeletions.length > 0) {
        await repos.watchlistAnnualReturns.deleteByInstrumentAndYears(
          userId,
          instrumentId,
          uniqueDeletions,
        );
      }

      if (entities.length > 0) {
        await repos.watchlistAnnualReturns.upsertMany(userId, entities);
      }

      return {
        instrumentId,
        upsertedCount: entities.length,
        deletedCount: uniqueDeletions.length,
      };
    });
  }
}
