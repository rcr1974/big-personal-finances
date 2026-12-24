import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createContainer } from "@/infrastructure/di/container";
import {
  createDatabase,
  runMigrations,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import {
  accounts,
  analysisInstruments,
  bucketTargets,
  instrumentAnnualReturns,
  instrumentMonthlyReturns,
  monthlyFlows,
  valuations,
  vehicles,
  watchlistAnnualReturns,
  watchlistInstruments,
  watchlistLinks,
  watchlistMonthlyReturns,
  watchlistTags,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const EXPECTED_TABLES = [
  "accounts",
  "analysis_instruments",
  "annual_goals",
  "app_settings",
  "bucket_targets",
  "capital_transactions",
  "instrument_annual_returns",
  "instrument_monthly_returns",
  "monthly_flows",
  "valuations",
  "vehicles",
  "watchlist_annual_returns",
  "watchlist_instruments",
  "watchlist_links",
  "watchlist_monthly_returns",
  "watchlist_tags",
];

describe("Persistencia SQLite, Migraciones Drizzle y UnitOfWork", () => {
  let connection: DatabaseConnection;

  beforeEach(async () => {
    connection = await createDatabase(":memory:");
    await runMigrations(connection.db);
  });

  afterEach(async () => {
    await connection.close();
  });

  it("crea las 16 tablas exactas del blueprint (Specs 01 + 12 + 13 + 14 + 15 + 16) mediante migraciones reales y sin columnas REAL", async () => {
    const tablesResult = await connection.client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle_%' ORDER BY name",
    );
    const tableNames = tablesResult.rows.map((row) => String(row.name));
    expect(tableNames).toEqual(EXPECTED_TABLES);

    for (const tableName of EXPECTED_TABLES) {
      const columnsResult = await connection.client.execute(
        `PRAGMA table_info(${tableName})`,
      );
      const columnTypes = columnsResult.rows.map((row) =>
        String(row.type).toUpperCase(),
      );
      expect(columnTypes).not.toContain("REAL");
    }
  });

  it("exige claves foráneas (PRAGMA foreign_keys = ON) al insertar en monthly_flows", async () => {
    await expect(
      connection.db.insert(monthlyFlows).values({
        id: "flow-orphan",
        userId: "local-user",
        accountId: "non-existent-account",
        yearMonth: "2026-11",
        incomeCents: 100_000,
        expenseCents: 50_000,
        adjustmentCents: 0,
        isClosed: false,
        updatedAt: "2026-11-30T10:00:00.000Z",
      }),
    ).rejects.toThrow();
  });

  it("impide duplicados por índice único en monthly_flows y valuations", async () => {
    await connection.db.insert(accounts).values({
      id: "acc-1",
      userId: "local-user",
      name: "Cuenta Principal",
      institution: "Banco Test",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    await connection.db.insert(monthlyFlows).values({
      id: "flow-1",
      userId: "local-user",
      accountId: "acc-1",
      yearMonth: "2026-11",
      incomeCents: 200_000,
      expenseCents: 80_000,
      adjustmentCents: 0,
      isClosed: false,
      updatedAt: "2026-11-30T10:00:00.000Z",
    });

    await expect(
      connection.db.insert(monthlyFlows).values({
        id: "flow-2",
        userId: "local-user",
        accountId: "acc-1",
        yearMonth: "2026-11",
        incomeCents: 210_000,
        expenseCents: 90_000,
        adjustmentCents: 0,
        isClosed: true,
        updatedAt: "2026-11-30T11:00:00.000Z",
      }),
    ).rejects.toThrow();

    await connection.db.insert(vehicles).values({
      id: "veh-1",
      userId: "local-user",
      name: "MSCI World Index",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2026-01",
      infoUnits: "12.3456",
      infoUnitPriceCents: 40_500,
      infoUpdatedAt: "2026-01-31T00:00:00.000Z",
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    await connection.db.insert(valuations).values({
      id: "val-1",
      userId: "local-user",
      vehicleId: "veh-1",
      yearMonth: "2026-11",
      totalValueCents: 650_000,
      infoUnits: "12.3456",
      infoUnitPriceCents: 52_650,
      updatedAt: "2026-11-30T10:00:00.000Z",
    });

    await expect(
      connection.db.insert(valuations).values({
        id: "val-2",
        userId: "local-user",
        vehicleId: "veh-1",
        yearMonth: "2026-11",
        totalValueCents: 660_000,
        infoUnits: null,
        infoUnitPriceCents: null,
        updatedAt: "2026-11-30T11:00:00.000Z",
      }),
    ).rejects.toThrow();
  });

  it("revierte el 100% de las escrituras en UnitOfWork si se lanza un error (rollback real)", async () => {
    const unitOfWork = new DrizzleUnitOfWork(connection.db, (tx) => ({
      insertAccount: async (id: string) => {
        await tx.insert(accounts).values({
          id,
          userId: "local-user",
          name: "Cuenta Rollback",
          institution: "Banco Test",
          type: "savings",
          initialBalanceCents: 50_000,
          startMonth: "2026-01",
          archivedAt: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        });
      },
    }));

    await expect(
      unitOfWork.run(async (repos) => {
        await repos.insertAccount("acc-rollback");
        throw new Error("Fallo simulado tras insertar");
      }),
    ).rejects.toThrow("Fallo simulado tras insertar");

    const remaining = await connection.db.select().from(accounts);
    expect(remaining).toHaveLength(0);
  });

  it("persiste las escrituras en UnitOfWork cuando el callback finaliza sin error (commit real)", async () => {
    const unitOfWork = new DrizzleUnitOfWork(connection.db, (tx) => ({
      insertAccount: async (id: string) => {
        await tx.insert(accounts).values({
          id,
          userId: "local-user",
          name: "Cuenta Commit",
          institution: "Banco Test",
          type: "checking",
          initialBalanceCents: 75_000,
          startMonth: "2026-01",
          archivedAt: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        });
      },
    }));

    const result = await unitOfWork.run(async (repos) => {
      await repos.insertAccount("acc-commit");
      return "ok";
    });

    expect(result).toBe("ok");
    const persisted = await connection.db.select().from(accounts);
    expect(persisted).toHaveLength(1);
    expect(persisted[0]?.id).toBe("acc-commit");
  });

  it("inicializa el contenedor DI con SQLite :memory:, migraciones y SystemClock", async () => {
    const container = await createContainer({ databaseUrl: ":memory:" });
    try {
      expect(container.clock.now()).toBeInstanceOf(Date);
      expect(container.clock.nowIso()).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
      expect(container.clock.todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(container.clock.currentYearMonth().toString()).toMatch(
        /^\d{4}-(0[1-9]|1[0-2])$/,
      );

      const rows = await container.db.select().from(accounts);
      expect(rows).toEqual([]);
    } finally {
      await container.close();
    }
  });

  it("aplica índices únicos y FKs ON DELETE SET NULL / ON DELETE CASCADE en analysis_instruments e instrument_annual_returns", async () => {
    await connection.db.insert(vehicles).values({
      id: "veh-link-1",
      userId: "local-user",
      name: "Fondo Cartera",
      isinOrTicker: "IE00B03HCZ61",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    await connection.db.insert(analysisInstruments).values([
      {
        id: "inst-bench-1",
        userId: "local-user",
        name: "MSCI World (EUR, Acumulación)",
        isinOrTicker: "NDDUWI · Índice neto EUR",
        type: "index",
        linkedVehicleId: null,
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "inst-user-1",
        userId: "local-user",
        name: "Fondo 1",
        isinOrTicker: null,
        type: "fund",
        linkedVehicleId: "veh-link-1",
        benchmarkKey: null,
        isBenchmark: false,
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "inst-user-2",
        userId: "local-user",
        name: "Fondo 2",
        isinOrTicker: null,
        type: "fund",
        linkedVehicleId: null,
        benchmarkKey: null,
        isBenchmark: false,
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);

    // Duplicar (user_id, linked_vehicle_id) no nulo debe fallar (Spec 14)
    await expect(
      connection.db.insert(analysisInstruments).values({
        id: "inst-user-dup-veh",
        userId: "local-user",
        name: "Fondo Duplicado Vehículo",
        isinOrTicker: null,
        type: "fund",
        linkedVehicleId: "veh-link-1",
        benchmarkKey: null,
        isBenchmark: false,
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    // Duplicar (user_id, benchmark_key) no nulo debe fallar
    await expect(
      connection.db.insert(analysisInstruments).values({
        id: "inst-bench-dup",
        userId: "local-user",
        name: "MSCI World Duplicado",
        isinOrTicker: null,
        type: "index",
        linkedVehicleId: null,
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    await connection.db.insert(instrumentAnnualReturns).values({
      id: "ann-1",
      userId: "local-user",
      instrumentId: "inst-user-1",
      year: 2025,
      returnBps: 1234,
      source: "manual",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    // Duplicar (user_id, instrument_id, year) debe fallar
    await expect(
      connection.db.insert(instrumentAnnualReturns).values({
        id: "ann-dup",
        userId: "local-user",
        instrumentId: "inst-user-1",
        year: 2025,
        returnBps: 500,
        source: "manual",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    await connection.db.insert(instrumentMonthlyReturns).values({
      id: "mon-1",
      userId: "local-user",
      instrumentId: "inst-user-1",
      yearMonth: "2026-12",
      closePrice: "217.572",
      returnBps: -298,
      source: "csv",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    // Duplicar (user_id, instrument_id, year_month) debe fallar
    await expect(
      connection.db.insert(instrumentMonthlyReturns).values({
        id: "mon-dup",
        userId: "local-user",
        instrumentId: "inst-user-1",
        yearMonth: "2026-12",
        closePrice: "218.000",
        returnBps: 100,
        source: "manual",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    // ON DELETE SET NULL al borrar vehículo vinculado
    await connection.db
      .delete(vehicles)
      .where(eq(vehicles.id, "veh-link-1"));
    const afterVehicleDelete = await connection.db
      .select()
      .from(analysisInstruments)
      .where(eq(analysisInstruments.id, "inst-user-1"));
    expect(afterVehicleDelete).toHaveLength(1);
    expect(afterVehicleDelete[0]?.linkedVehicleId).toBeNull();

    // ON DELETE CASCADE al borrar instrumento (anuales y mensuales)
    await connection.db
      .delete(analysisInstruments)
      .where(eq(analysisInstruments.id, "inst-user-1"));
    const remainingReturns = await connection.db
      .select()
      .from(instrumentAnnualReturns)
      .where(eq(instrumentAnnualReturns.instrumentId, "inst-user-1"));
    expect(remainingReturns).toHaveLength(0);

    const remainingMonthly = await connection.db
      .select()
      .from(instrumentMonthlyReturns)
      .where(eq(instrumentMonthlyReturns.instrumentId, "inst-user-1"));
    expect(remainingMonthly).toHaveLength(0);
  });

  it("aplica índices únicos y FKs ON DELETE SET NULL / ON DELETE CASCADE en las 5 tablas watchlist_* (Specs 14 + 15)", async () => {
    await connection.db.insert(vehicles).values({
      id: "wl-veh-1",
      userId: "local-user",
      name: "Vehículo Watchlist",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    await connection.db.insert(watchlistInstruments).values([
      {
        id: "wl-bench-custom",
        userId: "local-user",
        name: "S&P 500 EUR",
        isin: null,
        ticker: "SPX",
        morningstarId: null,
        type: "index",
        assetManager: "S&P",
        terBps: null,
        benchmarkInstrumentId: null,
        benchmarkLabel: null,
        linkedVehicleId: null,
        benchmarkKey: null,
        isBenchmark: false,
        description: null,
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "wl-bench-sys",
        userId: "local-user",
        name: "MSCI World (EUR, Acumulación)",
        isin: null,
        ticker: "NDDUWI",
        morningstarId: null,
        type: "index",
        assetManager: "MSCI",
        terBps: null,
        benchmarkInstrumentId: null,
        benchmarkLabel: null,
        linkedVehicleId: null,
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
        description: null,
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "wl-fund-1",
        userId: "local-user",
        name: "Fondo Seguimiento 1",
        isin: "IE00B03HD191",
        ticker: null,
        morningstarId: "F000001",
        type: "fund",
        assetManager: "Vanguard",
        terBps: 18,
        benchmarkInstrumentId: "wl-bench-custom",
        benchmarkLabel: "S&P 500",
        linkedVehicleId: "wl-veh-1",
        benchmarkKey: null,
        isBenchmark: false,
        description: "Desc",
        notes: "Notas",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);

    // Duplicar (user_id, benchmark_key) en watchlist_instruments falla
    await expect(
      connection.db.insert(watchlistInstruments).values({
        id: "wl-bench-dup",
        userId: "local-user",
        name: "Duplicado",
        isin: null,
        ticker: null,
        morningstarId: null,
        type: "index",
        assetManager: null,
        terBps: null,
        benchmarkInstrumentId: null,
        benchmarkLabel: null,
        linkedVehicleId: null,
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
        description: null,
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    await connection.db.insert(watchlistLinks).values({
      id: "wl-link-1",
      userId: "local-user",
      instrumentId: "wl-fund-1",
      provider: "morningstar",
      label: "Morningstar",
      url: "https://www.morningstar.es/es/",
      sortOrder: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    await connection.db.insert(watchlistTags).values({
      id: "wl-tag-1",
      userId: "local-user",
      instrumentId: "wl-fund-1",
      tag: "Indexado",
      normalizedTag: "indexado",
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    // Duplicar (user_id, instrument_id, normalized_tag) falla
    await expect(
      connection.db.insert(watchlistTags).values({
        id: "wl-tag-dup",
        userId: "local-user",
        instrumentId: "wl-fund-1",
        tag: "INDEXADO",
        normalizedTag: "indexado",
        createdAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    await connection.db.insert(watchlistAnnualReturns).values({
      id: "wl-ret-1",
      userId: "local-user",
      instrumentId: "wl-fund-1",
      year: 2025,
      returnBps: 950,
      source: "manual",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    // Duplicar (user_id, instrument_id, year) falla
    await expect(
      connection.db.insert(watchlistAnnualReturns).values({
        id: "wl-ret-dup",
        userId: "local-user",
        instrumentId: "wl-fund-1",
        year: 2025,
        returnBps: 900,
        source: "manual",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    await connection.db.insert(watchlistMonthlyReturns).values({
      id: "wl-mon-1",
      userId: "local-user",
      instrumentId: "wl-fund-1",
      yearMonth: "2026-12",
      closePrice: "217.572",
      returnBps: -298,
      source: "csv",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    // Duplicar (user_id, instrument_id, year_month) falla
    await expect(
      connection.db.insert(watchlistMonthlyReturns).values({
        id: "wl-mon-dup",
        userId: "local-user",
        instrumentId: "wl-fund-1",
        yearMonth: "2026-12",
        closePrice: "218.000",
        returnBps: 100,
        source: "manual",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    // ON DELETE SET NULL: borrar índice personalizado deja benchmark_instrument_id = NULL
    await connection.db
      .delete(watchlistInstruments)
      .where(eq(watchlistInstruments.id, "wl-bench-custom"));
    const afterBenchDelete = await connection.db
      .select()
      .from(watchlistInstruments)
      .where(eq(watchlistInstruments.id, "wl-fund-1"));
    expect(afterBenchDelete[0]?.benchmarkInstrumentId).toBeNull();

    // ON DELETE SET NULL: borrar vehículo deja linked_vehicle_id = NULL
    await connection.db.delete(vehicles).where(eq(vehicles.id, "wl-veh-1"));
    const afterVehDelete = await connection.db
      .select()
      .from(watchlistInstruments)
      .where(eq(watchlistInstruments.id, "wl-fund-1"));
    expect(afterVehDelete[0]?.linkedVehicleId).toBeNull();

    // ON DELETE CASCADE: borrar instrumento Watchlist borra links, tags, annual y monthly returns
    await connection.db
      .delete(watchlistInstruments)
      .where(eq(watchlistInstruments.id, "wl-fund-1"));
    expect(
      await connection.db
        .select()
        .from(watchlistLinks)
        .where(eq(watchlistLinks.instrumentId, "wl-fund-1")),
    ).toHaveLength(0);
    expect(
      await connection.db
        .select()
        .from(watchlistTags)
        .where(eq(watchlistTags.instrumentId, "wl-fund-1")),
    ).toHaveLength(0);
    expect(
      await connection.db
        .select()
        .from(watchlistAnnualReturns)
        .where(eq(watchlistAnnualReturns.instrumentId, "wl-fund-1")),
    ).toHaveLength(0);
    expect(
      await connection.db
        .select()
        .from(watchlistMonthlyReturns)
        .where(eq(watchlistMonthlyReturns.instrumentId, "wl-fund-1")),
    ).toHaveLength(0);
  });

  it("crea bucket_key y kid_risk_level en accounts/vehicles y aplica UNIQUE(user_id, bucket_key) en bucket_targets (Spec 16)", async () => {
    await connection.db.insert(accounts).values({
      id: "acc-bucket-1",
      userId: "local-user",
      name: "Cuenta Liquidez",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const accRows = await connection.db
      .select()
      .from(accounts)
      .where(eq(accounts.id, "acc-bucket-1"));
    expect(accRows[0]?.bucketKey).toBe("safety_liquidity");
    expect(accRows[0]?.kidRiskLevel).toBe(0);

    await connection.db.insert(vehicles).values({
      id: "veh-bucket-1",
      userId: "local-user",
      name: "Fondo Indexado",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 200_000,
      startMonth: "2026-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "liquid_growth",
      kidRiskLevel: 4,
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const vehRows = await connection.db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, "veh-bucket-1"));
    expect(vehRows[0]?.bucketKey).toBe("liquid_growth");
    expect(vehRows[0]?.kidRiskLevel).toBe(4);

    await connection.db.insert(bucketTargets).values({
      id: "bt-1",
      userId: "local-user",
      bucketKey: "safety_liquidity",
      targetBps: 1500,
      toleranceBps: 500,
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    // Duplicar (user_id, bucket_key) debe fallar por índice único
    await expect(
      connection.db.insert(bucketTargets).values({
        id: "bt-dup",
        userId: "local-user",
        bucketKey: "safety_liquidity",
        targetBps: 2000,
        toleranceBps: 500,
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow();

    // Otro usuario puede tener el mismo bucket_key
    await expect(
      connection.db.insert(bucketTargets).values({
        id: "bt-other-user",
        userId: "other-user",
        bucketKey: "safety_liquidity",
        targetBps: 2000,
        toleranceBps: 500,
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).resolves.toBeDefined();
  });
});
