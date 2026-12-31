import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import { createInstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { BackupFileV11Schema } from "@/shared/contracts/backup.contract";

const USER_A = "user-v6-a";
const USER_B = "user-v6-b";
const NOW_ISO = "2026-11-15T10:00:00.000Z";

describe("Backup v6, PreviewBackupImport, ImportBackupJson v1-v6 y ResetAppData (Spec 19 — S49)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock(NOW_ISO);
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("ExportBackupJson exporta schemaVersion=7 con snapshots X-Ray/dividendos, metadatos Watchlist +4 y Test de Estrés, y round-trip en ImportBackupJson + PreviewBackupImport + ResetAppData", async () => {
    // Sembrar datos en USER_A y USER_B
    await container.useCases.settings.loadDemoData.execute(USER_A);
    await container.useCases.settings.loadDemoData.execute(USER_B);

    const analysisA = (
      await container.repositories.analysisInstruments.findAll(USER_A)
    ).find((i) => !i.isBenchmark)!;
    const watchlistA = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Vanguard FTSE All-World",
        type: "etf",
        yahooTicker: "VWCE.DE",
        assetManager: "Vanguard",
        category: "Renta Variable Global",
        aumMillions: 29450,
        aumCurrency: "EUR",
        dividendYieldBps: 165,
        terBps: 22,
      },
    );

    const xraySnap = createInstrumentXRaySnapshot({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_A,
      scope: "analysis",
      analysisInstrumentId: analysisA.id,
      watchlistInstrumentId: null,
      yahooTicker: "IWDA.AS",
      coverageStatus: "full",
      stockBps: 9850,
      bondBps: 0,
      cashBps: 150,
      otherBps: 0,
      peHundredths: 2145,
      pbHundredths: 320,
      peCategoryHundredths: 2010,
      pbCategoryHundredths: 295,
      topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 425 }],
      sectorWeights: [{ sector: "technology", weightBps: 2450 }],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    const divSnap = createInstrumentDividendSnapshot({
      id: "22222222-2222-4222-8222-222222222222",
      userId: USER_A,
      scope: "watchlist",
      analysisInstrumentId: null,
      watchlistInstrumentId: watchlistA.id,
      yahooTicker: "VWCE.DE",
      currency: "EUR",
      fromDate: "2020-01-01",
      toDate: "2026-11-15",
      dividends: [{ date: "2025-06-18", amount: "0.582" }],
      splits: [
        { date: "2022-06-06", numerator: 2, denominator: 1, splitRatio: "2:1" },
      ],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });

    await container.repositories.instrumentXraySnapshots.upsert(
      USER_A,
      xraySnap,
    );
    await container.repositories.instrumentDividendSnapshots.upsert(
      USER_A,
      divSnap,
    );

    // Exportar backup v10
    const exported = await container.useCases.backup.exportJson.execute(USER_A);
    const parsedV9 = BackupFileV11Schema.parse(exported);
    expect(parsedV9.schemaVersion).toBe(11);
    expect(parsedV9.data.instrumentXraySnapshots).toHaveLength(7);
    expect(parsedV9.data.instrumentDividendSnapshots).toHaveLength(3);
    const exportedWl = parsedV9.data.watchlistInstruments.find(
      (item) => item.id === watchlistA.id,
    );
    expect(exportedWl?.category).toBe("Renta Variable Global");
    expect(exportedWl?.aumMillions).toBe(29450);
    expect(exportedWl?.aumCurrency).toBe("EUR");
    expect(exportedWl?.dividendYieldBps).toBe(165);
    expect(JSON.stringify(parsedV9)).not.toContain('"userId"');

    // ResetAppData limpia snapshots de USER_A sin violar FKs ni tocar USER_B
    await container.useCases.settings.resetAppData.execute(USER_A);
    expect(
      await container.repositories.instrumentXraySnapshots.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.instrumentDividendSnapshots.countByUser(
        USER_A,
      ),
    ).toBe(0);
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(3);

    // PreviewBackupImport sobre el JSON v9
    const preview = await container.useCases.backup.previewImport.execute(
      USER_A,
      parsedV9,
    );
    expect(preview.isValid).toBe(true);
    expect(preview.schemaVersion).toBe(11);
    expect(preview.incomingCounts?.instrumentXraySnapshots).toBe(7);
    expect(preview.incomingCounts?.instrumentDividendSnapshots).toBe(3);
    expect(preview.currentCounts.instrumentXraySnapshots).toBe(0);

    // ImportBackupJson restaura snapshots y campos Watchlist +4 en USER_A
    const imported = await container.useCases.backup.importJson.execute(
      USER_A,
      parsedV9,
    );
    expect(imported.counts.instrumentXraySnapshots).toBe(7);
    expect(imported.counts.instrumentDividendSnapshots).toBe(3);

    const restoredXray =
      await container.repositories.instrumentXraySnapshots.findByScopeAndInstrumentId(
        USER_A,
        "analysis",
        analysisA.id,
      );
    expect(restoredXray?.topHoldings[0]?.symbol).toBe("AAPL");

    const restoredDiv =
      await container.repositories.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        USER_A,
        "watchlist",
        watchlistA.id,
      );
    expect(restoredDiv?.dividends[0]?.amount).toBe("0.582");

    const restoredWl = await container.repositories.watchlistInstruments.findById(
      USER_A,
      watchlistA.id,
    );
    expect(restoredWl?.category).toBe("Renta Variable Global");
    expect(restoredWl?.aumMillions).toBe(29450);

    // Importar un backup v5 limpia snapshots previos e hidrata +4 columnas Watchlist a null
    const backupV5 = {
      schemaVersion: 5,
      exportedAt: parsedV9.exportedAt,
      appVersion: parsedV9.appVersion,
      data: {
        settings: parsedV9.data.settings,
        accounts: parsedV9.data.accounts,
        monthlyFlows: parsedV9.data.monthlyFlows,
        vehicles: parsedV9.data.vehicles,
        valuations: parsedV9.data.valuations,
        transactions: parsedV9.data.transactions,
        goals: parsedV9.data.goals,
        analysisInstruments: parsedV9.data.analysisInstruments,
        instrumentAnnualReturns: parsedV9.data.instrumentAnnualReturns,
        instrumentMonthlyReturns: parsedV9.data.instrumentMonthlyReturns,
        watchlistInstruments: parsedV9.data.watchlistInstruments.map(
          ({
            category: _c,
            aumMillions: _a,
            aumCurrency: _ac,
            dividendYieldBps: _d,
            ...rest
          }) => rest,
        ),
        watchlistLinks: parsedV9.data.watchlistLinks,
        watchlistTags: parsedV9.data.watchlistTags,
        watchlistAnnualReturns: parsedV9.data.watchlistAnnualReturns,
        watchlistMonthlyReturns: parsedV9.data.watchlistMonthlyReturns,
        bucketTargets: parsedV9.data.bucketTargets,
      },
    };
    const importedV5 = await container.useCases.backup.importJson.execute(
      USER_A,
      backupV5,
    );
    expect(importedV5.counts.instrumentXraySnapshots).toBe(0);
    expect(importedV5.counts.instrumentDividendSnapshots).toBe(0);
    expect(
      await container.repositories.instrumentXraySnapshots.countByUser(USER_A),
    ).toBe(0);
    const wlAfterV5 = await container.repositories.watchlistInstruments.findById(
      USER_A,
      watchlistA.id,
    );
    expect(wlAfterV5?.category).toBeNull();
    expect(wlAfterV5?.aumMillions).toBeNull();
  });
});
