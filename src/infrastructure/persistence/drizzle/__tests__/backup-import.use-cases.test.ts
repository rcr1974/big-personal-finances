import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ImportBackupJsonUseCase,
  type ImportBackupRepositories,
} from "@/application/use-cases/backup";
import { ValidationError } from "@/domain/errors/DomainError";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type {
  BackupFileV1Dto,
  BackupFileV2Dto,
} from "@/shared/contracts/backup.contract";

const USER_A = "user-s30-backup-a";
const USER_B = "user-s30-backup-b";

async function seedExistingUserData(
  container: AppContainer,
  userId: string,
): Promise<{
  accountIds: [string, string];
  vehicleIds: [string, string];
  goalId: string;
  transactionId: string;
  instrumentId: string;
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
  const instrument = await container.useCases.instruments.create.execute(
    userId,
    {
      name: `Instrumento Original ${userId}`,
      isinOrTicker: "ORIG01",
      type: "etf",
      linkedVehicleId: veh1.id,
    },
  );
  await container.useCases.instruments.upsertAnnualReturns.execute(
    userId,
    instrument.id,
    {
      entries: [{ year: 2024, returnBps: 1825 }],
      deletions: [],
    },
  );
  await container.useCases.instruments.upsertMonthlyReturns.execute(
    userId,
    instrument.id,
    {
      entries: [
        { yearMonth: "2025-01", closePrice: "120.500", returnBps: 340 },
      ],
      deletions: [],
    },
  );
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
    instrumentId: instrument.id,
  };
}

function buildPortableBackupV1(
  clock: FakeClock,
  seedKey: string,
): BackupFileV1Dto {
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

function buildPortableBackupV2(
  clock: FakeClock,
  seedKey: string,
): BackupFileV2Dto {
  const demo = DemoDataBuilder.build(seedKey, clock);
  return {
    schemaVersion: 2,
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
      analysisInstruments: demo.analysisInstruments.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentAnnualReturns: demo.instrumentAnnualReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentMonthlyReturns: demo.instrumentMonthlyReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
    },
  };
}

describe("PreviewBackupImport e ImportBackupJson (v1 retrocompatible y v2) sobre SQLite :memory: (S30)", () => {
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

  it("PreviewBackupImport valida v1 y v2 devolviendo los 9 conteos entrantes vs actuales sin escribir en SQLite", async () => {
    await seedExistingUserData(container, USER_A);

    const previewV1 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV1(clock, "incoming-preview-v1"),
    );

    expect(previewV1).toEqual({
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
        analysisInstruments: 0,
        instrumentAnnualReturns: 0,
        instrumentMonthlyReturns: 0,
      },
      currentCounts: {
        accounts: 2,
        monthlyFlows: 1,
        vehicles: 2,
        valuations: 1,
        transactions: 1,
        goals: 1,
        analysisInstruments: 1,
        instrumentAnnualReturns: 1,
        instrumentMonthlyReturns: 1,
      },
      errors: [],
    });

    const previewV2 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV2(clock, "incoming-preview-v2"),
    );

    expect(previewV2).toEqual({
      isValid: true,
      schemaVersion: 2,
      exportedAt: "2026-11-15T10:00:00.000Z",
      incomingCounts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
      },
      currentCounts: {
        accounts: 2,
        monthlyFlows: 1,
        vehicles: 2,
        valuations: 1,
        transactions: 1,
        goals: 1,
        analysisInstruments: 1,
        instrumentAnnualReturns: 1,
        instrumentMonthlyReturns: 1,
      },
      errors: [],
    });

    // Cero escrituras en SQLite
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);
  });

  it("PreviewBackupImport rechaza schemaVersion=3, payloads corruptos, FKs rotas de análisis e invariante mensual sin tocar BD", async () => {
    await seedExistingUserData(container, USER_A);
    const validV2 = buildPortableBackupV2(clock, "invalid-preview-v2");

    // 1. schemaVersion: 3
    const badVersion = await container.useCases.backup.previewImport.execute(
      USER_A,
      { ...validV2, schemaVersion: 3 },
    );
    expect(badVersion.isValid).toBe(false);
    expect(badVersion.schemaVersion).toBe(3);
    expect(badVersion.incomingCounts).toBeNull();
    expect(badVersion.currentCounts.analysisInstruments).toBe(1);
    expect(badVersion.errors.length).toBeGreaterThan(0);

    // 2. Payload corrupto
    const corrupt = await container.useCases.backup.previewImport.execute(
      USER_A,
      "no-es-un-backup",
    );
    expect(corrupt.isValid).toBe(false);
    expect(corrupt.schemaVersion).toBeNull();
    expect(corrupt.exportedAt).toBeNull();
    expect(corrupt.incomingCounts).toBeNull();

    // 3. linkedVehicleId huérfano en v2
    const fundInstrument = validV2.data.analysisInstruments.find(
      (i) => i.type === "fund",
    );
    expect(fundInstrument).toBeDefined();
    if (!fundInstrument) {
      return;
    }

    const brokenLinkedVehicle =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV2,
        data: {
          ...validV2.data,
          analysisInstruments: validV2.data.analysisInstruments.map((i) =>
            i.id === fundInstrument.id
              ? {
                  ...i,
                  linkedVehicleId: "99999999-9999-4999-8999-999999999999",
                }
              : i,
          ),
        },
      });
    expect(brokenLinkedVehicle.isValid).toBe(false);
    expect(brokenLinkedVehicle.schemaVersion).toBe(2);
    expect(brokenLinkedVehicle.incomingCounts).not.toBeNull();
    expect(
      brokenLinkedVehicle.errors.some((e) =>
        e.includes("99999999-9999-4999-8999-999999999999"),
      ),
    ).toBe(true);

    // 4. Invariante mensual roto (closePrice: null && returnBps: null)
    const firstMonthly = validV2.data.instrumentMonthlyReturns[0];
    if (!firstMonthly) {
      return;
    }
    const brokenMonthlyInvariant =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV2,
        data: {
          ...validV2.data,
          instrumentMonthlyReturns: [
            { ...firstMonthly, closePrice: null, returnBps: null },
          ],
        },
      });
    expect(brokenMonthlyInvariant.isValid).toBe(false);
    expect(brokenMonthlyInvariant.errors.length).toBeGreaterThan(0);

    // BD intacta
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);
  });

  it("ImportBackupJson retrocompatible v1 reemplaza las 7 tablas patrimoniales, limpia análisis y asegura MSCI World (2001-2025) aislando USER_B", async () => {
    await seedExistingUserData(container, USER_A);
    await seedExistingUserData(container, USER_B);

    const backupV1 = buildPortableBackupV1(clock, "import-v1-compat");

    clock.setIso("2026-11-19T10:00:00.000Z");
    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupV1,
    );

    expect(result).toEqual({
      imported: true,
      counts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 0,
        instrumentAnnualReturns: 0,
        instrumentMonthlyReturns: 0,
      },
    });

    // Patrimonio reemplazado
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(3);
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(4);

    // Análisis limpiado y re-sembrado únicamente con MSCI World (2001-2025)
    const instrumentsA =
      await container.repositories.analysisInstruments.findAll(USER_A);
    expect(instrumentsA).toHaveLength(1);
    expect(instrumentsA[0]?.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(instrumentsA[0]?.isBenchmark).toBe(true);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_A),
    ).toBe(25);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // USER_B 100% intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_B),
    ).toBe(1);
  });

  it("Round-trip completo v2: LoadDemoData -> ExportBackupJson v2 -> ResetAppData -> ImportBackupJson produce Dashboard, Comparador y Detalle Mensual idénticos y aísla USER_B", async () => {
    await seedExistingUserData(container, USER_B);
    await container.useCases.settings.loadDemoData.execute(USER_A);
    await container.useCases.settings.update.execute(USER_A, {
      anomalyThresholdPct: 35,
      anomalyAlertsEnabled: false,
    });

    const dashboardBefore =
      await container.useCases.dashboard.getSnapshot.execute(USER_A, {
        range: "6m",
      });
    const comparisonBefore =
      await container.useCases.instruments.getComparison.execute(USER_A, {});
    const demoEtf = comparisonBefore.rows.find(
      (r) => r.instrument.type === "etf",
    );
    expect(demoEtf).toBeDefined();
    if (!demoEtf) {
      return;
    }
    const detailBefore = await container.useCases.instruments.getDetail.execute(
      USER_A,
      demoEtf.instrument.id,
      { year: 2026 },
    );

    clock.setIso("2026-11-18T12:00:00.000Z");
    const exportedBackup =
      await container.useCases.backup.exportJson.execute(USER_A);
    expect(exportedBackup.schemaVersion).toBe(2);

    await container.useCases.settings.resetAppData.execute(USER_A);
    expect(
      (
        await container.useCases.dashboard.getSnapshot.execute(USER_A, {
          range: "6m",
        })
      ).hasData,
    ).toBe(false);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);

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
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
      },
    });

    // Dashboard, Comparador y Detalle Mensual idénticos tras roundtrip
    expect(
      await container.useCases.dashboard.getSnapshot.execute(USER_A, {
        range: "6m",
      }),
    ).toEqual(dashboardBefore);
    expect(
      await container.useCases.instruments.getComparison.execute(USER_A, {}),
    ).toEqual(comparisonBefore);
    expect(
      await container.useCases.instruments.getDetail.execute(
        USER_A,
        demoEtf.instrument.id,
        { year: 2026 },
      ),
    ).toEqual(detailBefore);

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
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_B),
    ).toBe(1);
  });

  it("ImportBackupJson en v2 asegura el benchmark MSCI World (2001-2025) si el backup no lo incluía", async () => {
    const backupV2 = buildPortableBackupV2(clock, "import-v2-no-benchmark");
    const nonBenchmarks = backupV2.data.analysisInstruments.filter(
      (i) => i.benchmarkKey !== MSCI_WORLD_BENCHMARK_KEY,
    );
    const nonBenchmarkIds = new Set(nonBenchmarks.map((i) => i.id));
    const backupWithoutMsci: BackupFileV2Dto = {
      ...backupV2,
      data: {
        ...backupV2.data,
        analysisInstruments: nonBenchmarks,
        instrumentAnnualReturns: backupV2.data.instrumentAnnualReturns.filter(
          (r) => nonBenchmarkIds.has(r.instrumentId),
        ),
        instrumentMonthlyReturns: backupV2.data.instrumentMonthlyReturns.filter(
          (r) => nonBenchmarkIds.has(r.instrumentId),
        ),
      },
    };

    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupWithoutMsci,
    );
    expect(result.imported).toBe(true);
    expect(result.counts.analysisInstruments).toBe(nonBenchmarks.length);

    // BD contiene los instrumentos importados + el benchmark MSCI World auto-asegurado
    const allInstruments =
      await container.repositories.analysisInstruments.findAll(USER_A);
    expect(allInstruments).toHaveLength(nonBenchmarks.length + 1);
    const ensuredBenchmark = allInstruments.find(
      (i) => i.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(ensuredBenchmark).toBeDefined();
    expect(ensuredBenchmark?.isBenchmark).toBe(true);
    if (ensuredBenchmark) {
      const benchmarkAnnuals =
        await container.repositories.instrumentAnnualReturns.findByInstrument(
          USER_A,
          ensuredBenchmark.id,
        );
      expect(benchmarkAnnuals).toHaveLength(25);
    }
  });

  it("ImportBackupJson lanza ValidationError con details.errors ante v3 o FK rota en v2 sin alterar los datos existentes", async () => {
    const seeded = await seedExistingUserData(container, USER_A);
    const validV2 = buildPortableBackupV2(clock, "broken-import-v2");
    const firstAnnual = validV2.data.instrumentAnnualReturns[0];
    expect(firstAnnual).toBeDefined();
    if (!firstAnnual) {
      return;
    }

    // 1. Fallo de esquema (schemaVersion: 3)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validV2,
        schemaVersion: 3,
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

    // 2. Fallo de integridad referencial (FK instrumentId rota)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validV2,
        data: {
          ...validV2.data,
          instrumentAnnualReturns: [
            {
              ...firstAnnual,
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
        await container.repositories.analysisInstruments.findById(
          USER_A,
          seeded.instrumentId,
        )
      )?.name,
    ).toBe(`Instrumento Original ${USER_A}`);
  });

  it("ROLLBACK REAL obligatorio en v2: si falla instrumentMonthlyReturns.insertMany dentro de UnitOfWork, SQLite revierte el 100% conservando intactos patrimonio y análisis originales", async () => {
    const seededA = await seedExistingUserData(container, USER_A);
    const seededB = await seedExistingUserData(container, USER_B);
    const incomingBackup = buildPortableBackupV2(
      clock,
      "rollback-incoming-v2",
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
            insertMany: async () => {
              throw new Error(
                "Fallo controlado de inserción en instrument_monthly_returns en backup v2",
              );
            },
          },
        };
      },
    );

    const importUseCase = new ImportBackupJsonUseCase(failingUnitOfWork, clock);

    await expect(
      importUseCase.execute(USER_A, incomingBackup),
    ).rejects.toThrow(
      "Fallo controlado de inserción en instrument_monthly_returns en backup v2",
    );

    // Confirmar orden estricto de FKs sobre las 10 tablas antes del fallo
    expect(executedSteps).toEqual([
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
    ]);

    // Rollback real verificado en SQLite: patrimonio y análisis originales de USER_A intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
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
      (
        await container.repositories.analysisInstruments.findById(
          USER_A,
          seededA.instrumentId,
        )
      )?.name,
    ).toBe(`Instrumento Original ${USER_A}`);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_A),
    ).toBe(1);

    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(42);
    expect(settingsAfter.anomalyAlertsEnabled).toBe(false);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");

    // USER_B también permanece intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.findById(
        USER_B,
        seededB.instrumentId,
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
