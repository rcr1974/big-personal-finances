import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CreateWatchlistInstrumentUseCase,
  DeleteWatchlistInstrumentUseCase,
  EnsureWatchlistBenchmarkUseCase,
  UpdateWatchlistInstrumentUseCase,
  type CreateWatchlistInstrumentRepositories,
  type DeleteWatchlistInstrumentRepositories,
  type EnsureWatchlistBenchmarkRepositories,
  type UpdateWatchlistInstrumentRepositories,
} from "@/application/use-cases/watchlist";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistLinkRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistLinkRepository";
import { DrizzleWatchlistTagRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistTagRepository";
import {
  watchlistAnnualReturns,
  watchlistInstruments,
  watchlistLinks,
  watchlistTags,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s32-a";
const USER_B = "user-s32-b";

describe("Casos de uso CRUD Watchlist (Spec 14 — S32, SQLite :memory: con migraciones reales)", () => {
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

  it("ListWatchlistInstruments detecta inPortfolio por linkedVehicleId y por ISIN normalizado (priorizando vehículos activos sobre archivados) y nunca marca índices", async () => {
    const archivedSameIsin = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Vanguard Archivado",
        isinOrTicker: "ie00b03hd191",
        type: "fund",
        institution: "Banco Viejo",
        initialValueCents: 0,
        startMonth: "2025-01",
      },
    );
    await container.useCases.vehicles.archive.execute(
      USER_A,
      archivedSameIsin.id,
    );

    const activeSameIsin = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Vanguard Activo",
        isinOrTicker: "  IE00B03HD191  ",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-01",
      },
    );

    const explicitVehicle = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "ETF Vínculo Directo",
        isinOrTicker: "OTRO-TICKER",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 200_000,
        startMonth: "2026-01",
      },
    );

    const bench =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);

    // Instrumento coincidente solo por ISIN -> debe priorizar activeSameIsin
    const byIsin = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Vanguard Global Stock Index",
      isin: "ie00b03hd191",
      type: "fund",
      assetManager: "Vanguard",
      terBps: 18,
      benchmarkInstrumentId: bench.id,
      links: [
        {
          provider: "morningstar",
          label: "Morningstar",
          url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000XXXX",
        },
      ],
      tags: ["Indexado", "indexado", "Global"],
    });
    expect(byIsin.inPortfolio).toBe(true);
    expect(byIsin.matchedVehicleId).toBe(activeSameIsin.id);
    expect(byIsin.matchedVehicleName).toBe("Vanguard Activo");
    expect(byIsin.benchmarkInstrumentName).toBe(
      "MSCI World (EUR, Acumulación)",
    );
    expect(byIsin.tags).toEqual(["Global", "Indexado"]);
    expect(byIsin.links).toHaveLength(1);

    // Instrumento coincidente por linkedVehicleId explícito
    const byLink = await container.useCases.watchlist.create.execute(USER_A, {
      name: "iShares Core MSCI World",
      isin: "IE00B4L5Y983",
      type: "etf",
      linkedVehicleId: explicitVehicle.id,
    });
    expect(byLink.inPortfolio).toBe(true);
    expect(byLink.matchedVehicleId).toBe(explicitVehicle.id);
    expect(byLink.matchedVehicleName).toBe("ETF Vínculo Directo");

    // Instrumento sin coincidencia en cartera
    const notOwned = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Fundsmith Equity",
      isin: "LU0690375182",
      type: "fund",
      terBps: 104,
    });
    expect(notOwned.inPortfolio).toBe(false);
    expect(notOwned.matchedVehicleId).toBeNull();
    expect(notOwned.matchedVehicleName).toBeNull();

    // Índice personalizado con mismo ISIN que un vehículo -> nunca marca inPortfolio
    const customIndex = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Álfa Índice Custom",
        isin: "IE00B03HD191",
        type: "index",
      },
    );
    expect(customIndex.inPortfolio).toBe(false);
    expect(customIndex.matchedVehicleId).toBeNull();

    // Otro usuario no se mezcla
    await container.useCases.watchlist.create.execute(USER_B, {
      name: "Ajeno Watchlist",
      type: "fund",
    });

    const list = await container.useCases.watchlist.list.execute(USER_A);
    expect(list.instruments.map((i) => i.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Álfa Índice Custom",
      "Fundsmith Equity",
      "iShares Core MSCI World",
      "Vanguard Global Stock Index",
    ]);

    const msciDto = list.instruments[0];
    expect(msciDto?.annualYearsCount).toBe(25);
    expect(msciDto?.monthlyRecordsCount).toBe(0);
    expect(msciDto?.firstYear).toBe(2001);
    expect(msciDto?.lastYear).toBe(2025);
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

  it("DeleteWatchlistInstrument bloquea MSCI World semilla (409), permite borrar índice propio dejando benchmark_instrument_id=NULL y borra en cascada con rollback real", async () => {
    const sysBench =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);

    await expect(
      container.useCases.watchlist.remove.execute(USER_A, sysBench.id),
    ).rejects.toThrow(ConflictError);

    const customBench = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "EuroStoxx 50 EUR",
        ticker: "SX5E",
        type: "index",
      },
    );

    const fund = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Fondo Europa",
      type: "fund",
      benchmarkInstrumentId: customBench.id,
      links: [
        {
          provider: "prospectus",
          label: "KID",
          url: "https://example.com/kid.pdf",
        },
      ],
      tags: ["Europa"],
    });

    await container.repositories.watchlistAnnualReturns.upsert(USER_A, {
      id: "77777777-7777-4777-8777-777777777777",
      userId: USER_A,
      instrumentId: fund.id,
      year: 2025,
      returnBps: 1125,
      source: "manual",
      updatedAt: clock.nowIso(),
    });

    // Borrar índice personalizado -> permitido; fund.benchmarkInstrumentId queda NULL por ON DELETE SET NULL
    await container.useCases.watchlist.remove.execute(USER_A, customBench.id);
    const fundAfterBenchDelete =
      await container.repositories.watchlistInstruments.findById(
        USER_A,
        fund.id,
      );
    expect(fundAfterBenchDelete?.benchmarkInstrumentId).toBeNull();

    // BOLA en Delete
    await expect(
      container.useCases.watchlist.remove.execute(USER_B, fund.id),
    ).rejects.toThrow(NotFoundError);

    // Rollback real en DeleteWatchlistInstrument si falla delete del padre tras borrar hijos
    const failingDeleteUow =
      new DrizzleUnitOfWork<DeleteWatchlistInstrumentRepositories>(
        container.db,
        (tx) => {
          const realInst = new DrizzleWatchlistInstrumentRepository(tx);
          const realLinks = new DrizzleWatchlistLinkRepository(tx);
          const realTags = new DrizzleWatchlistTagRepository(tx);
          const realAnnual = new DrizzleWatchlistAnnualReturnRepository(tx);
          return {
            watchlistInstruments: {
              findById: (uId, id) => realInst.findById(uId, id),
              delete: async () => {
                throw new Error("Fallo controlado al eliminar padre Watchlist");
              },
            },
            watchlistLinks: realLinks,
            watchlistTags: realTags,
            watchlistAnnualReturns: realAnnual,
          };
        },
      );
    const failingDelete = new DeleteWatchlistInstrumentUseCase(
      failingDeleteUow,
    );
    await expect(failingDelete.execute(USER_A, fund.id)).rejects.toThrow(
      "Fallo controlado al eliminar padre Watchlist",
    );

    expect(
      await container.repositories.watchlistLinks.findByInstrument(
        USER_A,
        fund.id,
      ),
    ).toHaveLength(1);
    expect(
      await container.repositories.watchlistTags.findByInstrument(
        USER_A,
        fund.id,
      ),
    ).toHaveLength(1);
    expect(
      await container.repositories.watchlistAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      ),
    ).toHaveLength(1);

    // Borrado real en cascada
    await container.useCases.watchlist.remove.execute(USER_A, fund.id);
    expect(
      await container.db
        .select()
        .from(watchlistInstruments)
        .where(eq(watchlistInstruments.id, fund.id)),
    ).toHaveLength(0);
    expect(
      await container.db
        .select()
        .from(watchlistLinks)
        .where(eq(watchlistLinks.instrumentId, fund.id)),
    ).toHaveLength(0);
    expect(
      await container.db
        .select()
        .from(watchlistTags)
        .where(eq(watchlistTags.instrumentId, fund.id)),
    ).toHaveLength(0);
    expect(
      await container.db
        .select()
        .from(watchlistAnnualReturns)
        .where(eq(watchlistAnnualReturns.instrumentId, fund.id)),
    ).toHaveLength(0);
  });
});
