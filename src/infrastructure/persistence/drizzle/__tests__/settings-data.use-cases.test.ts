import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LoadDemoDataUseCase,
  ResetAppDataUseCase,
  type LoadDemoDataRepositories,
  type ResetAppDataRepositories,
} from "@/application/use-cases/settings";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleBucketTargetRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleBucketTargetRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistLinkRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistLinkRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleWatchlistTagRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistTagRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import {
  BackupFileSchema,
  BackupFileV5Schema,
} from "@/shared/contracts/backup.contract";

const USER_A = "user-s30-data-a";
const USER_B = "user-s30-data-b";

async function seedCustomUserData(
  container: AppContainer,
  userId: string,
): Promise<{
  accountId: string;
  vehicleId: string;
  goalId: string;
  transactionId: string;
  instrumentId: string;
  watchlistInstrumentId: string;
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
  const instrument = await container.useCases.instruments.create.execute(
    userId,
    {
      name: `Instrumento Custom ${userId}`,
      isinOrTicker: "CUSTOM01",
      type: "fund",
      linkedVehicleId: vehicle.id,
    },
  );
  await container.useCases.instruments.upsertAnnualReturns.execute(
    userId,
    instrument.id,
    {
      entries: [{ year: 2024, returnBps: 1450 }],
      deletions: [],
    },
  );
  await container.useCases.instruments.upsertMonthlyReturns.execute(
    userId,
    instrument.id,
    {
      entries: [
        { yearMonth: "2025-01", closePrice: "100.250", returnBps: 210 },
      ],
      deletions: [],
    },
  );
  const wlInstrument = await container.useCases.watchlist.create.execute(
    userId,
    {
      name: `Watchlist Custom ${userId}`,
      isin: "LU0000000001",
      type: "fund",
      assetManager: "Gestora Custom",
      terBps: 45,
      links: [
        {
          provider: "morningstar",
          label: "Ficha Custom",
          url: "https://www.morningstar.es/custom",
        },
      ],
      tags: ["CustomTag"],
    },
  );
  await container.useCases.watchlist.upsertAnnualReturns.execute(
    userId,
    wlInstrument.id,
    {
      entries: [{ year: 2024, returnBps: 1230 }],
      deletions: [],
    },
  );
  await container.useCases.watchlist.upsertMonthlyReturns.execute(
    userId,
    wlInstrument.id,
    {
      entries: [
        { yearMonth: "2025-01", closePrice: "99.500", returnBps: 180 },
      ],
      deletions: [],
    },
  );
  await container.repositories.appSettings.upsert(userId, {
    userId,
    currency: "EUR",
    anomalyThresholdPct: 40,
    anomalyAlertsEnabled: false,
    lastBackupAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-01T10:00:00.000Z",
  });
  await container.useCases.buckets.updateTargets.execute(userId, {
    targets: [
      { bucketKey: "safety_liquidity", targetBps: 2500, toleranceBps: 500 },
      { bucketKey: "defensive_income", targetBps: 2500, toleranceBps: 500 },
      { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
      {
        bucketKey: "alternatives_illiquid",
        targetBps: 1000,
        toleranceBps: 500,
      },
    ],
  });

  return {
    accountId: account.id,
    vehicleId: vehicle.id,
    goalId: goal.id,
    transactionId: tx.id,
    instrumentId: instrument.id,
    watchlistInstrumentId: wlInstrument.id,
  };
}

describe("Casos de uso LoadDemoData, ExportBackupJson v4, ResetAppData y Rollback real (S39)", () => {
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

  it("LoadDemoData inserta las 16 tablas (patrimonio + cubos + análisis + watchlist) respetando FKs, es idempotente y coherente con Dashboard, Cubos, Análisis y Watchlist", async () => {
    await seedCustomUserData(container, USER_B);

    const first =
      await container.useCases.settings.loadDemoData.execute(USER_A);

    expect(first.loaded).toBe(true);
    expect(first.counts).toEqual({
      accounts: 3,
      monthlyFlows: 18,
      vehicles: 4,
      valuations: 24,
      transactions: 8,
      goals: 3,
      analysisInstruments: 4,
      instrumentAnnualReturns: 41,
      instrumentMonthlyReturns: 33,
      watchlistInstruments: 5,
      watchlistLinks: 7,
      watchlistTags: 9,
      watchlistAnnualReturns: 49,
      watchlistMonthlyReturns: 33,
      bucketTargets: 4,
    });

    // Verificar countByUser en los 16 repositorios para USER_A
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
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(4);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_A),
    ).toBe(41);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_A),
    ).toBe(33);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(5);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(7);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_A),
    ).toBe(9);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_A),
    ).toBe(49);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(33);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      4,
    );

    // Ejecutar LoadDemoData una segunda vez es idempotente (borra hijos->padres sin violar FKs)
    clock.setIso("2026-11-16T12:00:00.000Z");
    const second =
      await container.useCases.settings.loadDemoData.execute(USER_A);
    expect(second).toEqual(first);

    // USER_B permanece 100% intacto (incluyendo análisis y watchlist)
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.vehicles.countByUser(USER_B)).toBe(1);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_B),
    ).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_B)).toBe(
      4,
    );

    // Coherencia real con GetDashboardSnapshot y GetBucketsOverview
    const snapshot = await container.useCases.dashboard.getSnapshot.execute(
      USER_A,
      { range: "6m" },
    );
    expect(snapshot.hasData).toBe(true);
    expect(snapshot.kpis.netWorthCents).toBe(
      snapshot.kpis.liquidityCents + snapshot.kpis.portfolioCents,
    );
    const bucketsOverview =
      await container.useCases.buckets.getOverview.execute(USER_A);
    expect(bucketsOverview.hasData).toBe(true);
    expect(bucketsOverview.hasCustomTargets).toBe(true);
    expect(bucketsOverview.kpis.totalPositiveAssetsCents).toBe(
      snapshot.distribution.totalPositiveAssetsCents,
    );
    expect(bucketsOverview.kpis.rebalanceRequiredCount).toBe(2);

    // Coherencia real con GetInstrumentComparison y GetInstrumentDetail
    const comparison =
      await container.useCases.instruments.getComparison.execute(USER_A, {});
    expect(comparison.rows).toHaveLength(4);
    const etfRow = comparison.rows.find((r) => r.instrument.type === "etf");
    expect(etfRow).toBeDefined();
    expect(etfRow?.cellsByYear["2023"]?.origin).toBe("explicit");
    expect(etfRow?.cellsByYear["2024"]?.origin).toBe("computed_monthly");
    expect(etfRow?.cellsByYear["2025"]?.origin).toBe("computed_monthly");

    if (etfRow) {
      const detail2026 = await container.useCases.instruments.getDetail.execute(
        USER_A,
        etfRow.instrument.id,
        { year: 2026 },
      );
      expect(detail2026.selectedYear).toBe(2026);
      const row2026 = detail2026.yearRows.find((r) => r.year === 2026);
      expect(row2026?.annualOrigin).toBe("missing");
      expect(row2026?.effectiveAnnualReturnBps).toBeNull();
      expect(row2026?.monthsWithReturnCount).toBe(9);
      const aug2026 = detail2026.selectedYearSeries.find((m) => m.month === 8);
      expect(aug2026?.effectiveReturnBps).toBeNull();
      expect(aug2026?.returnOrigin).toBe("missing");

      const detail2024 = await container.useCases.instruments.getDetail.execute(
        USER_A,
        etfRow.instrument.id,
        { year: 2024 },
      );
      const may2024 = detail2024.selectedYearSeries.find((m) => m.month === 5);
      expect(may2024?.returnOrigin).toBe("derived_from_price");
      expect(may2024?.effectiveReturnBps).not.toBeNull();
    }

    // Coherencia real con GetWatchlistComparison y GetWatchlistDetail
    const wlComparison =
      await container.useCases.watchlist.getComparison.execute(USER_A, {});
    expect(wlComparison.rows).toHaveLength(5);
    const wlInPortfolioRow = wlComparison.rows.find(
      (r) => r.instrument.inPortfolio,
    );
    expect(wlInPortfolioRow).toBeDefined();
    expect(wlInPortfolioRow?.instrument.isin).toBe("IE00B03HD191");
    expect(wlInPortfolioRow?.instrument.matchedVehicleId).not.toBeNull();

    const wlEtfRow = wlComparison.rows.find((r) => r.instrument.type === "etf");
    expect(wlEtfRow).toBeDefined();
    expect(wlEtfRow?.cellsByYear["2023"]?.origin).toBe("explicit");
    expect(wlEtfRow?.cellsByYear["2024"]?.origin).toBe("computed_monthly");
    expect(wlEtfRow?.cellsByYear["2025"]?.origin).toBe("computed_monthly");

    if (wlEtfRow) {
      const wlDetail2026 = await container.useCases.watchlist.getDetail.execute(
        USER_A,
        wlEtfRow.instrument.id,
        { year: 2026 },
      );
      const wlRow2026 = wlDetail2026.yearRows.find((r) => r.year === 2026);
      expect(wlRow2026?.annualOrigin).toBe("missing");
      expect(wlRow2026?.monthsWithReturnCount).toBe(9);
    }
  });

  it("ExportBackupJson genera JSON válido schemaVersion=5 con las 16 tablas y yahooTicker sin userId y actualiza lastBackupAt", async () => {
    await container.useCases.settings.loadDemoData.execute(USER_A);
    await seedCustomUserData(container, USER_B);

    clock.setIso("2026-11-18T15:30:00.000Z");
    const backup = await container.useCases.backup.exportJson.execute(USER_A);

    const parsed = BackupFileV5Schema.parse(backup);
    expect(BackupFileSchema.parse(backup).schemaVersion).toBe(5);
    expect(parsed.schemaVersion).toBe(5);
    expect(parsed.exportedAt).toBe("2026-11-18T15:30:00.000Z");
    expect(parsed.appVersion).toBe("1.0.0");

    // Solo contiene los datos de USER_A en las 16 tablas
    expect(parsed.data.accounts).toHaveLength(3);
    expect(parsed.data.accounts.every((a) => a.bucketKey !== null)).toBe(true);
    expect(parsed.data.monthlyFlows).toHaveLength(18);
    expect(parsed.data.vehicles).toHaveLength(4);
    expect(parsed.data.vehicles.every((v) => v.kidRiskLevel !== null)).toBe(
      true,
    );
    expect(
      parsed.data.vehicles.some((v) => v.yahooTicker === "0P00000RQC.F"),
    ).toBe(true);
    expect(parsed.data.valuations).toHaveLength(24);
    expect(parsed.data.transactions).toHaveLength(8);
    expect(parsed.data.goals).toHaveLength(3);
    expect(parsed.data.analysisInstruments).toHaveLength(4);
    expect(
      parsed.data.analysisInstruments.some((i) => i.yahooTicker === "IWDA.AS"),
    ).toBe(true);
    expect(parsed.data.instrumentAnnualReturns).toHaveLength(41);
    expect(parsed.data.instrumentMonthlyReturns).toHaveLength(33);
    expect(parsed.data.watchlistInstruments).toHaveLength(5);
    expect(
      parsed.data.watchlistInstruments.some((i) => i.yahooTicker === "^GSPC"),
    ).toBe(true);
    expect(parsed.data.watchlistLinks).toHaveLength(7);
    expect(parsed.data.watchlistTags).toHaveLength(9);
    expect(parsed.data.watchlistAnnualReturns).toHaveLength(49);
    expect(parsed.data.watchlistMonthlyReturns).toHaveLength(33);
    expect(parsed.data.bucketTargets).toHaveLength(4);

    // Garantizar ausencia de userId en el JSON portable
    const serialized = JSON.stringify(parsed);
    expect(serialized).not.toContain('"userId"');
    expect(serialized).not.toContain(USER_A);
    expect(serialized).not.toContain(USER_B);

    // lastBackupAt actualizado en app_settings de USER_A
    const settingsA = await container.useCases.settings.get.execute(USER_A);
    expect(settingsA.lastBackupAt).toBe("2026-11-18T15:30:00.000Z");

    // Exportar para un usuario nuevo sin filas crea app_settings con defaults + lastBackupAt
    const freshUser = "user-fresh-export";
    const freshBackup =
      await container.useCases.backup.exportJson.execute(freshUser);
    expect(freshBackup.schemaVersion).toBe(5);
    expect(freshBackup.data.accounts).toEqual([]);
    expect(freshBackup.data.analysisInstruments).toEqual([]);
    expect(freshBackup.data.instrumentAnnualReturns).toEqual([]);
    expect(freshBackup.data.instrumentMonthlyReturns).toEqual([]);
    expect(freshBackup.data.watchlistInstruments).toEqual([]);
    expect(freshBackup.data.watchlistLinks).toEqual([]);
    expect(freshBackup.data.watchlistTags).toEqual([]);
    expect(freshBackup.data.watchlistAnnualReturns).toEqual([]);
    expect(freshBackup.data.watchlistMonthlyReturns).toEqual([]);
    expect(freshBackup.data.bucketTargets).toEqual([]);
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

  it("ResetAppData borra las 15 tablas del usuario, restablece defaults y re-siembra MSCI World (2001-2025) en Análisis y Watchlist sin tocar otro usuario", async () => {
    await container.useCases.settings.loadDemoData.execute(USER_A);
    await container.useCases.settings.update.execute(USER_A, {
      anomalyThresholdPct: 60,
      anomalyAlertsEnabled: false,
    });
    await container.useCases.backup.exportJson.execute(USER_A);

    await seedCustomUserData(container, USER_B);

    clock.setIso("2026-11-22T18:00:00.000Z");
    const result =
      await container.useCases.settings.resetAppData.execute(USER_A);
    expect(result).toEqual({ reset: true });

    // 0 filas patrimoniales para USER_A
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
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );

    // En Análisis: re-sembrado únicamente MSCI World (2001-2025) y 0 mensuales
    const instrumentsAfterReset =
      await container.repositories.analysisInstruments.findAll(USER_A);
    expect(instrumentsAfterReset).toHaveLength(1);
    expect(instrumentsAfterReset[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(instrumentsAfterReset[0]?.isBenchmark).toBe(true);
    expect(instrumentsAfterReset[0]?.name).toBe(
      "MSCI World (EUR, Acumulación)",
    );

    const annualsAfterReset =
      await container.repositories.instrumentAnnualReturns.findAll(USER_A);
    expect(annualsAfterReset).toHaveLength(25);
    expect(annualsAfterReset[0]?.year).toBe(2001);
    expect(annualsAfterReset[24]?.year).toBe(2025);
    expect(annualsAfterReset.every((r) => r.source === "system_seed")).toBe(
      true,
    );
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // En Watchlist: re-sembrado únicamente MSCI World (2001-2025) y 0 links/tags/mensuales
    const wlInstrumentsAfterReset =
      await container.repositories.watchlistInstruments.findAll(USER_A);
    expect(wlInstrumentsAfterReset).toHaveLength(1);
    expect(wlInstrumentsAfterReset[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(wlInstrumentsAfterReset[0]?.isBenchmark).toBe(true);
    expect(wlInstrumentsAfterReset[0]?.name).toBe(
      "MSCI World (EUR, Acumulación)",
    );

    const wlAnnualsAfterReset =
      await container.repositories.watchlistAnnualReturns.findAll(USER_A);
    expect(wlAnnualsAfterReset).toHaveLength(25);
    expect(wlAnnualsAfterReset[0]?.year).toBe(2001);
    expect(wlAnnualsAfterReset[24]?.year).toBe(2025);
    expect(wlAnnualsAfterReset.every((r) => r.source === "system_seed")).toBe(
      true,
    );
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // app_settings de USER_A restablecido a defaults
    const settingsA = await container.useCases.settings.get.execute(USER_A);
    expect(settingsA).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
      lastBackupAt: null,
      updatedAt: "2026-11-22T18:00:00.000Z",
    });

    // USER_B permanece 100% intacto (incluyendo análisis y watchlist)
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(1);
    expect(await container.repositories.vehicles.countByUser(USER_B)).toBe(1);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_B),
    ).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_B)).toBe(
      4,
    );
    const settingsB = await container.useCases.settings.get.execute(USER_B);
    expect(settingsB.anomalyThresholdPct).toBe(40);
    expect(settingsB.anomalyAlertsEnabled).toBe(false);
    expect(settingsB.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");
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
        };
      },
    );

    const useCase = new LoadDemoDataUseCase(failingUnitOfWork, clock);

    await expect(useCase.execute(USER_A)).rejects.toThrow(
      "Fallo controlado al insertar bucket_targets en el último paso",
    );

    // Confirmar orden estricto de FKs sobre las 16 tablas
    expect(executedSteps).toEqual([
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
        };
      });

    const resetUseCase = new ResetAppDataUseCase(failingResetUnitOfWork, clock);

    await expect(resetUseCase.execute(USER_A)).rejects.toThrow(
      "Fallo controlado al re-sembrar MSCI World en Watchlist tras borrar",
    );

    expect(executedSteps).toEqual([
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

  it("los 16 repositorios soportan insertMany([]) sin error y deleteAllByUser/countByUser aislados en appSettings", async () => {
    await container.repositories.accounts.insertMany(USER_A, []);
    await container.repositories.monthlyFlows.insertMany(USER_A, []);
    await container.repositories.vehicles.insertMany(USER_A, []);
    await container.repositories.valuations.insertMany(USER_A, []);
    await container.repositories.transactions.insertMany(USER_A, []);
    await container.repositories.goals.insertMany(USER_A, []);
    await container.repositories.appSettings.insertMany(USER_A, []);
    await container.repositories.analysisInstruments.insertMany(USER_A, []);
    await container.repositories.instrumentAnnualReturns.insertMany(USER_A, []);
    await container.repositories.instrumentMonthlyReturns.insertMany(
      USER_A,
      [],
    );
    await container.repositories.watchlistInstruments.insertMany(USER_A, []);
    await container.repositories.watchlistLinks.insertMany(USER_A, []);
    await container.repositories.watchlistTags.insertMany(USER_A, []);
    await container.repositories.watchlistAnnualReturns.insertMany(USER_A, []);
    await container.repositories.watchlistMonthlyReturns.insertMany(USER_A, []);
    await container.repositories.bucketTargets.insertMany(USER_A, []);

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
