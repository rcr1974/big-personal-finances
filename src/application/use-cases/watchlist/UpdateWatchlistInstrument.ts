import {
  assertCatalogKeyAllowed,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";
import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
  toWatchlistInstrumentDto,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";
import {
  updateWatchlistInstrument,
  type WatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";
import {
  buildWatchlistLinks,
  type WatchlistLink,
} from "@/domain/entities/WatchlistLink";
import {
  deduplicateWatchlistTags,
  type WatchlistTag,
} from "@/domain/entities/WatchlistTag";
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
  readonly catalogOptions?: CatalogOptionSeedRepo | undefined;
}

type ParsedUpdateInput = ReturnType<
  typeof UpdateWatchlistInstrumentInputSchema.parse
>;

async function assertNoBenchmarkCycle(params: {
  readonly watchlistRepo: UpdateWatchlistInstrumentRepositories["watchlistInstruments"];
  readonly userId: string;
  readonly instrumentId: string;
  readonly benchmark: WatchlistInstrument;
}): Promise<void> {
  const { watchlistRepo, userId, instrumentId, benchmark } = params;
  const visited = new Set<string>([instrumentId, benchmark.id]);
  let cursorId = benchmark.benchmarkInstrumentId;

  while (cursorId !== null) {
    if (cursorId === instrumentId) {
      throw new ValidationError(
        "La asignación de benchmark genera una referencia circular entre instrumentos.",
        {
          field: "benchmarkInstrumentId",
          benchmarkInstrumentId: benchmark.id,
        },
      );
    }
    if (visited.has(cursorId)) {
      break;
    }
    visited.add(cursorId);
    const ancestor = await watchlistRepo.findById(userId, cursorId);
    cursorId = ancestor?.benchmarkInstrumentId ?? null;
  }
}

async function validateWatchlistUpdateConstraints(params: {
  readonly repos: UpdateWatchlistInstrumentRepositories;
  readonly userId: string;
  readonly existing: WatchlistInstrument;
  readonly parsed: ParsedUpdateInput;
  readonly nowIso: string;
}): Promise<string | null> {
  const { repos, userId, existing, parsed, nowIso } = params;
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
    existing.isBenchmark || existing.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY;
  if (isSystemBenchmark && effectiveType !== "index") {
    throw new ValidationError(
      "No se puede cambiar el tipo del índice de referencia del sistema.",
      { field: "type" },
    );
  }

  if (parsed.type !== undefined && parsed.type !== "index") {
    await assertCatalogKeyAllowed({
      repo: repos.catalogOptions,
      userId,
      catalogType: "vehicle_type",
      key: parsed.type,
      nowIso,
      allowedInactiveKeys: new Set([existing.type]),
    });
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

  if (effectiveBenchmarkId === null) {
    return null;
  }

  if (effectiveBenchmarkId === existing.id) {
    throw new ValidationError(
      "Un instrumento no puede apuntar a sí mismo como benchmark de referencia.",
      {
        field: "benchmarkInstrumentId",
        benchmarkInstrumentId: effectiveBenchmarkId,
      },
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

  await assertNoBenchmarkCycle({
    watchlistRepo: repos.watchlistInstruments,
    userId,
    instrumentId: existing.id,
    benchmark,
  });

  return benchmark.name;
}

async function syncWatchlistLinksAndTags(params: {
  readonly repos: UpdateWatchlistInstrumentRepositories;
  readonly userId: string;
  readonly instrumentId: string;
  readonly linksInput: ParsedUpdateInput["links"];
  readonly tagsInput: ParsedUpdateInput["tags"];
  readonly nowIso: string;
}): Promise<{
  readonly finalLinks: WatchlistLink[];
  readonly finalTags: WatchlistTag[];
}> {
  const { repos, userId, instrumentId, linksInput, tagsInput, nowIso } = params;

  let finalLinks = await repos.watchlistLinks.findByInstrument(
    userId,
    instrumentId,
  );
  if (linksInput !== undefined) {
    finalLinks = buildWatchlistLinks({
      userId,
      instrumentId,
      links: linksInput,
      createdAt: nowIso,
      generateId: () => crypto.randomUUID(),
    });
    await repos.watchlistLinks.replaceForInstrument(
      userId,
      instrumentId,
      finalLinks,
    );
  }

  let finalTags = await repos.watchlistTags.findByInstrument(
    userId,
    instrumentId,
  );
  if (tagsInput !== undefined) {
    finalTags = deduplicateWatchlistTags({
      userId,
      instrumentId,
      tags: tagsInput,
      createdAt: nowIso,
      generateId: () => crypto.randomUUID(),
    });
    await repos.watchlistTags.replaceForInstrument(
      userId,
      instrumentId,
      finalTags,
    );
  }

  return { finalLinks, finalTags };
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

      const benchmarkInstrumentName = await validateWatchlistUpdateConstraints({
        repos,
        userId,
        existing,
        parsed,
        nowIso,
      });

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

      const effectiveType = parsed.type ?? existing.type;
      if (existing.type === "index" && effectiveType !== "index") {
        await repos.watchlistInstruments.clearBenchmarkReferences(
          userId,
          existing.id,
        );
      }

      const { finalLinks, finalTags } = await syncWatchlistLinksAndTags({
        repos,
        userId,
        instrumentId: existing.id,
        linksInput,
        tagsInput,
        nowIso,
      });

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
