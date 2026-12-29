import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  LoadDemoDataUseCase,
  ResetAppDataUseCase,
  type LoadDemoDataRepositories,
  type ResetAppDataRepositories,
} from "@/application/use-cases/settings";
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
  seedCustomUserData,
} from "./fixtures/settings-data.fixtures";

describe("Rollback real UnitOfWork en LoadDemoData y ResetAppData", () => {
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

  it("ROLLBACK REAL en LoadDemoData: si falla watchlistMonthlyReturns.insertMany en el último paso, SQLite revierte el 100% conservando patrimonio, análisis y watchlist previos", async () => {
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
                "Fallo controlado al insertar bucket_targets en el último paso",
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

    const useCase = new LoadDemoDataUseCase(failingUnitOfWork, clock);

    await expect(useCase.execute(USER_A)).rejects.toThrow(
      "Fallo controlado al insertar bucket_targets en el último paso",
    );

    // Confirmar orden estricto de FKs sobre las 20 tablas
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

    // Rollback total verificado en SQLite: patrimonio, análisis y watchlist originales intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(1);
    expect(
      (await container.repositories.accounts.findById(USER_A, seededA.accountId))
        ?.name,
    ).toBe(`Cuenta Custom ${USER_A}`);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      (
        await container.repositories.analysisInstruments.findById(
          USER_A,
          seededA.instrumentId,
        )
      )?.name,
    ).toBe(`Instrumento Custom ${USER_A}`);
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
    ).toBe(`Watchlist Custom ${USER_A}`);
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
    expect(settingsAfter.anomalyThresholdPct).toBe(40);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");
  });

  it("ROLLBACK REAL en ResetAppData: si falla la re-siembra final de MSCI World en Watchlist tras borrar las 14 tablas, SQLite revierte el 100%", async () => {
    const seededA = await seedCustomUserData(container, USER_A);
    const executedSteps: string[] = [];

    const failingResetUnitOfWork =
      new DrizzleUnitOfWork<ResetAppDataRepositories>(container.db, (tx) => {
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
          },
          monthlyFlows: {
            deleteAllByUser: async (u) => {
              await flowsRepo.deleteAllByUser(u);
              executedSteps.push("delete:monthlyFlows");
            },
          },
          vehicles: {
            deleteAllByUser: async (u) => {
              await vehiclesRepo.deleteAllByUser(u);
              executedSteps.push("delete:vehicles");
            },
          },
          valuations: {
            deleteAllByUser: async (u) => {
              await valuationsRepo.deleteAllByUser(u);
              executedSteps.push("delete:valuations");
            },
          },
          transactions: {
            deleteAllByUser: async (u) => {
              await txRepo.deleteAllByUser(u);
              executedSteps.push("delete:transactions");
            },
          },
          goals: {
            deleteAllByUser: async (u) => {
              await goalsRepo.deleteAllByUser(u);
              executedSteps.push("delete:goals");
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
          },
          watchlistTags: {
            deleteAllByUser: async (u) => {
              await wlTagsRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistTags");
            },
          },
          watchlistAnnualReturns: {
            deleteAllByUser: async (u) => {
              await wlAnnualsRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistAnnualReturns");
            },
            insertMany: async () => {
              throw new Error(
                "Fallo controlado al re-sembrar MSCI World en Watchlist tras borrar",
              );
            },
          },
          watchlistMonthlyReturns: {
            deleteAllByUser: async (u) => {
              await wlMonthliesRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistMonthlyReturns");
            },
          },
          bucketTargets: {
            deleteAllByUser: async (u) => {
              await bucketTargetsRepo.deleteAllByUser(u);
              executedSteps.push("delete:bucketTargets");
            },
          },
          instrumentXraySnapshots: {
            deleteAllByUser: async (u) => {
              await xrayRepo.deleteAllByUser(u);
              executedSteps.push("delete:instrumentXraySnapshots");
            },
          },
          instrumentDividendSnapshots: {
            deleteAllByUser: async (u) => {
              await dividendRepo.deleteAllByUser(u);
              executedSteps.push("delete:instrumentDividendSnapshots");
            },
          },
          stressTestAssumptions: {
            deleteAllByUser: async (u) => {
              await stressAssumptionsRepo.deleteAllByUser(u);
              executedSteps.push("delete:stressTestAssumptions");
            },
          },
          stressTestCustomCrises: {
            deleteAllByUser: async (u) => {
              await stressCrisesRepo.deleteAllByUser(u);
              executedSteps.push("delete:stressTestCustomCrises");
            },
          },
        };
      });

    const resetUseCase = new ResetAppDataUseCase(failingResetUnitOfWork, clock);

    await expect(resetUseCase.execute(USER_A)).rejects.toThrow(
      "Fallo controlado al re-sembrar MSCI World en Watchlist tras borrar",
    );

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
      "insert:analysisInstruments",
      "insert:instrumentAnnualReturns",
      "insert:watchlistInstruments",
    ]);

    // Rollback total verificado en SQLite
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      4,
    );
    expect(
      await container.repositories.accounts.findById(USER_A, seededA.accountId),
    ).not.toBeNull();
    expect(
      await container.repositories.analysisInstruments.findById(
        USER_A,
        seededA.instrumentId,
      ),
    ).not.toBeNull();
    expect(
      await container.repositories.watchlistInstruments.findById(
        USER_A,
        seededA.watchlistInstrumentId,
      ),
    ).not.toBeNull();
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(1);
    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(40);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");
  });
});
