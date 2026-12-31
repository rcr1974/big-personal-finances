import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  DeleteWatchlistInstrumentUseCase,
  type DeleteWatchlistInstrumentRepositories,
} from "@/application/use-cases/watchlist";
import {
  ConflictError,
  NotFoundError,
} from "@/domain/errors/DomainError";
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

describe("Casos de uso Watchlist: List, Delete y Comparador (Spec 14 — S32)", () => {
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
        allowArchivedDuplicate: true,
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
});
