import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createContainer } from "@/infrastructure/di/container";
import {
  createDatabase,
  runMigrations,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import {
  accounts,
  monthlyFlows,
  valuations,
  vehicles,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const EXPECTED_TABLES = [
  "accounts",
  "analysis_instruments",
  "annual_goals",
  "app_settings",
  "bucket_targets",
  "capital_transactions",
  "catalog_options",
  "instrument_annual_returns",
  "instrument_dividend_snapshots",
  "instrument_monthly_returns",
  "instrument_xray_snapshots",
  "market_fund_monthly_quotes",
  "market_fund_sheets",
  "monthly_flows",
  "retirement_scenarios",
  "stress_test_assumptions",
  "stress_test_custom_crises",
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
});
