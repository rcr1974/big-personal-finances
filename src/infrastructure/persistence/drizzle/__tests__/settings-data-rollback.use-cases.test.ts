import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LoadDemoDataUseCase,
  ResetAppDataUseCase,
} from "@/application/use-cases/settings";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { createInstrumentedUnitOfWork } from "./fixtures/instrumented-unit-of-work";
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

  it("ROLLBACK REAL en LoadDemoData: si falla stressTestCustomCrises.insertMany en el último paso, SQLite revierte las 21 tablas conservando patrimonio, catálogos, análisis, watchlist y test de estrés previos", async () => {
    const seededA = await seedCustomUserData(container, USER_A);
    const seededB = await seedCustomUserData(container, USER_B);
    const customOptA =
      await container.useCases.settings.createCatalogOption.execute(USER_A, {
        catalogType: "vehicle_type",
        label: "Tipo Demo Rollback A",
      });
    const customOptB =
      await container.useCases.settings.createCatalogOption.execute(USER_B, {
        catalogType: "account_type",
        label: "Tipo Demo Rollback B",
      });

    const executedSteps: string[] = [];
    const failingUnitOfWork = createInstrumentedUnitOfWork(container.db, {
      executedSteps,
      failStep: "insert:stressTestCustomCrises",
      failMessage:
        "Fallo controlado al insertar stress_test_custom_crises en el último paso",
    });

    const useCase = new LoadDemoDataUseCase(failingUnitOfWork, clock);

    await expect(useCase.execute(USER_A)).rejects.toThrow(
      "Fallo controlado al insertar stress_test_custom_crises en el último paso",
    );

    // Confirmar orden estricto de FKs sobre las 20 tablas incluyendo inserción previa de stressTestAssumptions
    expect(executedSteps).toEqual([
      "delete:marketFundMonthlyQuotes",
      "delete:marketFundSheets",
      "delete:retirementScenarios",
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
      "delete:catalogOptions",
      "upsert:settings",
      "insert:catalogOptions",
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
      "insert:bucketTargets",
      "insert:instrumentXraySnapshots",
      "insert:instrumentDividendSnapshots",
      "insert:stressTestAssumptions",
    ]);

    // Rollback total verificado en SQLite: patrimonio, análisis, watchlist y test de estrés originales intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(1);
    expect(
      (await container.repositories.accounts.findById(USER_A, seededA.accountId))
        ?.name,
    ).toBe(`Cuenta Custom ${USER_A}`);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.stressTestAssumptions.countByUser(USER_A),
    ).toBe(1);
    expect(
      (
        await container.repositories.stressTestAssumptions.findByVehicleId(
          USER_A,
          seededA.vehicleId,
        )
      )?.notes,
    ).toBe(`Supuesto Custom ${USER_A}`);
    expect(
      await container.repositories.stressTestCustomCrises.countByUser(USER_A),
    ).toBe(1);
    expect(
      (
        await container.repositories.stressTestCustomCrises.findById(
          USER_A,
          seededA.stressCustomCrisisId,
        )
      )?.name,
    ).toBe(`Crisis Custom ${USER_A}`);

    // Aislamiento de USER_B intacto
    expect(
      await container.repositories.stressTestAssumptions.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.stressTestCustomCrises.findById(
        USER_B,
        seededB.stressCustomCrisisId,
      ),
    ).not.toBeNull();

    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(40);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");

    expect(
      await container.repositories.catalogOptions.findById(
        USER_A,
        customOptA.id,
      ),
    ).not.toBeNull();
    expect(
      await container.repositories.catalogOptions.findById(
        USER_B,
        customOptB.id,
      ),
    ).not.toBeNull();
  });

  it("ROLLBACK REAL en ResetAppData: si falla la re-siembra final de MSCI World en Watchlist tras borrar las 20 tablas de datos, SQLite revierte el 100% incluyendo catálogos y test de estrés", async () => {
    const seededA = await seedCustomUserData(container, USER_A);
    const customOptA =
      await container.useCases.settings.createCatalogOption.execute(USER_A, {
        catalogType: "vehicle_type",
        label: "Tipo Reset Rollback A",
      });
    const executedSteps: string[] = [];

    const failingResetUnitOfWork = createInstrumentedUnitOfWork(container.db, {
      executedSteps,
      failStep: "insert:watchlistAnnualReturns",
      failMessage:
        "Fallo controlado al re-sembrar MSCI World en Watchlist tras borrar",
    });

    const resetUseCase = new ResetAppDataUseCase(failingResetUnitOfWork, clock);

    await expect(resetUseCase.execute(USER_A)).rejects.toThrow(
      "Fallo controlado al re-sembrar MSCI World en Watchlist tras borrar",
    );

    expect(executedSteps).toEqual([
      "delete:marketFundMonthlyQuotes",
      "delete:marketFundSheets",
      "delete:retirementScenarios",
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
      "delete:catalogOptions",
      "upsert:settings",
      "insert:catalogOptions",
      "insert:analysisInstruments",
      "insert:instrumentAnnualReturns",
      "insert:watchlistInstruments",
    ]);

    // Rollback total verificado en SQLite (incluidas las tablas de Test de Estrés)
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
      await container.repositories.stressTestAssumptions.findByVehicleId(
        USER_A,
        seededA.vehicleId,
      ),
    ).not.toBeNull();
    expect(
      await container.repositories.stressTestCustomCrises.findById(
        USER_A,
        seededA.stressCustomCrisisId,
      ),
    ).not.toBeNull();

    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(40);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");
    expect(
      await container.repositories.catalogOptions.findById(
        USER_A,
        customOptA.id,
      ),
    ).not.toBeNull();
  });
});
