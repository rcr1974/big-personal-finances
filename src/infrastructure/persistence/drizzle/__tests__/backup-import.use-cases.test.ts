import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ImportBackupJsonUseCase,
  type ImportBackupRepositories,
} from "@/application/use-cases/backup";
import { ValidationError } from "@/domain/errors/DomainError";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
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
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

const USER_A = "user-s23-a";
const USER_B = "user-s23-b";

async function seedTwoAccountsTwoVehicles(
  container: AppContainer,
  userId: string,
): Promise<{
  accountIds: [string, string];
  vehicleIds: [string, string];
  goalId: string;
  transactionId: string;
}> {
  const acc1 = await container.useCases.accounts.create.execute(userId, {
    name: `Cuenta 1 ${userId}`,
    institution: "BBVA",
    type: "checking",
    initialBalanceCents: 300_000,
    startMonth: "2026-09",
  });
  const acc2 = await container.useCases.accounts.create.execute(userId, {
    name: `Cuenta 2 ${userId}`,
    institution: "ING",
    type: "savings",
    initialBalanceCents: 700_000,
    startMonth: "2026-09",
  });
  const veh1 = await container.useCases.vehicles.create.execute(userId, {
    name: `Fondo 1 ${userId}`,
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 500_000,
    startMonth: "2026-09",
  });
  const veh2 = await container.useCases.vehicles.create.execute(userId, {
    name: `ETF 2 ${userId}`,
    type: "etf",
    institution: "DEGIRO",
    initialValueCents: 250_000,
    startMonth: "2026-09",
  });

  await container.useCases.monthlyFlows.upsert.execute(
    userId,
    acc1.id,
    "2026-10",
    {
      incomeCents: 220_000,
      expenseCents: 110_000,
      adjustmentCents: 0,
    },
  );
  await container.useCases.valuations.upsert.execute(
    userId,
    veh1.id,
    "2026-10",
    {
      totalValueCents: 550_000,
    },
  );
  const tx = await container.useCases.transactions.record.execute(userId, {
    date: "2026-10-15",
    type: "buy",
    sourceAccountId: acc1.id,
    targetVehicleId: veh1.id,
    amountCents: 40_000,
  });
  const goal = await container.useCases.goals.create.execute(userId, {
    year: 2026,
    name: `Meta Original ${userId}`,
    type: "annual_savings",
    scope: "accounts",
    scopeIds: [acc1.id],
    targetCents: 1_200_000,
  });
  await container.repositories.appSettings.upsert(userId, {
    userId,
    currency: "EUR",
    anomalyThresholdPct: 42,
    anomalyAlertsEnabled: false,
    lastBackupAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-01T10:00:00.000Z",
  });

  return {
    accountIds: [acc1.id, acc2.id],
    vehicleIds: [veh1.id, veh2.id],
    goalId: goal.id,
    transactionId: tx.id,
  };
}

function buildPortableBackup(clock: FakeClock, seedKey: string): BackupFileDto {
  const demo = DemoDataBuilder.build(seedKey, clock);
  return {
    schemaVersion: 1,
    exportedAt: clock.nowIso(),
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 30,
        anomalyAlertsEnabled: true,
      },
      accounts: demo.accounts.map(({ userId: _userId, ...rest }) => rest),
      monthlyFlows: demo.monthlyFlows.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      vehicles: demo.vehicles.map(({ userId: _userId, ...rest }) => rest),
      valuations: demo.valuations.map(({ userId: _userId, ...rest }) => rest),
      transactions: demo.transactions.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      goals: demo.goals.map(({ userId: _userId, ...rest }) => ({
        ...rest,
        scopeIds: [...rest.scopeIds],
      })),
    },
  };
}

describe("PreviewBackupImport e ImportBackupJson sobre SQLite :memory: (S23)", () => {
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

  it("PreviewBackupImport valida un JSON correcto devolviendo conteos entrantes vs actuales sin escribir en SQLite", async () => {
    await seedTwoAccountsTwoVehicles(container, USER_A);
    const incomingBackup = buildPortableBackup(clock, "incoming-preview-seed");

    const preview = await container.useCases.backup.previewImport.execute(
      USER_A,
      incomingBackup,
    );

    expect(preview).toEqual({
      isValid: true,
      schemaVersion: 1,
      exportedAt: "2026-11-15T10:00:00.000Z",
      incomingCounts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
      },
      currentCounts: {
        accounts: 2,
        monthlyFlows: 1,
        vehicles: 2,
        valuations: 1,
        transactions: 1,
        goals: 1,
      },
      errors: [],
    });

    // Verificar cero escrituras en SQLite
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(2);
    expect(await container.repositories.monthlyFlows.countByUser(USER_A)).toBe(
      1,
    );
  });

  it("PreviewBackupImport rechaza schemaVersion=2, payloads corruptos y FKs rotas devolviendo isValid=false y errores detallados sin tocar BD", async () => {
    await seedTwoAccountsTwoVehicles(container, USER_A);
    const validBackup = buildPortableBackup(clock, "invalid-preview-seed");

    // 1. schemaVersion: 2
    const badVersionPreview =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validBackup,
        schemaVersion: 2,
      });
    expect(badVersionPreview.isValid).toBe(false);
    expect(badVersionPreview.schemaVersion).toBe(2);
    expect(badVersionPreview.incomingCounts).toBeNull();
    expect(badVersionPreview.currentCounts.accounts).toBe(2);
    expect(badVersionPreview.errors.length).toBeGreaterThan(0);

    // 2. Payload corrupto (no objeto)
    const corruptPreview =
      await container.useCases.backup.previewImport.execute(
        USER_A,
        "no-es-un-backup",
      );
    expect(corruptPreview.isValid).toBe(false);
    expect(corruptPreview.schemaVersion).toBeNull();
    expect(corruptPreview.exportedAt).toBeNull();
    expect(corruptPreview.incomingCounts).toBeNull();
    expect(corruptPreview.errors.length).toBeGreaterThan(0);

    // 3. FK rota en monthlyFlows (pasa Zod pero falla BackupIntegrityValidator)
    const firstFlow = validBackup.data.monthlyFlows[0];
    expect(firstFlow).toBeDefined();
    if (!firstFlow) {
      return;
    }

    const brokenFkPreview =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validBackup,
        data: {
          ...validBackup.data,
          monthlyFlows: [
            {
              ...firstFlow,
              accountId: "99999999-9999-4999-8999-999999999999",
            },
          ],
        },
      });
    expect(brokenFkPreview.isValid).toBe(false);
    expect(brokenFkPreview.schemaVersion).toBe(1);
    expect(brokenFkPreview.incomingCounts).not.toBeNull();
    expect(brokenFkPreview.errors.length).toBeGreaterThan(0);
    expect(
      brokenFkPreview.errors.some((e) =>
        e.includes("99999999-9999-4999-8999-999999999999"),
      ),
    ).toBe(true);

    // BD intacta
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
  });

  it("Round-trip completo: LoadDemoData -> ExportBackupJson -> ResetAppData -> ImportBackupJson produce un DashboardSnapshot idéntico al céntimo y aísla USER_B", async () => {
    await seedTwoAccountsTwoVehicles(container, USER_B);
    await container.useCases.settings.loadDemoData.execute(USER_A);
    await container.useCases.settings.update.execute(USER_A, {
      anomalyThresholdPct: 35,
      anomalyAlertsEnabled: false,
    });

    const snapshotBefore =
      await container.useCases.dashboard.getSnapshot.execute(USER_A, {
        range: "6m",
      });

    clock.setIso("2026-11-18T12:00:00.000Z");
    const exportedBackup =
      await container.useCases.backup.exportJson.execute(USER_A);

    await container.useCases.settings.resetAppData.execute(USER_A);
    const snapshotEmpty =
      await container.useCases.dashboard.getSnapshot.execute(USER_A, {
        range: "6m",
      });
    expect(snapshotEmpty.hasData).toBe(false);
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(0);

    clock.setIso("2026-11-19T09:30:00.000Z");
    const importResult = await container.useCases.backup.importJson.execute(
      USER_A,
      exportedBackup,
    );

    expect(importResult).toEqual({
      imported: true,
      counts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
      },
    });

    // Snapshot tras importar idéntico al céntimo al snapshot previo al reset
    const snapshotAfter =
      await container.useCases.dashboard.getSnapshot.execute(USER_A, {
        range: "6m",
      });
    expect(snapshotAfter).toEqual(snapshotBefore);

    // Preferencias restauradas con updatedAt del Clock
    const restoredSettings =
      await container.useCases.settings.get.execute(USER_A);
    expect(restoredSettings).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 35,
      anomalyAlertsEnabled: false,
      lastBackupAt: null,
      updatedAt: "2026-11-19T09:30:00.000Z",
    });

    // USER_B permanece 100% intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(await container.repositories.vehicles.countByUser(USER_B)).toBe(2);
    expect(await container.repositories.monthlyFlows.countByUser(USER_B)).toBe(
      1,
    );
    expect(await container.repositories.valuations.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.transactions.countByUser(USER_B)).toBe(
      1,
    );
    expect(await container.repositories.goals.countByUser(USER_B)).toBe(1);
    const settingsB = await container.useCases.settings.get.execute(USER_B);
    expect(settingsB.anomalyThresholdPct).toBe(42);
    expect(settingsB.anomalyAlertsEnabled).toBe(false);
  });

  it("ImportBackupJson lanza ValidationError con details.errors ante payload inválido o FK rota sin alterar los datos existentes", async () => {
    const seeded = await seedTwoAccountsTwoVehicles(container, USER_A);
    const validBackup = buildPortableBackup(clock, "broken-import-seed");
    const firstVal = validBackup.data.valuations[0];
    expect(firstVal).toBeDefined();
    if (!firstVal) {
      return;
    }

    // 1. Fallo de esquema (schemaVersion: 2)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validBackup,
        schemaVersion: 2,
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ValidationError);
      const validationErr = err as ValidationError;
      expect(Array.isArray(validationErr.details?.errors)).toBe(true);
      expect(
        (validationErr.details?.errors as string[]).length,
      ).toBeGreaterThan(0);
      return true;
    });

    // 2. Fallo de integridad referencial (FK rota en valuations)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validBackup,
        data: {
          ...validBackup.data,
          valuations: [
            {
              ...firstVal,
              vehicleId: "99999999-9999-4999-8999-999999999999",
            },
          ],
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ValidationError);
      const validationErr = err as ValidationError;
      const errors = validationErr.details?.errors as string[] | undefined;
      expect(Array.isArray(errors)).toBe(true);
      expect(
        errors?.some((e) => e.includes("99999999-9999-4999-8999-999999999999")),
      ).toBe(true);
      return true;
    });

    // Datos previos intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      (
        await container.repositories.accounts.findById(
          USER_A,
          seeded.accountIds[0],
        )
      )?.name,
    ).toBe(`Cuenta 1 ${USER_A}`);
  });

  it("ROLLBACK REAL obligatorio: si falla la inserción a mitad de ImportBackupJson dentro de UnitOfWork, SQLite revierte el 100% conservando intactas las 2 cuentas y 2 vehículos originales", async () => {
    const seededA = await seedTwoAccountsTwoVehicles(container, USER_A);
    const seededB = await seedTwoAccountsTwoVehicles(container, USER_B);
    const incomingBackup = buildPortableBackup(clock, "rollback-incoming-seed");

    const executedSteps: string[] = [];

    const failingUnitOfWork = new DrizzleUnitOfWork<ImportBackupRepositories>(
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
            insertMany: async () => {
              throw new Error(
                "Fallo controlado de inserción en capital_transactions a mitad de la restauración",
              );
            },
          },
          goals: {
            deleteAllByUser: async (u) => {
              await goalsRepo.deleteAllByUser(u);
              executedSteps.push("delete:goals");
            },
            insertMany: async (u, items) => {
              await goalsRepo.insertMany(u, items);
              executedSteps.push("insert:goals");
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

    const importUseCase = new ImportBackupJsonUseCase(failingUnitOfWork, clock);

    await expect(
      importUseCase.execute(USER_A, incomingBackup),
    ).rejects.toThrow(
      "Fallo controlado de inserción en capital_transactions a mitad de la restauración",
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
    ]);

    // Rollback real verificado en SQLite: las 2 cuentas y 2 vehículos originales de USER_A siguen intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      (
        await container.repositories.accounts.findById(
          USER_A,
          seededA.accountIds[0],
        )
      )?.name,
    ).toBe(`Cuenta 1 ${USER_A}`);
    expect(
      (
        await container.repositories.accounts.findById(
          USER_A,
          seededA.accountIds[1],
        )
      )?.name,
    ).toBe(`Cuenta 2 ${USER_A}`);

    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(2);
    expect(
      (
        await container.repositories.vehicles.findById(
          USER_A,
          seededA.vehicleIds[0],
        )
      )?.name,
    ).toBe(`Fondo 1 ${USER_A}`);
    expect(
      (
        await container.repositories.vehicles.findById(
          USER_A,
          seededA.vehicleIds[1],
        )
      )?.name,
    ).toBe(`ETF 2 ${USER_A}`);

    expect(await container.repositories.monthlyFlows.countByUser(USER_A)).toBe(
      1,
    );
    expect(await container.repositories.valuations.countByUser(USER_A)).toBe(1);
    expect(await container.repositories.transactions.countByUser(USER_A)).toBe(
      1,
    );
    expect(
      await container.repositories.transactions.findById(
        USER_A,
        seededA.transactionId,
      ),
    ).not.toBeNull();
    expect(await container.repositories.goals.countByUser(USER_A)).toBe(1);
    expect(
      (await container.repositories.goals.findById(USER_A, seededA.goalId))
        ?.name,
    ).toBe(`Meta Original ${USER_A}`);

    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(42);
    expect(settingsAfter.anomalyAlertsEnabled).toBe(false);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");

    // USER_B también permanece intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.accounts.findById(
        USER_B,
        seededB.accountIds[0],
      ),
    ).not.toBeNull();
  });

  it("ImportBackupJson normaliza textos (trim, isinOrTicker, notes) y deduplica goal.scopeIds al restaurar backups editados manualmente", async () => {
    const validBackup = buildPortableBackup(clock, "normalize-import-seed");
    const firstAccount = validBackup.data.accounts[0];
    const firstVehicle = validBackup.data.vehicles[0];
    const firstTx = validBackup.data.transactions[0];
    const accountsGoal = validBackup.data.goals.find(
      (g) => g.scope === "accounts",
    );
    expect(firstAccount).toBeDefined();
    expect(firstVehicle).toBeDefined();
    expect(firstTx).toBeDefined();
    expect(accountsGoal).toBeDefined();
    if (!firstAccount || !firstVehicle || !firstTx || !accountsGoal) {
      return;
    }

    const paddedBackup: BackupFileDto = {
      ...validBackup,
      data: {
        ...validBackup.data,
        accounts: [
          {
            ...firstAccount,
            name: "  Cuenta Nómina  ",
            institution: "  BBVA  ",
          },
          ...validBackup.data.accounts.slice(1),
        ],
        vehicles: [
          {
            ...firstVehicle,
            name: "  Vanguard Global  ",
            institution: "  MyInvestor  ",
            isinOrTicker: "  ie00b03hd191  ",
          },
          ...validBackup.data.vehicles.slice(1),
        ],
        transactions: [
          {
            ...firstTx,
            notes: "   ",
          },
          ...validBackup.data.transactions.slice(1),
        ],
        goals: validBackup.data.goals.map((g) =>
          g.id === accountsGoal.id
            ? {
                ...g,
                name: "  Techo de gasto  ",
                scopeIds: [firstAccount.id, firstAccount.id],
              }
            : g,
        ),
      },
    };

    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      paddedBackup,
    );
    expect(result.imported).toBe(true);

    const restoredAccount = await container.repositories.accounts.findById(
      USER_A,
      firstAccount.id,
    );
    expect(restoredAccount?.name).toBe("Cuenta Nómina");
    expect(restoredAccount?.institution).toBe("BBVA");

    const restoredVehicle = await container.repositories.vehicles.findById(
      USER_A,
      firstVehicle.id,
    );
    expect(restoredVehicle?.name).toBe("Vanguard Global");
    expect(restoredVehicle?.institution).toBe("MyInvestor");
    expect(restoredVehicle?.isinOrTicker).toBe("IE00B03HD191");

    const restoredTx = await container.repositories.transactions.findById(
      USER_A,
      firstTx.id,
    );
    expect(restoredTx?.notes).toBeNull();

    const restoredGoal = await container.repositories.goals.findById(
      USER_A,
      accountsGoal.id,
    );
    expect(restoredGoal?.name).toBe("Techo de gasto");
    expect(restoredGoal?.scopeIds).toEqual([firstAccount.id]);
  });
});
