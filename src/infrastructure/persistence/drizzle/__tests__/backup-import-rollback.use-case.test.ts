import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ImportBackupJsonUseCase } from "@/application/use-cases/backup";
import { ValidationError } from "@/domain/errors/DomainError";
import { buildDefaultCatalogOptions } from "@/domain/services/CatalogOptionSeed";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import type {
  BackupFileV2Dto,
  BackupFileV8Dto,
} from "@/shared/contracts/backup.contract";
import {
  USER_A,
  USER_B,
  buildPortableBackupV2,
  buildPortableBackupV4,
  buildPortableBackupV7,
  seedExistingUserData,
} from "./fixtures/backup-import.fixtures";
import { createInstrumentedUnitOfWork } from "./fixtures/instrumented-unit-of-work";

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

  it("ImportBackupJson lanza ValidationError con details.errors ante v8 o FK rota en v4 sin alterar los datos existentes", async () => {
    const seeded = await seedExistingUserData(container, USER_A);
    const validV4 = buildPortableBackupV4(clock, "broken-import-v4");
    const firstWlAnnual = validV4.data.watchlistAnnualReturns[0];
    expect(firstWlAnnual).toBeDefined();
    if (!firstWlAnnual) {
      return;
    }

    // 1. Fallo de esquema (schemaVersion: 9 no soportado)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validV4,
        schemaVersion: 9,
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

  it("ROLLBACK REAL obligatorio en v8: si falla stressTestCustomCrises.insertMany en el último paso de UnitOfWork, SQLite revierte las 21 tablas conservando intactos los datos, catálogos y supuestos/crisis previos", async () => {
    const seededA = await seedExistingUserData(container, USER_A);
    const seededB = await seedExistingUserData(container, USER_B);
    const customOptA =
      await container.useCases.settings.createCatalogOption.execute(USER_A, {
        catalogType: "vehicle_type",
        label: "Tipo Privado Rollback A",
      });
    const customOptB =
      await container.useCases.settings.createCatalogOption.execute(USER_B, {
        catalogType: "account_type",
        label: "Tipo Privado Rollback B",
      });

    const baseV7 = buildPortableBackupV7(clock, "rollback-incoming-v8");
    const defaultSeeds = buildDefaultCatalogOptions(
      "rollback-incoming-v8",
      clock.nowIso(),
    ).map(
      ({ userId: _u, normalizedLabel: _nl, ...rest }) => rest,
    );
    const incomingBackup: BackupFileV8Dto = {
      schemaVersion: 8,
      exportedAt: baseV7.exportedAt,
      appVersion: baseV7.appVersion,
      data: {
        ...baseV7.data,
        catalogOptions: [
          ...defaultSeeds,
          {
            id: "88888888-8888-4888-8888-888888888801",
            catalogType: "vehicle_type",
            key: "tipo_entrante_fallido",
            label: "Tipo Entrante Fallido",
            shortLabel: "Fallido",
            sortOrder: 10,
            isSystem: false,
            isActive: true,
            createdAt: baseV7.exportedAt,
            updatedAt: baseV7.exportedAt,
          },
        ],
      },
    };
    expect(incomingBackup.data.stressTestAssumptions.length).toBeGreaterThan(0);
    expect(incomingBackup.data.stressTestCustomCrises.length).toBeGreaterThan(
      0,
    );

    const executedSteps: string[] = [];
    const failingUnitOfWork = createInstrumentedUnitOfWork(container.db, {
      executedSteps,
      failStep: "insert:stressTestCustomCrises",
      failMessage:
        "Fallo controlado de inserción en stress_test_custom_crises en backup v8",
    });

    const importUseCase = new ImportBackupJsonUseCase(failingUnitOfWork, clock);

    await expect(
      importUseCase.execute(USER_A, incomingBackup),
    ).rejects.toThrow(
      "Fallo controlado de inserción en stress_test_custom_crises en backup v8",
    );

    // Confirmar orden estricto de FKs sobre las 21 tablas incluyendo inserción previa de stressTestAssumptions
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

    // Rollback real verificado en SQLite: patrimonio, análisis, watchlist, cubos y Test de Estrés de USER_A intactos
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
      await container.repositories.stressTestAssumptions.countByUser(USER_A),
    ).toBe(1);
    expect(
      (
        await container.repositories.stressTestAssumptions.findByVehicleId(
          USER_A,
          seededA.vehicleIds[0],
        )
      )?.notes,
    ).toBe(`Supuesto Original ${USER_A}`);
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
    ).toBe(`Crisis Original ${USER_A}`);

    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(42);
    expect(settingsAfter.anomalyAlertsEnabled).toBe(false);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");

    // Catálogos de USER_A preservados (sin rastro del tipo entrante fallido)
    expect(
      await container.repositories.catalogOptions.findById(
        USER_A,
        customOptA.id,
      ),
    ).not.toBeNull();
    expect(
      await container.repositories.catalogOptions.findByKey(
        USER_A,
        "vehicle_type",
        "tipo_entrante_fallido",
      ),
    ).toBeNull();

    // USER_B también permanece intacto (incluyendo catálogos, supuestos y crisis personalizadas)
    expect(
      await container.repositories.catalogOptions.findById(
        USER_B,
        customOptB.id,
      ),
    ).not.toBeNull();
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.stressTestAssumptions.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.stressTestCustomCrises.findById(
        USER_B,
        seededB.stressCustomCrisisId,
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
