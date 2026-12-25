import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  CreateWatchlistInstrumentUseCase,
  EnsureWatchlistBenchmarkUseCase,
  UpdateWatchlistInstrumentUseCase,
  type CreateWatchlistInstrumentRepositories,
  type EnsureWatchlistBenchmarkRepositories,
  type UpdateWatchlistInstrumentRepositories,
} from "@/application/use-cases/watchlist";
import {
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistLinkRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistLinkRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleWatchlistTagRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistTagRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s32-a";
const USER_B = "user-s32-b";

describe("Casos de uso Watchlist: Benchmark, Create y Update (Spec 14 — S32)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("EnsureWatchlistBenchmark siembra MSCI World EUR (2001–2025) idempotente, aislado por usuario y con rollback real en UnitOfWork", async () => {
    const first =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);
    const second =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);

    expect(second.id).toBe(first.id);
    expect(first.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(first.isBenchmark).toBe(true);
    expect(first.type).toBe("index");
    expect(first.name).toBe("MSCI World (EUR, Acumulación)");
    expect(first.ticker).toBe("NDDUWI");

    const annualsA =
      await container.repositories.watchlistAnnualReturns.findByInstrument(
        USER_A,
        first.id,
      );
    expect(annualsA).toHaveLength(25);
    expect(annualsA[0]?.year).toBe(2001);
    expect(annualsA[0]?.returnBps).toBe(-1218);
    expect(annualsA[24]?.year).toBe(2025);
    expect(annualsA[24]?.returnBps).toBe(677);

    // Aislamiento por usuario
    const benchB =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_B);
    expect(benchB.id).not.toBe(first.id);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_B),
    ).toBe(25);

    // Rollback real en UnitOfWork si falla insertMany de anuales
    const failingUser = "user-s32-seed-rollback";
    const failingUow =
      new DrizzleUnitOfWork<EnsureWatchlistBenchmarkRepositories>(
        container.db,
        (tx) => ({
          watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
          watchlistAnnualReturns: {
            insertMany: async () => {
              throw new Error("Fallo controlado al sembrar anuales Watchlist");
            },
          },
        }),
      );
    const failingSeed = new EnsureWatchlistBenchmarkUseCase(failingUow, clock);
    await expect(failingSeed.execute(failingUser)).rejects.toThrow(
      "Fallo controlado al sembrar anuales Watchlist",
    );
    expect(
      await container.repositories.watchlistInstruments.countByUser(
        failingUser,
      ),
    ).toBe(0);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(
        failingUser,
      ),
    ).toBe(0);
  });

  it("CreateWatchlistInstrument y UpdateWatchlistInstrument validan benchmarkInstrumentId, linkedVehicleId, aislamiento BOLA y rollback atómico en UnitOfWork", async () => {
    const benchA =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);
    const benchB =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_B);

    const vehicleA = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vehículo A",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    const vehicleB = await container.useCases.vehicles.create.execute(USER_B, {
      name: "Vehículo B",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    const nonIndexA = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Fondo Normal A",
        type: "fund",
      },
    );

    // benchmarkInstrumentId de otro usuario, inexistente o no-índice -> ValidationError (400)
    await expect(
      container.useCases.watchlist.create.execute(USER_A, {
        name: "Bench ajeno",
        type: "fund",
        benchmarkInstrumentId: benchB.id,
      }),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.watchlist.create.execute(USER_A, {
        name: "Bench inexistente",
        type: "fund",
        benchmarkInstrumentId: "99999999-9999-4999-8999-999999999999",
      }),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.watchlist.create.execute(USER_A, {
        name: "Bench no índice",
        type: "fund",
        benchmarkInstrumentId: nonIndexA.id,
      }),
    ).rejects.toThrow(ValidationError);

    // linkedVehicleId ajeno o inexistente -> NotFoundError (404); índice con linkedVehicleId -> ValidationError (400)
    await expect(
      container.useCases.watchlist.create.execute(USER_A, {
        name: "Veh ajeno",
        type: "fund",
        linkedVehicleId: vehicleB.id,
      }),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.create.execute(USER_A, {
        name: "Índice con vehículo",
        type: "index",
        linkedVehicleId: vehicleA.id,
      }),
    ).rejects.toThrow(ValidationError);

    // Rollback real en CreateWatchlistInstrument si falla insertMany de tags tras guardar cabecera + links
    const failingCreateUow =
      new DrizzleUnitOfWork<CreateWatchlistInstrumentRepositories>(
        container.db,
        (tx) => ({
          watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
          watchlistLinks: new DrizzleWatchlistLinkRepository(tx),
          watchlistTags: {
            insertMany: async () => {
              throw new Error("Fallo controlado al guardar etiquetas");
            },
          },
          vehicles: new DrizzleVehicleRepository(tx),
        }),
      );
    const failingCreate = new CreateWatchlistInstrumentUseCase(
      failingCreateUow,
      clock,
    );
    await expect(
      failingCreate.execute(USER_A, {
        name: "Fondo Rollback Alta",
        type: "fund",
        links: [
          {
            provider: "justetf",
            label: "JustETF",
            url: "https://www.justetf.com/es/",
          },
        ],
        tags: ["Rollback"],
      }),
    ).rejects.toThrow("Fallo controlado al guardar etiquetas");

    const afterCreateRollback =
      await container.repositories.watchlistInstruments.findAll(USER_A);
    expect(
      afterCreateRollback.find((i) => i.name === "Fondo Rollback Alta"),
    ).toBeUndefined();
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(0);

    // Crear y luego actualizar parcialmente sin perder links/tags, y luego actualizar links/tags atómicamente
    const created = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Amundi MSCI World",
      isin: "LU0996182563",
      type: "fund",
      terBps: 12,
      benchmarkInstrumentId: benchA.id,
      links: [
        {
          provider: "morningstar",
          label: "Morningstar",
          url: "https://www.morningstar.es/es/",
        },
      ],
      tags: ["Indexado", "Core"],
    });

    clock.setIso("2026-03-04T12:00:00.000Z");
    const partialUpdate = await container.useCases.watchlist.update.execute(
      USER_A,
      created.id,
      { notes: "Nota parcial" },
    );
    expect(partialUpdate.notes).toBe("Nota parcial");
    expect(partialUpdate.isin).toBe("LU0996182563");
    expect(partialUpdate.terBps).toBe(12);
    expect(partialUpdate.links).toHaveLength(1);
    expect(partialUpdate.tags).toEqual(["Core", "Indexado"]);

    // Actualizar solo tags y links (sin cambiar campos escalares)
    clock.setIso("2026-03-06T12:00:00.000Z");
    const childrenUpdate = await container.useCases.watchlist.update.execute(
      USER_A,
      created.id,
      {
        links: [
          {
            provider: "finect",
            label: "Finect",
            url: "https://www.finect.com/fondos-inversion/",
          },
        ],
        tags: ["Bajo Coste", "bajo coste", "Global"],
      },
    );
    expect(childrenUpdate.updatedAt).toBe("2026-03-06T12:00:00.000Z");
    expect(childrenUpdate.links.map((l) => l.provider)).toEqual(["finect"]);
    expect(childrenUpdate.tags).toEqual(["Bajo Coste", "Global"]);

    // Autorreferencia en PATCH -> ValidationError (400)
    const customIdx = await container.useCases.watchlist.create.execute(
      USER_A,
      { name: "S&P 500", type: "index" },
    );
    await expect(
      container.useCases.watchlist.update.execute(USER_A, customIdx.id, {
        benchmarkInstrumentId: customIdx.id,
      }),
    ).rejects.toThrow(ValidationError);

    // Cambiar el tipo del benchmark del sistema (MSCI World) -> ValidationError (400)
    await expect(
      container.useCases.watchlist.update.execute(USER_A, benchA.id, {
        type: "fund",
      }),
    ).rejects.toThrow(ValidationError);

    // Cambiar el tipo de un índice personalizado referenciado como benchmark limpia benchmarkInstrumentId en dependientes
    const dependentFund = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Fondo Dependiente S&P 500",
        type: "fund",
        benchmarkInstrumentId: customIdx.id,
      },
    );
    expect(dependentFund.benchmarkInstrumentId).toBe(customIdx.id);

    const downgradedIndex = await container.useCases.watchlist.update.execute(
      USER_A,
      customIdx.id,
      { type: "etf" },
    );
    expect(downgradedIndex.type).toBe("etf");

    const dependentAfterDowngrade =
      await container.repositories.watchlistInstruments.findById(
        USER_A,
        dependentFund.id,
      );
    expect(dependentAfterDowngrade?.benchmarkInstrumentId).toBeNull();

    // El fondo dependiente sigue siendo editable sin error 400
    const updatedDependent = await container.useCases.watchlist.update.execute(
      USER_A,
      dependentFund.id,
      { notes: "Actualizable tras degradar índice" },
    );
    expect(updatedDependent.notes).toBe("Actualizable tras degradar índice");
    expect(updatedDependent.benchmarkInstrumentId).toBeNull();

    // BOLA en Update -> NotFoundError
    await expect(
      container.useCases.watchlist.update.execute(USER_B, created.id, {
        name: "Intrusión",
      }),
    ).rejects.toThrow(NotFoundError);

    // Rollback real en UpdateWatchlistInstrument si falla replaceForInstrument de tags tras actualizar cabecera y links
    const failingUpdateUow =
      new DrizzleUnitOfWork<UpdateWatchlistInstrumentRepositories>(
        container.db,
        (tx) => {
          const realInst = new DrizzleWatchlistInstrumentRepository(tx);
          const realLinks = new DrizzleWatchlistLinkRepository(tx);
          const realTags = new DrizzleWatchlistTagRepository(tx);
          const realAnnual = new DrizzleWatchlistAnnualReturnRepository(tx);
          const realVehicles = new DrizzleVehicleRepository(tx);
          return {
            watchlistInstruments: realInst,
            watchlistLinks: realLinks,
            watchlistTags: {
              findByInstrument: (uId, iId) =>
                realTags.findByInstrument(uId, iId),
              replaceForInstrument: async () => {
                throw new Error("Fallo controlado al reemplazar etiquetas");
              },
            },
            watchlistAnnualReturns: realAnnual,
            watchlistMonthlyReturns:
              new DrizzleWatchlistMonthlyReturnRepository(tx),
            vehicles: realVehicles,
          };
        },
      );
    const failingUpdate = new UpdateWatchlistInstrumentUseCase(
      failingUpdateUow,
      clock,
    );
    await expect(
      failingUpdate.execute(USER_A, created.id, {
        name: "Nombre No Debe Persistir",
        links: [],
        tags: ["Fallará"],
      }),
    ).rejects.toThrow("Fallo controlado al reemplazar etiquetas");

    const persistedAfterUpdateRollback =
      await container.repositories.watchlistInstruments.findById(
        USER_A,
        created.id,
      );
    expect(persistedAfterUpdateRollback?.name).toBe("Amundi MSCI World");
    const linksAfterUpdateRollback =
      await container.repositories.watchlistLinks.findByInstrument(
        USER_A,
        created.id,
      );
    expect(linksAfterUpdateRollback).toHaveLength(1);
    expect(linksAfterUpdateRollback[0]?.provider).toBe("finect");
  });

  it("CreateWatchlistInstrument, UpdateWatchlistInstrument y ListWatchlistInstruments propagan yahooTicker (Spec 17 — S41)", async () => {
    const created = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Vanguard Global Stock Index",
      isin: "IE00B03HD191",
      yahooTicker: "  0p00000rqc.f ",
      type: "fund",
    });
    expect(created.yahooTicker).toBe("0P00000RQC.F");

    const updated = await container.useCases.watchlist.update.execute(
      USER_A,
      created.id,
      { yahooTicker: "vwce.de" },
    );
    expect(updated.yahooTicker).toBe("VWCE.DE");

    const listed = await container.useCases.watchlist.list.execute(USER_A);
    const found = listed.instruments.find((i) => i.id === created.id);
    expect(found?.yahooTicker).toBe("VWCE.DE");

    const cleared = await container.useCases.watchlist.update.execute(
      USER_A,
      created.id,
      { yahooTicker: null },
    );
    expect(cleared.yahooTicker).toBeNull();
  });
});
