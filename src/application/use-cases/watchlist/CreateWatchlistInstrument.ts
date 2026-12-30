import { createWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { buildWatchlistLinks } from "@/domain/entities/WatchlistLink";
import { deduplicateWatchlistTags } from "@/domain/entities/WatchlistTag";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  VehicleRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  CreateWatchlistInstrumentInputSchema,
  type CreateWatchlistInstrumentInput,
  type WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import {
  assertCatalogKeyAllowed,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";
import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
  toWatchlistInstrumentDto,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";

export interface CreateWatchlistInstrumentRepositories {
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "save"
  >;
  readonly watchlistLinks: Pick<WatchlistLinkRepository, "insertMany">;
  readonly watchlistTags: Pick<WatchlistTagRepository, "insertMany">;
  readonly vehicles: Pick<VehicleRepository, "findById" | "findAll">;
  readonly catalogOptions?: CatalogOptionSeedRepo | undefined;
}

export class CreateWatchlistInstrumentUseCase {
  private readonly unitOfWork: UnitOfWork<CreateWatchlistInstrumentRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<CreateWatchlistInstrumentRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: CreateWatchlistInstrumentInput,
  ): Promise<WatchlistInstrumentDto> {
    const parsed = CreateWatchlistInstrumentInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      if (parsed.type !== "index") {
        await assertCatalogKeyAllowed({
          repo: repos.catalogOptions,
          userId,
          catalogType: "vehicle_type",
          key: parsed.type,
          nowIso,
        });
      }

      if (parsed.type === "index" && parsed.linkedVehicleId !== null) {
        throw new ValidationError(
          "Un índice de referencia no puede vincularse a un vehículo de Cartera.",
          { field: "linkedVehicleId" },
        );
      }

      if (parsed.linkedVehicleId !== null) {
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
      if (parsed.benchmarkInstrumentId !== null) {
        const benchmark = await repos.watchlistInstruments.findById(
          userId,
          parsed.benchmarkInstrumentId,
        );
        if (benchmark === null) {
          throw new ValidationError(
            "El benchmark de referencia indicado no existe en tu Watchlist.",
            {
              field: "benchmarkInstrumentId",
              benchmarkInstrumentId: parsed.benchmarkInstrumentId,
            },
          );
        }
        if (benchmark.type !== "index") {
          throw new ValidationError(
            "El benchmark de referencia debe ser un instrumento de tipo índice.",
            {
              field: "benchmarkInstrumentId",
              benchmarkInstrumentId: parsed.benchmarkInstrumentId,
            },
          );
        }
        benchmarkInstrumentName = benchmark.name;
      }

      const instrumentId = crypto.randomUUID();
      const instrument = createWatchlistInstrument({
        id: instrumentId,
        userId,
        name: parsed.name,
        isin: parsed.isin,
        ticker: parsed.ticker,
        yahooTicker: parsed.yahooTicker ?? null,
        morningstarId: parsed.morningstarId,
        type: parsed.type,
        assetManager: parsed.assetManager,
        category: parsed.category,
        aumMillions: parsed.aumMillions,
        aumCurrency: parsed.aumCurrency,
        dividendYieldBps: parsed.dividendYieldBps,
        terBps: parsed.terBps,
        benchmarkInstrumentId: parsed.benchmarkInstrumentId,
        benchmarkLabel: parsed.benchmarkLabel,
        linkedVehicleId: parsed.linkedVehicleId,
        benchmarkKey: null,
        isBenchmark: false,
        description: parsed.description,
        notes: parsed.notes,
        nowIso,
      });

      const links = buildWatchlistLinks({
        userId,
        instrumentId,
        links: parsed.links,
        createdAt: nowIso,
        generateId: () => crypto.randomUUID(),
      });

      const tags = deduplicateWatchlistTags({
        userId,
        instrumentId,
        tags: parsed.tags,
        createdAt: nowIso,
        generateId: () => crypto.randomUUID(),
      });

      await repos.watchlistInstruments.save(userId, instrument);
      if (links.length > 0) {
        await repos.watchlistLinks.insertMany(userId, links);
      }
      if (tags.length > 0) {
        await repos.watchlistTags.insertMany(userId, tags);
      }

      const vehicles = await repos.vehicles.findAll(userId, {
        includeArchived: true,
      });
      const portfolioIndex = buildPortfolioMatchIndex(vehicles);

      return toWatchlistInstrumentDto(instrument, {
        benchmarkInstrumentName,
        portfolioMatch: resolvePortfolioMatch(instrument, portfolioIndex),
        links,
        tags,
      });
    });
  }
}
