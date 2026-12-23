import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { buildWatchlistLinks } from "@/domain/entities/WatchlistLink";
import { deduplicateWatchlistTags } from "@/domain/entities/WatchlistTag";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import {
  UpdateWatchlistInstrumentInputSchema,
  type UpdateWatchlistInstrumentInput,
  type WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
  toWatchlistInstrumentDto,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";

export interface UpdateWatchlistInstrumentRepositories {
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "update" | "clearBenchmarkReferences"
  >;
  readonly watchlistLinks: Pick<
    WatchlistLinkRepository,
    "findByInstrument" | "replaceForInstrument"
  >;
  readonly watchlistTags: Pick<
    WatchlistTagRepository,
    "findByInstrument" | "replaceForInstrument"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "getStatsByInstrument"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "getStatsByInstrument"
  >;
  readonly vehicles: Pick<VehicleRepository, "findById" | "findAll">;
}

export class UpdateWatchlistInstrumentUseCase {
  private readonly unitOfWork: UnitOfWork<UpdateWatchlistInstrumentRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpdateWatchlistInstrumentRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    instrumentId: string,
    input: UpdateWatchlistInstrumentInput,
  ): Promise<WatchlistInstrumentDto> {
    const parsed = UpdateWatchlistInstrumentInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.watchlistInstruments.findById(
        userId,
        instrumentId,
      );

      if (existing === null) {
        throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
          instrumentId,
        });
      }

      const effectiveType = parsed.type ?? existing.type;
      const effectiveBenchmarkId =
        parsed.benchmarkInstrumentId !== undefined
          ? parsed.benchmarkInstrumentId
          : existing.benchmarkInstrumentId;
      const effectiveLinkedVehicleId =
        parsed.linkedVehicleId !== undefined
          ? parsed.linkedVehicleId
          : existing.linkedVehicleId;

      const isSystemBenchmark =
        existing.isBenchmark ||
        existing.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY;
      if (isSystemBenchmark && effectiveType !== "index") {
        throw new ValidationError(
          "No se puede cambiar el tipo del índice de referencia del sistema.",
          { field: "type" },
        );
      }

      if (effectiveType === "index" && effectiveLinkedVehicleId !== null) {
        throw new ValidationError(
          "Un índice de referencia no puede vincularse a un vehículo de Cartera.",
          { field: "linkedVehicleId" },
        );
      }

      if (
        parsed.linkedVehicleId !== undefined &&
        parsed.linkedVehicleId !== null
      ) {
        const vehicle = await repos.vehicles.findById(
          userId,
          parsed.linkedVehicleId,
        );
        if (vehicle === null) {
          throw new NotFoundError("Vehículo vinculado no encontrado.", {
            linkedVehicleId: parsed.linkedVehicleId,
          });
        }
      }

      let benchmarkInstrumentName: string | null = null;
      if (effectiveBenchmarkId !== null) {
        if (effectiveBenchmarkId === existing.id) {
          throw new ValidationError(
            "Un instrumento no puede apuntar a sí mismo como benchmark de referencia.",
            { field: "benchmarkInstrumentId", benchmarkInstrumentId: effectiveBenchmarkId },
          );
        }

        const benchmark = await repos.watchlistInstruments.findById(
          userId,
          effectiveBenchmarkId,
        );
        if (benchmark === null) {
          throw new ValidationError(
            "El benchmark de referencia indicado no existe en tu Watchlist.",
            {
              field: "benchmarkInstrumentId",
              benchmarkInstrumentId: effectiveBenchmarkId,
            },
          );
        }
        if (benchmark.type !== "index") {
          throw new ValidationError(
            "El benchmark de referencia debe ser un instrumento de tipo índice.",
            {
              field: "benchmarkInstrumentId",
              benchmarkInstrumentId: effectiveBenchmarkId,
            },
          );
        }
        benchmarkInstrumentName = benchmark.name;
      }

      const { links: linksInput, tags: tagsInput, ...scalarChanges } = parsed;
      const updated = updateWatchlistInstrument(
        existing,
        scalarChanges,
        nowIso,
        {
          allowNoScalarChanges:
            linksInput !== undefined || tagsInput !== undefined,
        },
      );

      await repos.watchlistInstruments.update(userId, updated);

      if (existing.type === "index" && effectiveType !== "index") {
        await repos.watchlistInstruments.clearBenchmarkReferences(
          userId,
          existing.id,
        );
      }

      let finalLinks = await repos.watchlistLinks.findByInstrument(
        userId,
        existing.id,
      );
      if (linksInput !== undefined) {
        finalLinks = buildWatchlistLinks({
          userId,
          instrumentId: existing.id,
          links: linksInput,
          createdAt: nowIso,
          generateId: () => crypto.randomUUID(),
        });
        await repos.watchlistLinks.replaceForInstrument(
          userId,
          existing.id,
          finalLinks,
        );
      }

      let finalTags = await repos.watchlistTags.findByInstrument(
        userId,
        existing.id,
      );
      if (tagsInput !== undefined) {
        finalTags = deduplicateWatchlistTags({
          userId,
          instrumentId: existing.id,
          tags: tagsInput,
          createdAt: nowIso,
          generateId: () => crypto.randomUUID(),
        });
        await repos.watchlistTags.replaceForInstrument(
          userId,
          existing.id,
          finalTags,
        );
      }

      const [annualStatsByInstrument, monthlyStatsByInstrument, vehicles] =
        await Promise.all([
          repos.watchlistAnnualReturns.getStatsByInstrument(userId),
          repos.watchlistMonthlyReturns.getStatsByInstrument(userId),
          repos.vehicles.findAll(userId, { includeArchived: true }),
        ]);
      const portfolioIndex = buildPortfolioMatchIndex(vehicles);

      return toWatchlistInstrumentDto(updated, {
        benchmarkInstrumentName,
        portfolioMatch: resolvePortfolioMatch(updated, portfolioIndex),
        links: finalLinks,
        tags: finalTags,
        stats: annualStatsByInstrument.get(updated.id),
        monthlyStats: monthlyStatsByInstrument.get(updated.id),
      });
    });
  }
}
