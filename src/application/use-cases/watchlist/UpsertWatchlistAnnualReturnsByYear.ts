import { createWatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  UpsertAnnualReturnsByYearInputSchema,
  type UpsertAnnualReturnsByYearInput,
  type UpsertAnnualReturnsByYearResponseDto,
} from "@/shared/contracts/instruments.contract";

export interface UpsertWatchlistAnnualReturnsByYearRepositories {
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findByIds"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "upsertMany"
  >;
}

export class UpsertWatchlistAnnualReturnsByYearUseCase {
  private readonly unitOfWork: UnitOfWork<UpsertWatchlistAnnualReturnsByYearRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpsertWatchlistAnnualReturnsByYearRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: UpsertAnnualReturnsByYearInput,
  ): Promise<UpsertAnnualReturnsByYearResponseDto> {
    const parsed = UpsertAnnualReturnsByYearInputSchema.parse(input);

    const seenInstrumentIds = new Set<string>();
    for (const entry of parsed.entries) {
      if (seenInstrumentIds.has(entry.instrumentId)) {
        throw new ValidationError(
          "No se puede repetir el mismo instrumento en el mismo año.",
          { instrumentId: entry.instrumentId },
        );
      }
      seenInstrumentIds.add(entry.instrumentId);
    }

    const nowIso = this.clock.nowIso();
    const entities = parsed.entries.map((entry) =>
      createWatchlistAnnualReturn({
        id: crypto.randomUUID(),
        userId,
        instrumentId: entry.instrumentId,
        year: parsed.year,
        returnBps: entry.returnBps,
        source: "manual",
        updatedAt: nowIso,
      }),
    );

    const requestedIds = [...seenInstrumentIds];

    return this.unitOfWork.run(async (repos) => {
      const existingInstruments = await repos.watchlistInstruments.findByIds(
        userId,
        requestedIds,
      );
      const foundIds = new Set(existingInstruments.map((inst) => inst.id));
      const missingInstrumentIds = requestedIds.filter(
        (id) => !foundIds.has(id),
      );

      if (missingInstrumentIds.length > 0) {
        throw new NotFoundError(
          "Uno o más instrumentos de Watchlist no existen.",
          { missingInstrumentIds },
        );
      }

      await repos.watchlistAnnualReturns.upsertMany(userId, entities);

      return {
        year: parsed.year,
        upsertedCount: entities.length,
      };
    });
  }
}
