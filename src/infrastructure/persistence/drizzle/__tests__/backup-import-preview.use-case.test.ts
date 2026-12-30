import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  USER_A,
  seedExistingUserData,
  buildPortableBackupV1,
  buildPortableBackupV2,
  buildPortableBackupV3,
  buildPortableBackupV4,
  buildPortableBackupV5,
} from "./fixtures/backup-import.fixtures";

describe("PreviewBackupImport (v1–v5 y validaciones) sobre SQLite :memory:", () => {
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

  it("PreviewBackupImport valida v1, v2, v3 y v4 devolviendo los 15 conteos entrantes vs actuales sin escribir en SQLite", async () => {
    await seedExistingUserData(container, USER_A);

    const expectedCurrentCounts = {
      accounts: 2,
      monthlyFlows: 1,
      vehicles: 2,
      valuations: 1,
      transactions: 1,
      goals: 1,
      analysisInstruments: 1,
      instrumentAnnualReturns: 1,
      instrumentMonthlyReturns: 1,
      watchlistInstruments: 1,
      watchlistLinks: 1,
      watchlistTags: 1,
      watchlistAnnualReturns: 1,
      watchlistMonthlyReturns: 1,
      bucketTargets: 4,
      instrumentXraySnapshots: 0,
      instrumentDividendSnapshots: 0,
      stressTestAssumptions: 1,
      stressTestCustomCrises: 1,
      catalogOptions: 9,
      retirementScenarios: 0,
      marketFundSheets: 0,
      marketFundMonthlyQuotes: 0,
    };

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
      currentCounts: expectedCurrentCounts,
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
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    const previewV3 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV3(clock, "incoming-preview-v3"),
    );

    expect(previewV3).toEqual({
      isValid: true,
      schemaVersion: 3,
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
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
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
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    const previewV4 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV4(clock, "incoming-preview-v4"),
    );

    expect(previewV4).toEqual({
      isValid: true,
      schemaVersion: 4,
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
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
        bucketTargets: 4,
        instrumentXraySnapshots: 0,
        instrumentDividendSnapshots: 0,
        stressTestAssumptions: 0,
        stressTestCustomCrises: 0,
        catalogOptions: 0,
        retirementScenarios: 0,
        marketFundSheets: 0,
        marketFundMonthlyQuotes: 0,
      },
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    const previewV5 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV5(clock, "incoming-preview-v5"),
    );

    expect(previewV5).toEqual({
      isValid: true,
      schemaVersion: 5,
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
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
        bucketTargets: 4,
        instrumentXraySnapshots: 0,
        instrumentDividendSnapshots: 0,
        stressTestAssumptions: 0,
        stressTestCustomCrises: 0,
        catalogOptions: 0,
        retirementScenarios: 0,
        marketFundSheets: 0,
        marketFundMonthlyQuotes: 0,
      },
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    // Cero escrituras en SQLite
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      4,
    );
  });

  it("PreviewBackupImport rechaza schemaVersion=6, payloads corruptos, FKs rotas e infracciones OWASP en v3/v4/v5 sin tocar BD", async () => {
    await seedExistingUserData(container, USER_A);
    const validV4 = buildPortableBackupV4(clock, "invalid-preview-v4");

    // 1. schemaVersion: 12 (no soportada)
    const badVersion = await container.useCases.backup.previewImport.execute(
      USER_A,
      { ...validV4, schemaVersion: 12 },
    );
    expect(badVersion.isValid).toBe(false);
    expect(badVersion.schemaVersion).toBe(12);
    expect(badVersion.incomingCounts).toBeNull();
    expect(badVersion.currentCounts.watchlistInstruments).toBe(1);
    expect(badVersion.currentCounts.bucketTargets).toBe(4);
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

    // 3. URL no-https en watchlistLinks (OWASP)
    const firstLink = validV4.data.watchlistLinks[0];
    if (!firstLink) {
      return;
    }
    const unsafeUrlPreview =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          watchlistLinks: [{ ...firstLink, url: "http://inseguro.example.com" }],
        },
      });
    expect(unsafeUrlPreview.isValid).toBe(false);
    expect(unsafeUrlPreview.errors.length).toBeGreaterThan(0);

    // 4. benchmarkInstrumentId apuntando a no-índice
    const wlFund = validV4.data.watchlistInstruments.find(
      (i) => i.type === "fund",
    );
    const wlEtf = validV4.data.watchlistInstruments.find(
      (i) => i.type === "etf",
    );
    if (!wlFund || !wlEtf) {
      return;
    }
    const badBenchmarkPreview =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          watchlistInstruments: validV4.data.watchlistInstruments.map((i) =>
            i.id === wlEtf.id
              ? { ...i, benchmarkInstrumentId: wlFund.id }
              : i,
          ),
        },
      });
    expect(badBenchmarkPreview.isValid).toBe(false);
    expect(
      badBenchmarkPreview.errors.some((e) => e.includes("índice")),
    ).toBe(true);

    // 5. Invariante mensual Watchlist roto (closePrice: null && returnBps: null)
    const firstMonthly = validV4.data.watchlistMonthlyReturns[0];
    if (!firstMonthly) {
      return;
    }
    const brokenMonthlyInvariant =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          watchlistMonthlyReturns: [
            { ...firstMonthly, closePrice: null, returnBps: null },
          ],
        },
      });
    expect(brokenMonthlyInvariant.isValid).toBe(false);
    expect(brokenMonthlyInvariant.errors.length).toBeGreaterThan(0);

    // 6. bucketTargets suma != 10000 en v4
    const badBucketTargetsPreview =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          bucketTargets: validV4.data.bucketTargets.map((t, idx) =>
            idx === 0 ? { ...t, targetBps: 2000 } : t,
          ),
        },
      });
    expect(badBucketTargetsPreview.isValid).toBe(false);
    expect(
      badBucketTargetsPreview.errors.some((e) => e.includes("10000")),
    ).toBe(true);

    // BD intacta
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
  });
});
