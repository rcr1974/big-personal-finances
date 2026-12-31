import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAccount } from "@/domain/entities/Account";
import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createAnnualGoal } from "@/domain/entities/AnnualGoal";
import {
  createCatalogOption,
  updateCatalogOption,
} from "@/domain/entities/CatalogOption";
import { createVehicle } from "@/domain/entities/Vehicle";
import { createWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { buildDefaultCatalogOptions } from "@/domain/services/CatalogOptionSeed";
import {
  createDatabase,
  runMigrations,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import { PersistenceCorruptionError } from "@/infrastructure/persistence/drizzle/mappers/persisted-json";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleCatalogOptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCatalogOptionRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { annualGoals } from "@/infrastructure/persistence/drizzle/schema";

const NOW = "2026-06-15T10:00:00.000Z";
const USER_A = "local-user";
const USER_B = "other-user";

describe("DrizzleCatalogOptionRepository (SQLite :memory:)", () => {
  let connection: DatabaseConnection;
  let repo: DrizzleCatalogOptionRepository;

  beforeEach(async () => {
    connection = await createDatabase(":memory:");
    await runMigrations(connection.db);
    repo = new DrizzleCatalogOptionRepository(connection.db);
  });

  afterEach(async () => {
    await connection.close();
  });

  it("persiste, consulta, actualiza, elimina y aísla por userId", async () => {
    const seededA = buildDefaultCatalogOptions(USER_A, NOW);
    const seededB = buildDefaultCatalogOptions(USER_B, NOW);
    await repo.insertMany(USER_A, seededA);
    await repo.insertMany(USER_B, seededB);

    expect(await repo.countByUser(USER_A)).toBe(9);
    expect(await repo.findByCatalogType(USER_A, "account_type")).toHaveLength(4);
    expect(await repo.findByCatalogType(USER_A, "vehicle_type")).toHaveLength(5);

    const custom = createCatalogOption({
      id: crypto.randomUUID(),
      userId: USER_A,
      catalogType: "vehicle_type",
      key: "cripto",
      label: "Criptomoneda",
      shortLabel: "Cripto",
      sortOrder: 5,
      isSystem: false,
      isActive: true,
      nowIso: NOW,
    });
    await repo.save(USER_A, custom);

    expect(await repo.findById(USER_B, custom.id)).toBeNull();
    const found = await repo.findByKey(USER_A, "vehicle_type", "cripto");
    expect(found?.label).toBe("Criptomoneda");

    const renamed = updateCatalogOption(
      custom,
      { label: "Criptoactivos", isActive: false },
      "2026-06-16T10:00:00.000Z",
    );
    await repo.update(USER_A, renamed);
    const afterUpdate = await repo.findById(USER_A, custom.id);
    expect(afterUpdate?.label).toBe("Criptoactivos");
    expect(afterUpdate?.isActive).toBe(false);

    await repo.delete(USER_A, custom.id);
    expect(await repo.findById(USER_A, custom.id)).toBeNull();
    expect(await repo.countByUser(USER_B)).toBe(9);
  });

  it("cuenta usos exactos en accounts, vehicles, analysis, watchlist y goals (incluyendo archivados)", async () => {
    const accountsRepo = new DrizzleAccountRepository(connection.db);
    const vehiclesRepo = new DrizzleVehicleRepository(connection.db);
    const analysisRepo = new DrizzleAnalysisInstrumentRepository(connection.db);
    const watchlistRepo = new DrizzleWatchlistInstrumentRepository(
      connection.db,
    );
    const goalsRepo = new DrizzleAnnualGoalRepository(connection.db);

    const checkingAccount = createAccount({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Cuenta Principal",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2024-01",
      nowIso: NOW,
    });
    const archivedAccount = {
      ...createAccount({
        id: crypto.randomUUID(),
        userId: USER_A,
        name: "Cuenta Vieja",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2024-01",
        nowIso: NOW,
      }),
      archivedAt: NOW,
    };
    await accountsRepo.save(USER_A, checkingAccount);
    await accountsRepo.save(USER_A, archivedAccount);

    const fundVehicle = createVehicle({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Fondo Indexado",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2024-01",
      nowIso: NOW,
    });
    await vehiclesRepo.save(USER_A, fundVehicle);

    const analysisFund = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Fondo Indexado",
      type: "fund",
      linkedVehicleId: fundVehicle.id,
      isBenchmark: false,
      nowIso: NOW,
    });
    const analysisIndex = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "MSCI World",
      type: "index",
      linkedVehicleId: null,
      isBenchmark: true,
      benchmarkKey: "msci_world_eur",
      nowIso: NOW,
    });
    await analysisRepo.save(USER_A, analysisFund);
    await analysisRepo.save(USER_A, analysisIndex);

    const watchlistFund = createWatchlistInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Fondo Watchlist",
      type: "fund",
      isBenchmark: false,
      nowIso: NOW,
    });
    await watchlistRepo.save(USER_A, watchlistFund);

    const goalByVehicleType = createAnnualGoal({
      id: crypto.randomUUID(),
      userId: USER_A,
      year: 2026,
      name: "Aportar a fondos y ETFs",
      type: "annual_savings",
      scope: "vehicle_types",
      scopeIds: ["fund", "etf"],
      targetCents: 600_000,
      priorAccumulatedCents: 0,
      nowIso: NOW,
    });
    await goalsRepo.save(USER_A, goalByVehicleType);

    const accountUsages = await repo.countUsagesByKey(USER_A, "account_type");
    expect(accountUsages.get("checking")).toBe(2);
    expect(accountUsages.get("savings")).toBeUndefined();

    const vehicleUsages = await repo.countUsagesByKey(USER_A, "vehicle_type");
    // 1 vehicle + 1 analysis + 1 watchlist + 1 goal = 4
    expect(vehicleUsages.get("fund")).toBe(4);
    expect(vehicleUsages.get("etf")).toBe(1);
    expect(vehicleUsages.get("index")).toBeUndefined();
  });

  it("falla rápido con PersistenceCorruptionError si scope_ids_json de annual_goals está corrupto", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await connection.db.insert(annualGoals).values({
      id: crypto.randomUUID(),
      userId: USER_A,
      year: 2026,
      name: "Objetivo corrupto",
      type: "annual_savings",
      scope: "vehicle_types",
      scopeIdsJson: "{not-valid-json",
      targetCents: 100_000,
      priorAccumulatedCents: 0,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await expect(
      repo.countUsagesByKey(USER_A, "vehicle_type"),
    ).rejects.toThrow(PersistenceCorruptionError);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
