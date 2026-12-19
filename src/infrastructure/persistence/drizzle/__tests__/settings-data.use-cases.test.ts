import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LoadDemoDataUseCase,
  ResetAppDataUseCase,
  type LoadDemoDataRepositories,
  type ResetAppDataRepositories,
} from "@/application/use-cases/settings";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import { BackupFileSchema } from "@/shared/contracts/backup.contract";

const USER_A = "user-s22-data-a";
const USER_B = "user-s22-data-b";

async function seedCustomUserData(
  container: AppContainer,
  userId: string,
): Promise<{
  accountId: string;
  vehicleId: string;
  goalId: string;
  transactionId: string;
}> {
  const account = await container.useCases.accounts.create.execute(userId, {
    name: `Cuenta Custom ${userId}`,
    institution: "ING",
    type: "checking",
    initialBalanceCents: 300_000,
    startMonth: "2026-09",
  });
  const vehicle = await container.useCases.vehicles.create.execute(userId, {
    name: `Fondo Custom ${userId}`,
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 500_000,
    startMonth: "2026-09",
  });
  await container.useCases.monthlyFlows.upsert.execute(
    userId,
    account.id,
    "2026-10",
    {
      incomeCents: 200_000,
      expenseCents: 100_000,
      adjustmentCents: 0,
    },
  );
  await container.useCases.valuations.upsert.execute(
    userId,
    vehicle.id,
    "2026-10",
    {
      totalValueCents: 540_000,
    },
  );
  const tx = await container.useCases.transactions.record.execute(userId, {
    date: "2026-10-15",
    type: "buy",
    sourceAccountId: account.id,
    targetVehicleId: vehicle.id,
    amountCents: 40_000,
  });
  const goal = await container.useCases.goals.create.execute(userId, {
    year: 2026,
    name: `Meta Custom ${userId}`,
    type: "annual_savings",
    scope: "global",
    targetCents: 1_000_000,
  });
  await container.repositories.appSettings.upsert(userId, {
    userId,
    currency: "EUR",
    anomalyThresholdPct: 40,
    anomalyAlertsEnabled: false,
    lastBackupAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-01T10:00:00.000Z",
  });

  return {
    accountId: account.id,
    vehicleId: vehicle.id,
    goalId: goal.id,
    transactionId: tx.id,
  };
}

describe("Casos de uso LoadDemoData, ExportBackupJson, ResetAppData y Rollback real (S22)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("LoadDemoData inserta el escenario completo respetando FKs, es idempotente y mantiene coherencia con el Dashboard", async () => {
    // Semilla de USER_B que nunca debe verse afectada por USER_A
    await seedCustomUserData(container, USER_B);

    const first = await container.useCases.settings.loadDemoData.execute(USER_A);

    expect(first.loaded).toBe(true);
    expect(first.counts).toEqual({
      accounts: 3,
      monthlyFlows: 18,
      vehicles: 4,
      valuations: 24,
      transactions: 8,
      goals: 3,
    });

    // Verificar countByUser en los 7 repositorios para USER_A
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(3);
    expect(await container.repositories.monthlyFlows.countByUser(USER_A)).toBe(
      18,
    );
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(4);
    expect(await container.repositories.valuations.countByUser(USER_A)).toBe(
      24,
    );
    expect(await container.repositories.transactions.countByUser(USER_A)).toBe(
      8,
    );
    expect(await container.repositories.goals.countByUser(USER_A)).toBe(3);
    expect(await container.repositories.appSettings.countByUser(USER_A)).toBe(
      1,
    );

    // Ejecutar LoadDemoData una segunda vez es idempotente (borra hijos->padres sin violar FKs)
    clock.setIso("2026-11-16T12:00:00.000Z");
    const second =
      await container.useCases.settings.loadDemoData.execute(USER_A);
    expect(second).toEqual(first);

    // USER_B permanece 100% intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.vehicles.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.monthlyFlows.countByUser(USER_B)).toBe(
      1,
    );
    expect(await container.repositories.valuations.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.transactions.countByUser(USER_B)).toBe(
      1,
    );
    expect(await container.repositories.goals.countByUser(USER_B)).toBe(1);

    // Coherencia real con GetDashboardSnapshot
    const snapshot = await container.useCases.dashboard.getSnapshot.execute(
      USER_A,
      { range: "6m" },
    );
    expect(snapshot.hasData).toBe(true);
    expect(snapshot.kpis.liquidityCents).toBeGreaterThan(0);
    expect(snapshot.kpis.portfolioCents).toBeGreaterThan(0);
    expect(snapshot.kpis.netWorthCents).toBe(
      snapshot.kpis.liquidityCents + snapshot.kpis.portfolioCents,
    );
    expect(snapshot.netWorthHistory).toHaveLength(6);
    expect(snapshot.goalsPulse.totalGoalsCount).toBe(3);
    expect(snapshot.accountsSummary).toHaveLength(3);
  });

  it("ExportBackupJson genera JSON válido schemaVersion=1 sin userId y actualiza lastBackupAt", async () => {
    await container.useCases.settings.loadDemoData.execute(USER_A);
    await seedCustomUserData(container, USER_B);

    clock.setIso("2026-11-18T15:30:00.000Z");
    const backup = await container.useCases.backup.exportJson.execute(USER_A);

    const parsed = BackupFileSchema.parse(backup);
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.exportedAt).toBe("2026-11-18T15:30:00.000Z");
    expect(parsed.appVersion).toBe("1.0.0");

    // Solo contiene los datos de USER_A
    expect(parsed.data.accounts).toHaveLength(3);
    expect(parsed.data.monthlyFlows).toHaveLength(18);
    expect(parsed.data.vehicles).toHaveLength(4);
    expect(parsed.data.valuations).toHaveLength(24);
    expect(parsed.data.transactions).toHaveLength(8);
    expect(parsed.data.goals).toHaveLength(3);

    // Garantizar ausencia de userId en el JSON portable
    const serialized = JSON.stringify(parsed);
    expect(serialized).not.toContain('"userId"');
    expect(serialized).not.toContain(USER_A);
    expect(serialized).not.toContain(USER_B);

    // lastBackupAt actualizado en app_settings de USER_A
    const settingsA = await container.useCases.settings.get.execute(USER_A);
    expect(settingsA.lastBackupAt).toBe("2026-11-18T15:30:00.000Z");

    // Exportar para un usuario nuevo sin fila en app_settings crea la fila con defaults + lastBackupAt
    const freshUser = "user-fresh-export";
    const freshBackup =
      await container.useCases.backup.exportJson.execute(freshUser);
    expect(freshBackup.data.accounts).toEqual([]);
    const freshSettings =
      await container.repositories.appSettings.findByUserId(freshUser);
    expect(freshSettings).toEqual({
      userId: freshUser,
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
      lastBackupAt: "2026-11-18T15:30:00.000Z",
      updatedAt: "2026-11-18T15:30:00.000Z",
    });
  });

  it("ResetAppData deja 0 filas en las 6 tablas para userId, restablece app_settings a defaults y no toca otro usuario", async () => {
    await container.useCases.settings.loadDemoData.execute(USER_A);
    await container.useCases.settings.update.execute(USER_A, {
      anomalyThresholdPct: 60,
      anomalyAlertsEnabled: false,
    });
    await container.useCases.backup.exportJson.execute(USER_A);

    await seedCustomUserData(container, USER_B);

    clock.setIso("2026-11-22T18:00:00.000Z");
    const result = await container.useCases.settings.resetAppData.execute(USER_A);
    expect(result).toEqual({ reset: true });

    // 0 filas en las 6 tablas de datos para USER_A
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(0);
    expect(await container.repositories.monthlyFlows.countByUser(USER_A)).toBe(
      0,
    );
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(0);
    expect(await container.repositories.valuations.countByUser(USER_A)).toBe(0);
    expect(await container.repositories.transactions.countByUser(USER_A)).toBe(
      0,
    );
    expect(await container.repositories.goals.countByUser(USER_A)).toBe(0);

    // app_settings de USER_A restablecido a defaults
    const settingsA = await container.useCases.settings.get.execute(USER_A);
    expect(settingsA).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
      lastBackupAt: null,
      updatedAt: "2026-11-22T18:00:00.000Z",
    });

    // USER_B permanece 100% intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.monthlyFlows.countByUser(USER_B)).toBe(
      1,
    );
    expect(await container.repositories.vehicles.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.valuations.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.transactions.countByUser(USER_B)).toBe(
      1,
    );
    expect(await container.repositories.goals.countByUser(USER_B)).toBe(1);
    const settingsB = await container.useCases.settings.get.execute(USER_B);
    expect(settingsB.anomalyThresholdPct).toBe(40);
    expect(settingsB.anomalyAlertsEnabled).toBe(false);
    expect(settingsB.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");
  });

  it("ROLLBACK REAL en LoadDemoData: si falla el último paso tras borrar e insertar tablas, SQLite revierte el 100% conservando los datos previos", async () => {
    const seededA = await seedCustomUserData(container, USER_A);
    await seedCustomUserData(container, USER_B);

    const executedSteps: string[] = [];

    const failingUnitOfWork = new DrizzleUnitOfWork<LoadDemoDataRepositories>(
      container.db,
      (tx) => {
        const accountsRepo = new DrizzleAccountRepository(tx);
        const flowsRepo = new DrizzleMonthlyFlowRepository(tx);
        const vehiclesRepo = new DrizzleVehicleRepository(tx);
        const valuationsRepo = new DrizzleValuationRepository(tx);
        const txRepo = new DrizzleCapitalTransactionRepository(tx);
        const goalsRepo = new DrizzleAnnualGoalRepository(tx);
        const settingsRepo = new DrizzleAppSettingsRepository(tx);

        return {
          accounts: {
            deleteAllByUser: async (u) => {
              await accountsRepo.deleteAllByUser(u);
              executedSteps.push("delete:accounts");
            },
            insertMany: async (u, items) => {
              await accountsRepo.insertMany(u, items);
              executedSteps.push("insert:accounts");
            },
          },
          monthlyFlows: {
            deleteAllByUser: async (u) => {
              await flowsRepo.deleteAllByUser(u);
              executedSteps.push("delete:monthlyFlows");
            },
            insertMany: async (u, items) => {
              await flowsRepo.insertMany(u, items);
              executedSteps.push("insert:monthlyFlows");
            },
          },
          vehicles: {
            deleteAllByUser: async (u) => {
              await vehiclesRepo.deleteAllByUser(u);
              executedSteps.push("delete:vehicles");
            },
            insertMany: async (u, items) => {
              await vehiclesRepo.insertMany(u, items);
              executedSteps.push("insert:vehicles");
            },
          },
          valuations: {
            deleteAllByUser: async (u) => {
              await valuationsRepo.deleteAllByUser(u);
              executedSteps.push("delete:valuations");
            },
            insertMany: async (u, items) => {
              await valuationsRepo.insertMany(u, items);
              executedSteps.push("insert:valuations");
            },
          },
          transactions: {
            deleteAllByUser: async (u) => {
              await txRepo.deleteAllByUser(u);
              executedSteps.push("delete:transactions");
            },
            insertMany: async (u, items) => {
              await txRepo.insertMany(u, items);
              executedSteps.push("insert:transactions");
            },
          },
          goals: {
            deleteAllByUser: async (u) => {
              await goalsRepo.deleteAllByUser(u);
              executedSteps.push("delete:goals");
            },
            insertMany: async () => {
              throw new Error(
                "Fallo controlado al insertar objetivos en el último paso",
              );
            },
          },
          settings: {
            upsert: async (u, s) => {
              await settingsRepo.upsert(u, s);
              executedSteps.push("upsert:settings");
            },
          },
        };
      },
    );

    const useCase = new LoadDemoDataUseCase(failingUnitOfWork, clock);

    await expect(useCase.execute(USER_A)).rejects.toThrow(
      "Fallo controlado al insertar objetivos en el último paso",
    );

    // Confirmar orden estricto de FKs ejecutado realmente dentro de la transacción antes del fallo
    expect(executedSteps).toEqual([
      "delete:transactions",
      "delete:monthlyFlows",
      "delete:valuations",
      "delete:goals",
      "delete:accounts",
      "delete:vehicles",
      "upsert:settings",
      "insert:accounts",
      "insert:vehicles",
      "insert:monthlyFlows",
      "insert:valuations",
      "insert:transactions",
    ]);

    // Comprobar rollback total en SQLite: los datos originales de USER_A siguen intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(1);
    expect(
      (await container.repositories.accounts.findById(USER_A, seededA.accountId))
        ?.name,
    ).toBe(`Cuenta Custom ${USER_A}`);
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(1);
    expect(
      (await container.repositories.vehicles.findById(USER_A, seededA.vehicleId))
        ?.name,
    ).toBe(`Fondo Custom ${USER_A}`);
    expect(await container.repositories.monthlyFlows.countByUser(USER_A)).toBe(
      1,
    );
    expect(await container.repositories.valuations.countByUser(USER_A)).toBe(1);
    expect(await container.repositories.transactions.countByUser(USER_A)).toBe(
      1,
    );
    expect(await container.repositories.goals.countByUser(USER_A)).toBe(1);
    expect(
      (await container.repositories.goals.findById(USER_A, seededA.goalId))
        ?.name,
    ).toBe(`Meta Custom ${USER_A}`);

    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(40);
    expect(settingsAfter.anomalyAlertsEnabled).toBe(false);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");
  });

  it("ROLLBACK REAL en ResetAppData: si falla el upsert final de settings tras borrar las 6 tablas, SQLite revierte el 100%", async () => {
    const seededA = await seedCustomUserData(container, USER_A);
    const deletedTables: string[] = [];

    const failingResetUnitOfWork =
      new DrizzleUnitOfWork<ResetAppDataRepositories>(container.db, (tx) => {
        const accountsRepo = new DrizzleAccountRepository(tx);
        const flowsRepo = new DrizzleMonthlyFlowRepository(tx);
        const vehiclesRepo = new DrizzleVehicleRepository(tx);
        const valuationsRepo = new DrizzleValuationRepository(tx);
        const txRepo = new DrizzleCapitalTransactionRepository(tx);
        const goalsRepo = new DrizzleAnnualGoalRepository(tx);

        return {
          accounts: {
            deleteAllByUser: async (u) => {
              await accountsRepo.deleteAllByUser(u);
              deletedTables.push("accounts");
            },
          },
          monthlyFlows: {
            deleteAllByUser: async (u) => {
              await flowsRepo.deleteAllByUser(u);
              deletedTables.push("monthlyFlows");
            },
          },
          vehicles: {
            deleteAllByUser: async (u) => {
              await vehiclesRepo.deleteAllByUser(u);
              deletedTables.push("vehicles");
            },
          },
          valuations: {
            deleteAllByUser: async (u) => {
              await valuationsRepo.deleteAllByUser(u);
              deletedTables.push("valuations");
            },
          },
          transactions: {
            deleteAllByUser: async (u) => {
              await txRepo.deleteAllByUser(u);
              deletedTables.push("transactions");
            },
          },
          goals: {
            deleteAllByUser: async (u) => {
              await goalsRepo.deleteAllByUser(u);
              deletedTables.push("goals");
            },
          },
          settings: {
            upsert: async () => {
              throw new Error(
                "Fallo controlado al restablecer app_settings tras borrar",
              );
            },
          },
        };
      });

    const resetUseCase = new ResetAppDataUseCase(failingResetUnitOfWork, clock);

    await expect(resetUseCase.execute(USER_A)).rejects.toThrow(
      "Fallo controlado al restablecer app_settings tras borrar",
    );

    // Verificar orden estricto de borrado hijos -> padres
    expect(deletedTables).toEqual([
      "transactions",
      "monthlyFlows",
      "valuations",
      "goals",
      "accounts",
      "vehicles",
    ]);

    // Rollback total verificado en SQLite: todas las filas previas intactas
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(1);
    expect(
      await container.repositories.accounts.findById(USER_A, seededA.accountId),
    ).not.toBeNull();
    expect(await container.repositories.monthlyFlows.countByUser(USER_A)).toBe(
      1,
    );
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(1);
    expect(await container.repositories.valuations.countByUser(USER_A)).toBe(1);
    expect(await container.repositories.transactions.countByUser(USER_A)).toBe(
      1,
    );
    expect(await container.repositories.goals.countByUser(USER_A)).toBe(1);
    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(40);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");
  });

  it("los 7 repositorios soportan insertMany([]) sin error y deleteAllByUser/countByUser aislados en appSettings", async () => {
    await container.repositories.accounts.insertMany(USER_A, []);
    await container.repositories.monthlyFlows.insertMany(USER_A, []);
    await container.repositories.vehicles.insertMany(USER_A, []);
    await container.repositories.valuations.insertMany(USER_A, []);
    await container.repositories.transactions.insertMany(USER_A, []);
    await container.repositories.goals.insertMany(USER_A, []);
    await container.repositories.appSettings.insertMany(USER_A, []);

    await container.repositories.appSettings.insertMany(USER_A, [
      {
        userId: USER_A,
        currency: "EUR",
        anomalyThresholdPct: 30,
        anomalyAlertsEnabled: true,
        lastBackupAt: null,
        updatedAt: "2026-11-15T10:00:00.000Z",
      },
    ]);
    await container.repositories.appSettings.insertMany(USER_B, [
      {
        userId: USER_B,
        currency: "EUR",
        anomalyThresholdPct: 45,
        anomalyAlertsEnabled: false,
        lastBackupAt: null,
        updatedAt: "2026-11-15T10:00:00.000Z",
      },
    ]);

    expect(await container.repositories.appSettings.countByUser(USER_A)).toBe(
      1,
    );
    expect(await container.repositories.appSettings.countByUser(USER_B)).toBe(
      1,
    );

    await container.repositories.appSettings.deleteAllByUser(USER_A);
    expect(await container.repositories.appSettings.countByUser(USER_A)).toBe(
      0,
    );
    expect(await container.repositories.appSettings.countByUser(USER_B)).toBe(
      1,
    );
  });

  it("insertMany inserta por lotes superando el límite SQLITE_MAX_VARIABLE_NUMBER (3.000 movimientos)", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Lote",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Lote",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    const bulkCount = 3_000;
    const bulkTransactions: CapitalTransaction[] = Array.from(
      { length: bulkCount },
      (_, index) => ({
        id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
        userId: USER_A,
        date: "2026-06-15",
        yearMonth: "2026-06",
        type: "buy",
        sourceAccountId: account.id,
        targetAccountId: null,
        sourceVehicleId: null,
        targetVehicleId: vehicle.id,
        amountCents: 1_000,
        isFullLiquidation: false,
        notes: null,
        createdAt: "2026-06-15T10:00:00.000Z",
      }),
    );

    await container.repositories.transactions.insertMany(
      USER_A,
      bulkTransactions,
    );

    expect(await container.repositories.transactions.countByUser(USER_A)).toBe(
      bulkCount,
    );
  });
});
