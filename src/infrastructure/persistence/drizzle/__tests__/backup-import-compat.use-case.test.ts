import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import type {
  BackupFileV3Dto,
  BackupFileV11Dto,
} from "@/shared/contracts/backup.contract";
import {
  USER_A,
  USER_B,
  seedExistingUserData,
  buildPortableBackupV1,
  buildPortableBackupV2,
  buildPortableBackupV3,
} from "./fixtures/backup-import.fixtures";

describe("ImportBackupJson (retrocompatibilidad v1–v3 y round-trip v4) sobre SQLite :memory:", () => {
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

  it("ImportBackupJson retrocompatible v1 reemplaza patrimonio, limpia Análisis y Watchlist y asegura MSCI World (2001-2025) en ambos aislando USER_B", async () => {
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
        watchlistInstruments: 0,
        watchlistLinks: 0,
        watchlistTags: 0,
        watchlistAnnualReturns: 0,
        watchlistMonthlyReturns: 0,
        bucketTargets: 0,
        instrumentXraySnapshots: 0,
        instrumentDividendSnapshots: 0,
        stressTestAssumptions: 0,
        stressTestCustomCrises: 0,
        catalogOptions: 0,
        retirementScenarios: 0,
        marketFundSheets: 0,
        marketFundMonthlyQuotes: 0,
      },
    });

    // Patrimonio reemplazado con bucketKey/kidRiskLevel a null y bucket_targets vacío
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(3);
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(4);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );
    const accountsAfterV1 = await container.repositories.accounts.findAll(
      USER_A,
      { includeArchived: true },
    );
    expect(
      accountsAfterV1.every(
        (a) => a.bucketKey === null && a.kidRiskLevel === null,
      ),
    ).toBe(true);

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

    // Watchlist limpiada y re-sembrada únicamente con MSCI World (2001-2025)
    const wlInstrumentsA =
      await container.repositories.watchlistInstruments.findAll(USER_A);
    expect(wlInstrumentsA).toHaveLength(1);
    expect(wlInstrumentsA[0]?.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(wlInstrumentsA[0]?.isBenchmark).toBe(true);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_A),
    ).toBe(25);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // USER_B 100% intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_B),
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
  });

  it("ImportBackupJson retrocompatible v2 reemplaza patrimonio y Análisis, limpia Watchlist y asegura MSCI World (2001-2025) en Watchlist aislando USER_B", async () => {
    await seedExistingUserData(container, USER_A);
    await seedExistingUserData(container, USER_B);

    const backupV2 = buildPortableBackupV2(clock, "import-v2-compat");
    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupV2,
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
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
        watchlistInstruments: 0,
        watchlistLinks: 0,
        watchlistTags: 0,
        watchlistAnnualReturns: 0,
        watchlistMonthlyReturns: 0,
        bucketTargets: 0,
        instrumentXraySnapshots: 0,
        instrumentDividendSnapshots: 0,
        stressTestAssumptions: 0,
        stressTestCustomCrises: 0,
        catalogOptions: 0,
        retirementScenarios: 0,
        marketFundSheets: 0,
        marketFundMonthlyQuotes: 0,
      },
    });

    // Análisis restaurado del v2 y bucket_targets limpio
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(4);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_A),
    ).toBe(33);

    // Watchlist limpiada y re-sembrada únicamente con MSCI World (2001-2025)
    const wlInstrumentsA =
      await container.repositories.watchlistInstruments.findAll(USER_A);
    expect(wlInstrumentsA).toHaveLength(1);
    expect(wlInstrumentsA[0]?.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(wlInstrumentsA[0]?.isBenchmark).toBe(true);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_A),
    ).toBe(25);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // USER_B intacto
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_B)).toBe(
      4,
    );
  });

  it("ImportBackupJson retrocompatible v3 deja bucketKey/kidRiskLevel a null y limpia bucket_targets aislando USER_B", async () => {
    await seedExistingUserData(container, USER_A);
    await seedExistingUserData(container, USER_B);

    const backupV3 = buildPortableBackupV3(clock, "import-v3-compat");
    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupV3,
    );

    expect(result.imported).toBe(true);
    expect(result.counts.bucketTargets).toBe(0);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );
    const accountsA = await container.repositories.accounts.findAll(USER_A, {
      includeArchived: true,
    });
    const vehiclesA = await container.repositories.vehicles.findAll(USER_A, {
      includeArchived: true,
    });
    expect(
      accountsA.every((a) => a.bucketKey === null && a.kidRiskLevel === null),
    ).toBe(true);
    expect(
      vehiclesA.every((v) => v.bucketKey === null && v.kidRiskLevel === null),
    ).toBe(true);

    // GetBucketsOverview aplica defaults deterministas
    const overviewA =
      await container.useCases.buckets.getOverview.execute(USER_A);
    expect(overviewA.hasCustomTargets).toBe(false);
    expect(overviewA.unassigned.assetsCount).toBe(7);

    // USER_B mantiene sus bucketTargets
    expect(await container.repositories.bucketTargets.countByUser(USER_B)).toBe(
      4,
    );
  });

  it("Round-trip completo v4 (incluyendo orden inverso de auto-FK benchmarkInstrumentId): LoadDemoData -> ExportBackupJson v4 -> ResetAppData -> ImportBackupJson produce Dashboard, Cubos, Análisis y Watchlist idénticos", async () => {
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
    const bucketsBefore =
      await container.useCases.buckets.getOverview.execute(USER_A);
    const comparisonBefore =
      await container.useCases.instruments.getComparison.execute(USER_A, {});
    const wlComparisonBefore =
      await container.useCases.watchlist.getComparison.execute(USER_A, {});
    const demoEtf = comparisonBefore.rows.find(
      (r) => r.instrument.type === "etf",
    );
    const demoWlEtf = wlComparisonBefore.rows.find(
      (r) => r.instrument.type === "etf",
    );
    expect(demoEtf).toBeDefined();
    expect(demoWlEtf).toBeDefined();
    if (!demoEtf || !demoWlEtf) {
      return;
    }
    const detailBefore = await container.useCases.instruments.getDetail.execute(
      USER_A,
      demoEtf.instrument.id,
      { year: 2026 },
    );
    const wlDetailBefore = await container.useCases.watchlist.getDetail.execute(
      USER_A,
      demoWlEtf.instrument.id,
      { year: 2026 },
    );

    clock.setIso("2026-11-18T12:00:00.000Z");
    const exportedBackup =
      await container.useCases.backup.exportJson.execute(USER_A);
    expect(exportedBackup.schemaVersion).toBe(11);
    expect(exportedBackup.data.bucketTargets).toHaveLength(4);
    expect(
      exportedBackup.data.vehicles.some((v) => v.yahooTicker === "0P00000RQC.F"),
    ).toBe(true);

    // Invertir watchlistInstruments para probar que ImportBackupJson ordena topológicamente la auto-FK benchmarkInstrumentId
    const reversedWatchlistBackup: BackupFileV11Dto = {
      ...exportedBackup,
      data: {
        ...exportedBackup.data,
        watchlistInstruments: [
          ...exportedBackup.data.watchlistInstruments,
        ].reverse(),
      },
    };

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
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );

    clock.setIso("2026-11-19T09:30:00.000Z");
    const importResult = await container.useCases.backup.importJson.execute(
      USER_A,
      reversedWatchlistBackup,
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
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
        bucketTargets: 4,
        instrumentXraySnapshots: 6,
        instrumentDividendSnapshots: 2,
        stressTestAssumptions: 2,
        stressTestCustomCrises: 1,
        catalogOptions: 9,
        retirementScenarios: 2,
        marketFundSheets: 3,
        marketFundMonthlyQuotes: 132,
      },
    });

    // Dashboard, Cubos, Análisis y Watchlist idénticos tras roundtrip
    expect(
      await container.useCases.dashboard.getSnapshot.execute(USER_A, {
        range: "6m",
      }),
    ).toEqual(dashboardBefore);
    expect(
      await container.useCases.buckets.getOverview.execute(USER_A),
    ).toEqual(bucketsBefore);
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
    expect(
      await container.useCases.watchlist.getComparison.execute(USER_A, {}),
    ).toEqual(wlComparisonBefore);
    expect(
      await container.useCases.watchlist.getDetail.execute(
        USER_A,
        demoWlEtf.instrument.id,
        { year: 2026 },
      ),
    ).toEqual(wlDetailBefore);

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
      await container.repositories.watchlistInstruments.countByUser(USER_B),
    ).toBe(1);
  });

  it("ImportBackupJson en v3 asegura el benchmark MSCI World (2001-2025) en Análisis y Watchlist si el backup no los incluía", async () => {
    const backupV3 = buildPortableBackupV3(clock, "import-v3-no-benchmark");
    const nonAnalysisBenchmarks = backupV3.data.analysisInstruments.filter(
      (i) => i.benchmarkKey !== MSCI_WORLD_BENCHMARK_KEY,
    );
    const nonAnalysisIds = new Set(nonAnalysisBenchmarks.map((i) => i.id));
    const nonWlBenchmarks = backupV3.data.watchlistInstruments
      .filter((i) => i.benchmarkKey !== MSCI_WORLD_BENCHMARK_KEY)
      .map((i) => ({
        ...i,
        benchmarkInstrumentId:
          backupV3.data.watchlistInstruments.find(
            (b) => b.id === i.benchmarkInstrumentId,
          )?.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY
            ? null
            : i.benchmarkInstrumentId,
      }));
    const nonWlIds = new Set(nonWlBenchmarks.map((i) => i.id));

    const backupWithoutMsci: BackupFileV3Dto = {
      ...backupV3,
      data: {
        ...backupV3.data,
        analysisInstruments: nonAnalysisBenchmarks,
        instrumentAnnualReturns: backupV3.data.instrumentAnnualReturns.filter(
          (r) => nonAnalysisIds.has(r.instrumentId),
        ),
        instrumentMonthlyReturns: backupV3.data.instrumentMonthlyReturns.filter(
          (r) => nonAnalysisIds.has(r.instrumentId),
        ),
        watchlistInstruments: nonWlBenchmarks,
        watchlistLinks: backupV3.data.watchlistLinks.filter((l) =>
          nonWlIds.has(l.instrumentId),
        ),
        watchlistTags: backupV3.data.watchlistTags.filter((t) =>
          nonWlIds.has(t.instrumentId),
        ),
        watchlistAnnualReturns: backupV3.data.watchlistAnnualReturns.filter((r) =>
          nonWlIds.has(r.instrumentId),
        ),
        watchlistMonthlyReturns: backupV3.data.watchlistMonthlyReturns.filter(
          (r) => nonWlIds.has(r.instrumentId),
        ),
      },
    };

    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupWithoutMsci,
    );
    expect(result.imported).toBe(true);

    // BD contiene los instrumentos importados + MSCI World auto-asegurado en Análisis y Watchlist
    const allAnalysis =
      await container.repositories.analysisInstruments.findAll(USER_A);
    expect(allAnalysis).toHaveLength(nonAnalysisBenchmarks.length + 1);
    const ensuredAnalysis = allAnalysis.find(
      (i) => i.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(ensuredAnalysis?.isBenchmark).toBe(true);

    const allWatchlist =
      await container.repositories.watchlistInstruments.findAll(USER_A);
    expect(allWatchlist).toHaveLength(nonWlBenchmarks.length + 1);
    const ensuredWl = allWatchlist.find(
      (i) => i.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(ensuredWl?.isBenchmark).toBe(true);
    if (ensuredWl) {
      const wlAnnuals =
        await container.repositories.watchlistAnnualReturns.findByInstrument(
          USER_A,
          ensuredWl.id,
        );
      expect(wlAnnuals).toHaveLength(25);
    }
  });
});
