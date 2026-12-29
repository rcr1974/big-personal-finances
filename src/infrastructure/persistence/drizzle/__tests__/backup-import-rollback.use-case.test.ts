import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  ImportBackupJsonUseCase,
  type ImportBackupRepositories,
} from "@/application/use-cases/backup";
import { ValidationError } from "@/domain/errors/DomainError";
import type { BackupFileV2Dto } from "@/shared/contracts/backup.contract";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleBucketTargetRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleBucketTargetRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleCustomStressCrisisRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCustomStressCrisisRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentDividendSnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentDividendSnapshotRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleStressTestAssumptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleStressTestAssumptionRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistLinkRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistLinkRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleWatchlistTagRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistTagRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import {
  USER_A,
  USER_B,
  seedExistingUserData,
  buildPortableBackupV2,
  buildPortableBackupV4,
} from "./fixtures/backup-import.fixtures";

describe("ImportBackupJson (errores, rollback real UnitOfWork y normalización) sobre SQLite :memory:", () => {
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

  it("ImportBackupJson lanza ValidationError con details.errors ante v7 o FK rota en v4 sin alterar los datos existentes", async () => {
    const seeded = await seedExistingUserData(container, USER_A);
    const validV4 = buildPortableBackupV4(clock, "broken-import-v4");
    const firstWlAnnual = validV4.data.watchlistAnnualReturns[0];
    expect(firstWlAnnual).toBeDefined();
    if (!firstWlAnnual) {
      return;
    }

    // 1. Fallo de esquema (schemaVersion: 8 no soportado)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validV4,
        schemaVersion: 8,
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

    // 2. Fallo de integridad referencial Watchlist (FK instrumentId rota)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          watchlistAnnualReturns: [
            {
              ...firstWlAnnual,
              instrumentId: "99999999-9999-4999-8999-999999999999",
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
        errors?.some((e) =>
          e.includes("99999999-9999-4999-8999-999999999999"),
        ),
      ).toBe(true);
      return true;
    });

    // Datos previos intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      (
        await container.repositories.watchlistInstruments.findById(
          USER_A,
          seeded.watchlistInstrumentId,
        )
      )?.name,
    ).toBe(`Watchlist Original ${USER_A}`);
  });

  it("ROLLBACK REAL obligatorio en v4: si falla bucketTargets.insertMany dentro de UnitOfWork, SQLite revierte el 100% conservando intactos patrimonio, análisis, watchlist y cubos originales", async () => {
    const seededA = await seedExistingUserData(container, USER_A);
    const seededB = await seedExistingUserData(container, USER_B);
    const incomingBackup = buildPortableBackupV4(
      clock,
      "rollback-incoming-v4",
    );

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
        const instrumentsRepo = new DrizzleAnalysisInstrumentRepository(tx);
        const annualsRepo = new DrizzleInstrumentAnnualReturnRepository(tx);
        const monthliesRepo = new DrizzleInstrumentMonthlyReturnRepository(tx);
        const wlInstrumentsRepo = new DrizzleWatchlistInstrumentRepository(tx);
        const wlLinksRepo = new DrizzleWatchlistLinkRepository(tx);
        const wlTagsRepo = new DrizzleWatchlistTagRepository(tx);
        const wlAnnualsRepo = new DrizzleWatchlistAnnualReturnRepository(tx);
        const wlMonthliesRepo = new DrizzleWatchlistMonthlyReturnRepository(tx);
        const bucketTargetsRepo = new DrizzleBucketTargetRepository(tx);
        const xrayRepo = new DrizzleInstrumentXRaySnapshotRepository(tx);
        const dividendRepo = new DrizzleInstrumentDividendSnapshotRepository(
          tx,
        );
        const stressAssumptionsRepo = new DrizzleStressTestAssumptionRepository(
          tx,
        );
        const stressCrisesRepo = new DrizzleCustomStressCrisisRepository(tx);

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
          analysisInstruments: {
            deleteAllByUser: async (u) => {
              await instrumentsRepo.deleteAllByUser(u);
              executedSteps.push("delete:analysisInstruments");
            },
            insertMany: async (u, items) => {
              await instrumentsRepo.insertMany(u, items);
              executedSteps.push("insert:analysisInstruments");
            },
          },
          instrumentAnnualReturns: {
            deleteAllByUser: async (u) => {
              await annualsRepo.deleteAllByUser(u);
              executedSteps.push("delete:instrumentAnnualReturns");
            },
            insertMany: async (u, items) => {
              await annualsRepo.insertMany(u, items);
              executedSteps.push("insert:instrumentAnnualReturns");
            },
          },
          instrumentMonthlyReturns: {
            deleteAllByUser: async (u) => {
              await monthliesRepo.deleteAllByUser(u);
              executedSteps.push("delete:instrumentMonthlyReturns");
            },
            insertMany: async (u, items) => {
              await monthliesRepo.insertMany(u, items);
              executedSteps.push("insert:instrumentMonthlyReturns");
            },
          },
          watchlistInstruments: {
            deleteAllByUser: async (u) => {
              await wlInstrumentsRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistInstruments");
            },
            insertMany: async (u, items) => {
              await wlInstrumentsRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistInstruments");
            },
          },
          watchlistLinks: {
            deleteAllByUser: async (u) => {
              await wlLinksRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistLinks");
            },
            insertMany: async (u, items) => {
              await wlLinksRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistLinks");
            },
          },
          watchlistTags: {
            deleteAllByUser: async (u) => {
              await wlTagsRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistTags");
            },
            insertMany: async (u, items) => {
              await wlTagsRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistTags");
            },
          },
          watchlistAnnualReturns: {
            deleteAllByUser: async (u) => {
              await wlAnnualsRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistAnnualReturns");
            },
            insertMany: async (u, items) => {
              await wlAnnualsRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistAnnualReturns");
            },
          },
          watchlistMonthlyReturns: {
            deleteAllByUser: async (u) => {
              await wlMonthliesRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistMonthlyReturns");
            },
            insertMany: async (u, items) => {
              await wlMonthliesRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistMonthlyReturns");
            },
          },
          bucketTargets: {
            deleteAllByUser: async (u) => {
              await bucketTargetsRepo.deleteAllByUser(u);
              executedSteps.push("delete:bucketTargets");
            },
            insertMany: async () => {
              throw new Error(
                "Fallo controlado de inserción en bucket_targets en backup v4",
              );
            },
          },
          instrumentXraySnapshots: {
            deleteAllByUser: async (u) => {
              await xrayRepo.deleteAllByUser(u);
              executedSteps.push("delete:instrumentXraySnapshots");
            },
            insertMany: async (u, items) => {
              await xrayRepo.insertMany(u, items);
              executedSteps.push("insert:instrumentXraySnapshots");
            },
          },
          instrumentDividendSnapshots: {
            deleteAllByUser: async (u) => {
              await dividendRepo.deleteAllByUser(u);
              executedSteps.push("delete:instrumentDividendSnapshots");
            },
            insertMany: async (u, items) => {
              await dividendRepo.insertMany(u, items);
              executedSteps.push("insert:instrumentDividendSnapshots");
            },
          },
          stressTestAssumptions: {
            deleteAllByUser: async (u) => {
              await stressAssumptionsRepo.deleteAllByUser(u);
              executedSteps.push("delete:stressTestAssumptions");
            },
            insertMany: async (u, items) => {
              await stressAssumptionsRepo.insertMany(u, items);
              executedSteps.push("insert:stressTestAssumptions");
            },
          },
          stressTestCustomCrises: {
            deleteAllByUser: async (u) => {
              await stressCrisesRepo.deleteAllByUser(u);
              executedSteps.push("delete:stressTestCustomCrises");
            },
            insertMany: async (u, items) => {
              await stressCrisesRepo.insertMany(u, items);
              executedSteps.push("insert:stressTestCustomCrises");
            },
          },
        };
      },
    );

    const importUseCase = new ImportBackupJsonUseCase(failingUnitOfWork, clock);

    await expect(
      importUseCase.execute(USER_A, incomingBackup),
    ).rejects.toThrow(
      "Fallo controlado de inserción en bucket_targets en backup v4",
    );

    // Confirmar orden estricto de FKs sobre las 20 tablas antes del fallo
    expect(executedSteps).toEqual([
      "delete:stressTestCustomCrises",
      "delete:stressTestAssumptions",
      "delete:instrumentDividendSnapshots",
      "delete:instrumentXraySnapshots",
      "delete:bucketTargets",
      "delete:watchlistMonthlyReturns",
      "delete:watchlistAnnualReturns",
      "delete:watchlistTags",
      "delete:watchlistLinks",
      "delete:watchlistInstruments",
      "delete:instrumentMonthlyReturns",
      "delete:instrumentAnnualReturns",
      "delete:analysisInstruments",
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
      "insert:goals",
      "insert:analysisInstruments",
      "insert:instrumentAnnualReturns",
      "insert:instrumentMonthlyReturns",
      "insert:watchlistInstruments",
      "insert:watchlistLinks",
      "insert:watchlistTags",
      "insert:watchlistAnnualReturns",
      "insert:watchlistMonthlyReturns",
    ]);

    // Rollback real verificado en SQLite: patrimonio, análisis, watchlist y objetivos de cubos originales de USER_A intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      (await container.repositories.bucketTargets.findAll(USER_A))[0]
        ?.targetBps,
    ).toBe(2000);
    expect(
      (
        await container.repositories.accounts.findById(
          USER_A,
          seededA.accountIds[0],
        )
      )?.name,
    ).toBe(`Cuenta 1 ${USER_A}`);
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      (
        await container.repositories.watchlistInstruments.findById(
          USER_A,
          seededA.watchlistInstrumentId,
        )
      )?.name,
    ).toBe(`Watchlist Original ${USER_A}`);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(1);

    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(42);
    expect(settingsAfter.anomalyAlertsEnabled).toBe(false);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");

    // USER_B también permanece intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.watchlistInstruments.findById(
        USER_B,
        seededB.watchlistInstrumentId,
      ),
    ).not.toBeNull();
  });

  it("ImportBackupJson normaliza textos (trim, isinOrTicker, notes, analysisInstruments) y deduplica goal.scopeIds", async () => {
    const validBackup = buildPortableBackupV2(clock, "normalize-import-v2");
    const firstAccount = validBackup.data.accounts[0];
    const firstVehicle = validBackup.data.vehicles[0];
    const firstTx = validBackup.data.transactions[0];
    const accountsGoal = validBackup.data.goals.find(
      (g) => g.scope === "accounts",
    );
    const fundInstrument = validBackup.data.analysisInstruments.find(
      (i) => i.type === "fund",
    );
    if (
      !firstAccount ||
      !firstVehicle ||
      !firstTx ||
      !accountsGoal ||
      !fundInstrument
    ) {
      return;
    }

    const paddedBackup: BackupFileV2Dto = {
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
        analysisInstruments: validBackup.data.analysisInstruments.map((i) =>
          i.id === fundInstrument.id
            ? {
                ...i,
                name: "  Vanguard Global Index  ",
                isinOrTicker: "   ",
                notes: "   ",
              }
            : i,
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
    expect(restoredGoal?.scopeIds).toEqual([firstAccount.id]);

    const restoredInstrument =
      await container.repositories.analysisInstruments.findById(
        USER_A,
        fundInstrument.id,
      );
    expect(restoredInstrument?.name).toBe("Vanguard Global Index");
    expect(restoredInstrument?.isinOrTicker).toBeNull();
    expect(restoredInstrument?.notes).toBeNull();
  });
});
