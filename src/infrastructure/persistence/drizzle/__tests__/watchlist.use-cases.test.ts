import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  CreateWatchlistInstrumentUseCase,
  DeleteWatchlistInstrumentUseCase,
  EnsureWatchlistBenchmarkUseCase,
  UpdateWatchlistInstrumentUseCase,
  UpsertWatchlistAnnualReturnsByYearUseCase,
  UpsertWatchlistAnnualReturnsUseCase,
  type CreateWatchlistInstrumentRepositories,
  type DeleteWatchlistInstrumentRepositories,
  type EnsureWatchlistBenchmarkRepositories,
  type UpdateWatchlistInstrumentRepositories,
  type UpsertWatchlistAnnualReturnsByYearRepositories,
  type UpsertWatchlistAnnualReturnsRepositories,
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
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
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
            watchlistMonthlyReturns:
              new DrizzleWatchlistMonthlyReturnRepository(tx),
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

  it("UpsertWatchlistAnnualReturns guarda manuales, sobrescribe semilla pasando source a manual, elimina deletions atómicamente y hace rollback en fallo", async () => {
    const benchmark =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);
    const fund = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Vanguard Global Stock Index",
      isin: "IE00B03HD191",
      type: "fund",
      terBps: 18,
    });

    // 1. Insertar años en instrumento propio
    const firstSave =
      await container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { year: 2023, returnBps: 1948 },
            { year: 2024, returnBps: 2641 },
            { year: 2025, returnBps: 662 },
          ],
          deletions: [],
        },
      );
    expect(firstSave).toEqual({
      instrumentId: fund.id,
      upsertedCount: 3,
      deletedCount: 0,
    });

    // 2. Actualizar 2025 y eliminar 2023 en la misma operación atómica
    clock.setIso("2026-03-05T09:00:00.000Z");
    const secondSave =
      await container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [{ year: 2025, returnBps: 700 }],
          deletions: [2023],
        },
      );
    expect(secondSave).toEqual({
      instrumentId: fund.id,
      upsertedCount: 1,
      deletedCount: 1,
    });

    const fundAnnuals =
      await container.repositories.watchlistAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(fundAnnuals.map((r) => [r.year, r.returnBps, r.source])).toEqual([
      [2024, 2641, "manual"],
      [2025, 700, "manual"],
    ]);

    // 3. Sobrescribir año de semilla en MSCI World cambia source a "manual"
    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      benchmark.id,
      {
        entries: [{ year: 2025, returnBps: 680 }],
        deletions: [],
      },
    );
    const msci2025 =
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2025,
      );
    expect(msci2025?.returnBps).toBe(680);
    expect(msci2025?.source).toBe("manual");
    expect(msci2025?.updatedAt).toBe("2026-03-05T09:00:00.000Z");

    // 4. BOLA, duplicados, solapamiento y límite Zod > 200
    await expect(
      container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_B,
        fund.id,
        { entries: [{ year: 2025, returnBps: 100 }], deletions: [] },
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { year: 2025, returnBps: 100 },
            { year: 2025, returnBps: 200 },
          ],
          deletions: [],
        },
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [{ year: 2024, returnBps: 100 }],
          deletions: [2024],
        },
      ),
    ).rejects.toThrow(ValidationError);

    const tooManyEntries = Array.from({ length: 201 }, (_, idx) => ({
      year: 1900 + idx,
      returnBps: 100,
    }));
    await expect(
      container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        { entries: tooManyEntries, deletions: [] },
      ),
    ).rejects.toThrow(ZodError);

    // 5. Rollback real en UnitOfWork si falla upsertMany tras deleteByInstrumentAndYears
    const failingUow =
      new DrizzleUnitOfWork<UpsertWatchlistAnnualReturnsRepositories>(
        container.db,
        (tx) => {
          const realReturns = new DrizzleWatchlistAnnualReturnRepository(tx);
          return {
            watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
            watchlistAnnualReturns: {
              deleteByInstrumentAndYears: (uId, instId, years) =>
                realReturns.deleteByInstrumentAndYears(uId, instId, years),
              upsertMany: async () => {
                throw new Error("Fallo controlado en upsertMany Watchlist");
              },
            },
          };
        },
      );
    const failingUseCase = new UpsertWatchlistAnnualReturnsUseCase(
      failingUow,
      clock,
    );
    await expect(
      failingUseCase.execute(USER_A, fund.id, {
        entries: [{ year: 2026, returnBps: 500 }],
        deletions: [2024],
      }),
    ).rejects.toThrow("Fallo controlado en upsertMany Watchlist");

    const afterRollback =
      await container.repositories.watchlistAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(afterRollback.map((r) => r.year)).toEqual([2024, 2025]);
  });

  it("UpsertWatchlistAnnualReturnsByYear guarda un año multi-instrumento atómicamente y evita escrituras parciales en error o rollback", async () => {
    const benchmark =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);
    const fundA = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Fondo Watchlist A",
      type: "fund",
    });
    const fundB = await container.useCases.watchlist.create.execute(USER_B, {
      name: "Fondo Watchlist B",
      type: "fund",
    });

    // 1. Instrumento inexistente -> NotFoundError y 0 escrituras parciales
    await expect(
      container.useCases.watchlist.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: benchmark.id, returnBps: 1120 },
          {
            instrumentId: "99999999-9999-4999-8999-999999999999",
            returnBps: 900,
          },
        ],
      }),
    ).rejects.toThrow(NotFoundError);

    expect(
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2026,
      ),
    ).toBeNull();

    // 2. Instrumento de otro usuario (BOLA) -> NotFoundError y 0 escrituras parciales
    await expect(
      container.useCases.watchlist.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: fundA.id, returnBps: 1050 },
          { instrumentId: fundB.id, returnBps: 900 },
        ],
      }),
    ).rejects.toThrow(NotFoundError);

    expect(
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        USER_A,
        fundA.id,
        2026,
      ),
    ).toBeNull();

    // 3. Duplicado de instrumentId -> ValidationError; UUID inválido -> ZodError
    await expect(
      container.useCases.watchlist.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: fundA.id, returnBps: 1000 },
          { instrumentId: fundA.id, returnBps: 1100 },
        ],
      }),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.watchlist.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [{ instrumentId: "no-es-uuid", returnBps: 100 }],
      }),
    ).rejects.toThrow(ZodError);

    // 4. Batch válido -> guarda todos los instrumentos en el mismo año
    const saved =
      await container.useCases.watchlist.upsertAnnualReturnsByYear.execute(
        USER_A,
        {
          year: 2026,
          entries: [
            { instrumentId: benchmark.id, returnBps: 1120 },
            { instrumentId: fundA.id, returnBps: 1085 },
          ],
        },
      );
    expect(saved).toEqual({ year: 2026, upsertedCount: 2 });

    expect(
      (
        await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
          USER_A,
          benchmark.id,
          2026,
        )
      )?.returnBps,
    ).toBe(1120);
    expect(
      (
        await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
          USER_A,
          fundA.id,
          2026,
        )
      )?.returnBps,
    ).toBe(1085);

    // 5. Rollback real en UnitOfWork ante error a mitad de upsertMany
    const failingUow =
      new DrizzleUnitOfWork<UpsertWatchlistAnnualReturnsByYearRepositories>(
        container.db,
        (tx) => {
          const realReturns = new DrizzleWatchlistAnnualReturnRepository(tx);
          return {
            watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
            watchlistAnnualReturns: {
              upsertMany: async (uId, entries) => {
                const first = entries[0];
                if (first !== undefined) {
                  await realReturns.upsert(uId, first);
                }
                throw new Error("Fallo controlado a mitad de batch Watchlist");
              },
            },
          };
        },
      );
    const failingBatch = new UpsertWatchlistAnnualReturnsByYearUseCase(
      failingUow,
      clock,
    );
    await expect(
      failingBatch.execute(USER_A, {
        year: 2027,
        entries: [
          { instrumentId: benchmark.id, returnBps: 500 },
          { instrumentId: fundA.id, returnBps: 600 },
        ],
      }),
    ).rejects.toThrow("Fallo controlado a mitad de batch Watchlist");

    expect(
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2027,
      ),
    ).toBeNull();
  });

  it("DeleteWatchlistAnnualReturn elimina un año existente y lanza 400/404 ante año inválido, instrumento ajeno o dato ausente", async () => {
    const fund = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Fondo Watchlist Borrable",
      type: "fund",
    });

    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      fund.id,
      {
        entries: [
          { year: 2024, returnBps: 1500 },
          { year: 2025, returnBps: 800 },
        ],
        deletions: [],
      },
    );

    await expect(
      container.useCases.watchlist.deleteAnnualReturn.execute(
        USER_A,
        fund.id,
        1899,
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.watchlist.deleteAnnualReturn.execute(
        USER_B,
        fund.id,
        2024,
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.deleteAnnualReturn.execute(
        USER_A,
        "99999999-9999-4999-8999-999999999999",
        2024,
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.deleteAnnualReturn.execute(
        USER_A,
        fund.id,
        2020,
      ),
    ).rejects.toThrow(NotFoundError);

    await container.useCases.watchlist.deleteAnnualReturn.execute(
      USER_A,
      fund.id,
      2024,
    );

    const remaining =
      await container.repositories.watchlistAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(remaining.map((r) => r.year)).toEqual([2025]);
  });

  it("GetWatchlistComparison aplica filtros combinables (fromYear, toYear, onlyCommonYears, type, tag, portfolioFilter), conserva MSCI World como referencia cuando aplica y devuelve availableTags globales", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard Cartera",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 250_000,
      startMonth: "2026-01",
    });

    const vanguard = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Vanguard Global Stock",
      isin: "IE00B03HD191",
      type: "fund",
      terBps: 18,
      tags: ["Global", "Indexado"],
    });
    const fundsmith = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Fundsmith Equity",
        isin: "LU0690375182",
        type: "fund",
        terBps: 104,
        tags: ["global", "Calidad"],
      },
    );
    const etfEuropa = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "iShares Core MSCI Europe",
        isin: "IE00B4K48X80",
        type: "etf",
        terBps: 12,
        tags: ["Europa", "Indexado"],
      },
    );

    // Otro usuario no debe contaminar ni rows ni availableTags
    const otherUserInst = await container.useCases.watchlist.create.execute(
      USER_B,
      {
        name: "Ajeno ETF",
        type: "etf",
        tags: ["EtiquetaAjena"],
      },
    );
    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_B,
      otherUserInst.id,
      { entries: [{ year: 2030, returnBps: 5000 }], deletions: [] },
    );

    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      vanguard.id,
      {
        entries: [
          { year: 2023, returnBps: 1948 },
          { year: 2024, returnBps: 2641 },
          { year: 2025, returnBps: 662 },
        ],
        deletions: [],
      },
    );
    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      fundsmith.id,
      {
        entries: [
          { year: 2024, returnBps: 1500 },
          { year: 2025, returnBps: 400 },
        ],
        deletions: [],
      },
    );
    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      etfEuropa.id,
      {
        entries: [
          { year: 2023, returnBps: 1580 },
          { year: 2025, returnBps: 900 },
        ],
        deletions: [],
      },
    );

    // 1. Sin filtros de catálogo: todos ordenados (MSCI World primero, luego alfabético es-ES)
    const allComp = await container.useCases.watchlist.getComparison.execute(
      USER_A,
      { fromYear: 2022, toYear: 2025, onlyCommonYears: false },
    );
    expect(allComp.availableMinYear).toBe(2001);
    expect(allComp.availableMaxYear).toBe(2025);
    expect(allComp.years).toEqual([2022, 2023, 2024, 2025]);
    expect(allComp.commonYearsCount).toBe(1); // Solo 2025 común a los 4
    expect(allComp.availableTags).toEqual([
      "Calidad",
      "Europa",
      "Global",
      "Indexado",
    ]);
    expect(allComp.rows.map((r) => r.instrument.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Fundsmith Equity",
      "iShares Core MSCI Europe",
      "Vanguard Global Stock",
    ]);
    const vanguardRow = allComp.rows.find(
      (r) => r.instrument.id === vanguard.id,
    );
    expect(vanguardRow?.instrument.inPortfolio).toBe(true);
    expect(vanguardRow?.instrument.matchedVehicleId).toBe(vehicle.id);
    expect(vanguardRow?.cellsByYear["2022"]).toEqual({
      year: 2022,
      returnBps: null,
      origin: "missing",
      source: null,
    });
    expect(vanguardRow?.base100ByYear["2022"]).toBeNull();
    expect(vanguardRow?.base100ByYear["2023"]).toBe(119.48);

    // 2. portfolioFilter="in_portfolio" sin type -> devuelve Vanguard + MSCI World como referencia comparativa
    const inPortfolioComp =
      await container.useCases.watchlist.getComparison.execute(USER_A, {
        fromYear: 2022,
        toYear: 2025,
        onlyCommonYears: true,
        portfolioFilter: "in_portfolio",
      });
    expect(inPortfolioComp.rows.map((r) => r.instrument.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Vanguard Global Stock",
    ]);
    expect(inPortfolioComp.commonYearsCount).toBe(3); // 2023, 2024, 2025
    expect(inPortfolioComp.rows[0]?.summary.yearsWithData).toBe(3);
    // availableTags sigue mostrando todas las etiquetas del catálogo completo
    expect(inPortfolioComp.availableTags).toEqual([
      "Calidad",
      "Europa",
      "Global",
      "Indexado",
    ]);

    // 3. Filtro por tag case-insensitive sin type -> conserva MSCI World
    const byTagComp = await container.useCases.watchlist.getComparison.execute(
      USER_A,
      { tag: "  GLOBAL  " },
    );
    expect(byTagComp.rows.map((r) => r.instrument.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Fundsmith Equity",
      "Vanguard Global Stock",
    ]);

    // 4. Filtro por type="fund" es excluyente -> NO incluye MSCI World
    const byTypeComp = await container.useCases.watchlist.getComparison.execute(
      USER_A,
      { type: "fund", tag: "global" },
    );
    expect(byTypeComp.rows.map((r) => r.instrument.name)).toEqual([
      "Fundsmith Equity",
      "Vanguard Global Stock",
    ]);

    // 5. Combinación type="fund" + portfolioFilter="not_in_portfolio"
    const notInPortfolioFunds =
      await container.useCases.watchlist.getComparison.execute(USER_A, {
        type: "fund",
        portfolioFilter: "not_in_portfolio",
      });
    expect(notInPortfolioFunds.rows.map((r) => r.instrument.name)).toEqual([
      "Fundsmith Equity",
    ]);

    // 6. Filtro sin coincidencias (tag inexistente) -> rows vacío [] (sin fila fantasma de MSCI World)
    const noMatchComp =
      await container.useCases.watchlist.getComparison.execute(USER_A, {
        tag: "NoExiste",
      });
    expect(noMatchComp.rows).toEqual([]);
    expect(noMatchComp.years).toEqual([]);
    expect(noMatchComp.availableMinYear).toBeNull();
    expect(noMatchComp.availableMaxYear).toBeNull();
    expect(noMatchComp.commonYearsCount).toBe(0);
    expect(noMatchComp.availableTags).toEqual([
      "Calidad",
      "Europa",
      "Global",
      "Indexado",
    ]);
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
