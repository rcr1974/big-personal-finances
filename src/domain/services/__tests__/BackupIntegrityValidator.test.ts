import { describe, expect, it } from "vitest";
import type { Clock } from "@/domain/ports/Clock";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  BackupFileDto,
  BackupFileV1Dto,
  BackupFileV2Dto,
  BackupFileV3Dto,
  BackupFileV4Dto,
  BackupFileV5Dto,
} from "@/shared/contracts/backup.contract";

const FIXED_ISO = "2026-11-15T10:00:00.000Z";

function createTestClock(): Clock {
  return {
    now: () => new Date(FIXED_ISO),
    nowIso: () => FIXED_ISO,
    todayIso: () => "2026-11-15",
    currentYearMonth: () => YearMonth.of(2026, 11),
  };
}

function buildValidDemoBackupV1(): BackupFileV1Dto {
  const demo = DemoDataBuilder.build("test-validator-user", createTestClock());
  return {
    schemaVersion: 1,
    exportedAt: FIXED_ISO,
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: demo.settings.anomalyThresholdPct,
        anomalyAlertsEnabled: demo.settings.anomalyAlertsEnabled,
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

function buildValidDemoBackupV2(): BackupFileV2Dto {
  const v1 = buildValidDemoBackupV1();
  const linkedVehicleId = v1.data.vehicles[0]?.id ?? null;
  const benchmarkId = "11111111-1111-4111-8111-111111111111";
  const fundInstrumentId = "22222222-2222-4222-8222-222222222222";
  const etfInstrumentId = "33333333-3333-4333-8333-333333333333";

  return {
    schemaVersion: 2,
    exportedAt: FIXED_ISO,
    appVersion: "1.0.0",
    data: {
      ...v1.data,
      analysisInstruments: [
        {
          id: benchmarkId,
          name: "MSCI World (EUR, Acumulación)",
          isinOrTicker: "NDDUWI",
          type: "index",
          linkedVehicleId: null,
          benchmarkKey: "msci_world_eur",
          isBenchmark: true,
          notes: null,
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
        {
          id: fundInstrumentId,
          name: "Vanguard Global Stock Index",
          isinOrTicker: "IE00B03HD191",
          type: "fund",
          linkedVehicleId,
          benchmarkKey: null,
          isBenchmark: false,
          notes: "Vinculado a cartera",
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
        {
          id: etfInstrumentId,
          name: "iShares Core MSCI World ETF",
          isinOrTicker: "IWDA",
          type: "etf",
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          notes: null,
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
      ],
      instrumentAnnualReturns: [
        {
          id: "44444444-4444-4444-8444-444444444441",
          instrumentId: benchmarkId,
          year: 2024,
          returnBps: 2660,
          source: "system_seed",
          updatedAt: FIXED_ISO,
        },
        {
          id: "44444444-4444-4444-8444-444444444442",
          instrumentId: fundInstrumentId,
          year: 2024,
          returnBps: 2635,
          source: "manual",
          updatedAt: FIXED_ISO,
        },
      ],
      instrumentMonthlyReturns: [
        {
          id: "55555555-5555-4555-8555-555555555551",
          instrumentId: etfInstrumentId,
          yearMonth: "2025-01",
          closePrice: "105.420",
          returnBps: 312,
          source: "csv",
          updatedAt: FIXED_ISO,
        },
        {
          id: "55555555-5555-4555-8555-555555555552",
          instrumentId: etfInstrumentId,
          yearMonth: "2025-02",
          closePrice: "104.800",
          returnBps: null,
          source: "csv",
          updatedAt: FIXED_ISO,
        },
        {
          id: "55555555-5555-4555-8555-555555555553",
          instrumentId: etfInstrumentId,
          yearMonth: "2025-03",
          closePrice: null,
          returnBps: -145,
          source: "manual",
          updatedAt: FIXED_ISO,
        },
      ],
    },
  };
}

function buildValidDemoBackupV3(): BackupFileV3Dto {
  const v2 = buildValidDemoBackupV2();
  const linkedVehicleId = v2.data.vehicles[0]?.id ?? null;
  const wlMsciId = "aaaa1111-1111-4111-8111-111111111111";
  const wlSp500Id = "aaaa2222-2222-4222-8222-222222222222";
  const wlFundId = "aaaa3333-3333-4333-8333-333333333333";
  const wlEtfId = "aaaa4444-4444-4444-8444-444444444444";

  return {
    schemaVersion: 3,
    exportedAt: FIXED_ISO,
    appVersion: "1.0.0",
    data: {
      ...v2.data,
      watchlistInstruments: [
        {
          id: wlMsciId,
          name: "MSCI World (EUR, Acumulación)",
          isin: null,
          ticker: "NDDUWI",
          morningstarId: null,
          type: "index",
          assetManager: "MSCI",
          terBps: null,
          benchmarkInstrumentId: null,
          benchmarkLabel: null,
          linkedVehicleId: null,
          benchmarkKey: "msci_world_eur",
          isBenchmark: true,
          description: "Índice global",
          notes: null,
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
        {
          id: wlSp500Id,
          name: "S&P 500 (EUR, Acumulación)",
          isin: null,
          ticker: "SPXEUR",
          morningstarId: null,
          type: "index",
          assetManager: "S&P Dow Jones Indices",
          terBps: null,
          benchmarkInstrumentId: null,
          benchmarkLabel: null,
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          description: "Índice renta variable estadounidense",
          notes: null,
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
        {
          id: wlFundId,
          name: "Vanguard Global Stock Index",
          isin: "IE00B03HD191",
          ticker: "0P00000T7J",
          morningstarId: "F0GBR04SKK",
          type: "fund",
          assetManager: "Vanguard",
          terBps: 18,
          benchmarkInstrumentId: wlMsciId,
          benchmarkLabel: "MSCI World NR EUR",
          linkedVehicleId,
          benchmarkKey: null,
          isBenchmark: false,
          description: "Fondo indexado global",
          notes: "En cartera",
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
        {
          id: wlEtfId,
          name: "Vanguard S&P 500 UCITS ETF",
          isin: "IE00BFMXXD54",
          ticker: "VUAA",
          morningstarId: "0P0001I3RL",
          type: "etf",
          assetManager: "Vanguard",
          terBps: 7,
          benchmarkInstrumentId: wlSp500Id,
          benchmarkLabel: "S&P 500 NR EUR",
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          description: "ETF réplica física S&P 500",
          notes: "Seguimiento mensual",
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
      ],
      watchlistLinks: [
        {
          id: "bbbb1111-1111-4111-8111-111111111111",
          instrumentId: wlFundId,
          provider: "morningstar",
          label: "Ficha Morningstar",
          url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F0GBR04SKK",
          sortOrder: 0,
          createdAt: FIXED_ISO,
        },
        {
          id: "bbbb2222-2222-4222-8222-222222222222",
          instrumentId: wlEtfId,
          provider: "justetf",
          label: "Ficha JustETF",
          url: "https://www.justetf.com/en/etf-profile.html?isin=IE00BFMXXD54",
          sortOrder: 0,
          createdAt: FIXED_ISO,
        },
      ],
      watchlistTags: [
        {
          id: "cccc1111-1111-4111-8111-111111111111",
          instrumentId: wlFundId,
          tag: "Indexado",
          normalizedTag: "indexado",
          createdAt: FIXED_ISO,
        },
        {
          id: "cccc2222-2222-4222-8222-222222222222",
          instrumentId: wlEtfId,
          tag: "EE. UU.",
          normalizedTag: "ee. uu.",
          createdAt: FIXED_ISO,
        },
      ],
      watchlistAnnualReturns: [
        {
          id: "dddd1111-1111-4111-8111-111111111111",
          instrumentId: wlMsciId,
          year: 2024,
          returnBps: 2660,
          source: "system_seed",
          updatedAt: FIXED_ISO,
        },
        {
          id: "dddd2222-2222-4222-8222-222222222222",
          instrumentId: wlFundId,
          year: 2024,
          returnBps: 2635,
          source: "manual",
          updatedAt: FIXED_ISO,
        },
      ],
      watchlistMonthlyReturns: [
        {
          id: "eeee1111-1111-4111-8111-111111111111",
          instrumentId: wlEtfId,
          yearMonth: "2025-01",
          closePrice: "105.420",
          returnBps: 312,
          source: "csv",
          updatedAt: FIXED_ISO,
        },
        {
          id: "eeee2222-2222-4222-8222-222222222222",
          instrumentId: wlEtfId,
          yearMonth: "2025-02",
          closePrice: "104.800",
          returnBps: null,
          source: "csv",
          updatedAt: FIXED_ISO,
        },
      ],
    },
  };
}

function buildValidDemoBackupV4(): BackupFileV4Dto {
  const v3 = buildValidDemoBackupV3();
  return {
    schemaVersion: 4,
    exportedAt: FIXED_ISO,
    appVersion: "1.0.0",
    data: {
      ...v3.data,
      accounts: v3.data.accounts.map((acc, idx) => ({
        ...acc,
        bucketKey: idx === 1 ? "defensive_income" : "safety_liquidity",
        kidRiskLevel: idx === 1 ? 1 : 0,
      })),
      vehicles: v3.data.vehicles.map((veh) => ({
        ...veh,
        bucketKey:
          veh.type === "pension_plan"
            ? "alternatives_illiquid"
            : "liquid_growth",
        kidRiskLevel: veh.type === "stock" ? 6 : 4,
      })),
      bucketTargets: [
        {
          id: "ffff1111-1111-4111-8111-111111111111",
          bucketKey: "safety_liquidity",
          targetBps: 1500,
          toleranceBps: 500,
          updatedAt: FIXED_ISO,
        },
        {
          id: "ffff2222-2222-4222-8222-222222222222",
          bucketKey: "defensive_income",
          targetBps: 3500,
          toleranceBps: 500,
          updatedAt: FIXED_ISO,
        },
        {
          id: "ffff3333-3333-4333-8333-333333333333",
          bucketKey: "liquid_growth",
          targetBps: 4000,
          toleranceBps: 500,
          updatedAt: FIXED_ISO,
        },
        {
          id: "ffff4444-4444-4444-8444-444444444444",
          bucketKey: "alternatives_illiquid",
          targetBps: 1000,
          toleranceBps: 500,
          updatedAt: FIXED_ISO,
        },
      ],
    },
  };
}

function buildValidDemoBackupV5(): BackupFileV5Dto {
  const v4 = buildValidDemoBackupV4();
  return {
    schemaVersion: 5,
    exportedAt: FIXED_ISO,
    appVersion: "1.0.0",
    data: {
      ...v4.data,
      vehicles: v4.data.vehicles.map((veh) => ({
        ...veh,
        yahooTicker: veh.type === "fund" ? "0P00000RQC.F" : "IWDA.AS",
      })),
      analysisInstruments: v4.data.analysisInstruments.map((inst) => ({
        ...inst,
        yahooTicker: inst.isBenchmark ? null : "0P00000RQC.F",
      })),
      watchlistInstruments: v4.data.watchlistInstruments.map((inst) => ({
        ...inst,
        yahooTicker: inst.isBenchmark ? null : "VWCE.DE",
      })),
    },
  };
}

describe("BackupIntegrityValidator (v1, v2, v3, v4 y v5)", () => {
  it("acepta backups completos y vacíos válidos en schemaVersion 1, 2, 3, 4 y 5", () => {
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV1())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV2())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV3())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV4())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV5())).toEqual(
      [],
    );

    const emptyV1: BackupFileV1Dto = {
      schemaVersion: 1,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        settings: {
          currency: "EUR",
          anomalyThresholdPct: 25,
          anomalyAlertsEnabled: true,
        },
        accounts: [],
        monthlyFlows: [],
        vehicles: [],
        valuations: [],
        transactions: [],
        goals: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV1)).toEqual([]);

    const emptyV2: BackupFileV2Dto = {
      schemaVersion: 2,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        ...emptyV1.data,
        analysisInstruments: [],
        instrumentAnnualReturns: [],
        instrumentMonthlyReturns: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV2)).toEqual([]);

    const emptyV3: BackupFileV3Dto = {
      schemaVersion: 3,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        ...emptyV2.data,
        watchlistInstruments: [],
        watchlistLinks: [],
        watchlistTags: [],
        watchlistAnnualReturns: [],
        watchlistMonthlyReturns: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV3)).toEqual([]);

    const emptyV4: BackupFileV4Dto = {
      schemaVersion: 4,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        ...emptyV3.data,
        accounts: [],
        vehicles: [],
        bucketTargets: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV4)).toEqual([]);

    const emptyV5: BackupFileV5Dto = {
      schemaVersion: 5,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        ...emptyV4.data,
        vehicles: [],
        analysisInstruments: [],
        watchlistInstruments: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV5)).toEqual([]);
  });

  it("detecta schemaVersion distinta de 1, 2, 3, 4 y 5 en runtime y valida yahooTicker en v5", () => {
    const backup = buildValidDemoBackupV5();
    const invalidVersionBackup = {
      ...backup,
      schemaVersion: 6,
    } as unknown as BackupFileDto;

    const errors = BackupIntegrityValidator.validate(invalidVersionBackup);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.includes("schemaVersion"))).toBe(true);

    const firstVeh = backup.data.vehicles[0];
    const firstAi = backup.data.analysisInstruments[0];
    const firstWl = backup.data.watchlistInstruments[0];
    if (!firstVeh || !firstAi || !firstWl) {
      return;
    }

    const badTickersErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        vehicles: [{ ...firstVeh, yahooTicker: "https://evil.com" }],
        analysisInstruments: [{ ...firstAi, yahooTicker: "bad ticker" }],
        watchlistInstruments: [{ ...firstWl, yahooTicker: "../etc" }],
      },
    });
    expect(badTickersErrors.filter((e) => e.includes("yahooTicker"))).toHaveLength(
      3,
    );
  });

  it("detecta IDs duplicados en accounts, vehicles, monthlyFlows, valuations, transactions y goals", () => {
    const backup = buildValidDemoBackupV1();
    const firstAccount = backup.data.accounts[0];
    const firstVehicle = backup.data.vehicles[0];
    const firstFlow = backup.data.monthlyFlows[0];
    const firstVal = backup.data.valuations[0];
    const firstTx = backup.data.transactions[0];
    const firstGoal = backup.data.goals[0];

    expect(firstAccount).toBeDefined();
    expect(firstVehicle).toBeDefined();
    expect(firstFlow).toBeDefined();
    expect(firstVal).toBeDefined();
    expect(firstTx).toBeDefined();
    expect(firstGoal).toBeDefined();

    if (
      !firstAccount ||
      !firstVehicle ||
      !firstFlow ||
      !firstVal ||
      !firstTx ||
      !firstGoal
    ) {
      return;
    }

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          accounts: [...backup.data.accounts, { ...firstAccount }],
        },
      }).some((e) => e.includes(firstAccount.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          vehicles: [...backup.data.vehicles, { ...firstVehicle }],
        },
      }).some((e) => e.includes(firstVehicle.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          monthlyFlows: [
            ...backup.data.monthlyFlows,
            { ...firstFlow, yearMonth: "2025-01" },
          ],
        },
      }).some((e) => e.includes(firstFlow.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          valuations: [
            ...backup.data.valuations,
            { ...firstVal, yearMonth: "2025-01" },
          ],
        },
      }).some((e) => e.includes(firstVal.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [...backup.data.transactions, { ...firstTx }],
        },
      }).some((e) => e.includes(firstTx.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          goals: [...backup.data.goals, { ...firstGoal }],
        },
      }).some((e) => e.includes(firstGoal.id)),
    ).toBe(true);
  });

  it("detecta claves únicas compuestas duplicadas (accountId, yearMonth) en monthlyFlows y (vehicleId, yearMonth) en valuations", () => {
    const backup = buildValidDemoBackupV1();
    const firstFlow = backup.data.monthlyFlows[0];
    const firstVal = backup.data.valuations[0];
    if (!firstFlow || !firstVal) {
      return;
    }

    const flowErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        monthlyFlows: [
          ...backup.data.monthlyFlows,
          {
            ...firstFlow,
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          },
        ],
      },
    });
    expect(flowErrors.some((e) => e.includes(firstFlow.yearMonth))).toBe(true);

    const valErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        valuations: [
          ...backup.data.valuations,
          {
            ...firstVal,
            id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          },
        ],
      },
    });
    expect(valErrors.some((e) => e.includes(firstVal.yearMonth))).toBe(true);
  });

  it("detecta claves foráneas rotas en monthlyFlows, valuations, transactions y goals", () => {
    const backup = buildValidDemoBackupV1();
    const missingId = "99999999-9999-4999-8999-999999999999";

    const firstFlow = backup.data.monthlyFlows[0];
    const firstVal = backup.data.valuations[0];
    const buyTx = backup.data.transactions.find((t) => t.type === "buy");
    const sellTx = backup.data.transactions.find((t) => t.type === "sell");
    const firstGoal = backup.data.goals[0];
    if (!firstFlow || !firstVal || !buyTx || !sellTx || !firstGoal) {
      return;
    }

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          monthlyFlows: [{ ...firstFlow, accountId: missingId }],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          valuations: [{ ...firstVal, vehicleId: missingId }],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [
            { ...buyTx, sourceAccountId: missingId, targetVehicleId: missingId },
            { ...sellTx, sourceVehicleId: missingId, targetAccountId: missingId },
          ],
        },
      }).length,
    ).toBeGreaterThanOrEqual(4);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          goals: [{ ...firstGoal, scope: "accounts", scopeIds: [missingId] }],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          goals: [
            {
              ...firstGoal,
              type: "annual_savings",
              scope: "vehicles",
              scopeIds: [missingId],
            },
          ],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);
  });

  it("detecta violaciones de matriz de participantes y desajuste date/yearMonth en transactions", () => {
    const backup = buildValidDemoBackupV1();
    const account0 = backup.data.accounts[0];
    const vehicle0 = backup.data.vehicles[0];
    const buyTx = backup.data.transactions.find((t) => t.type === "buy");
    if (!account0 || !vehicle0 || !buyTx) {
      return;
    }

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [
            { ...buyTx, targetAccountId: account0.id, isFullLiquidation: true },
          ],
        },
      }).length,
    ).toBeGreaterThan(0);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [
            {
              ...buyTx,
              type: "transfer",
              sourceAccountId: account0.id,
              targetAccountId: account0.id,
              sourceVehicleId: null,
              targetVehicleId: null,
            },
          ],
        },
      }).length,
    ).toBeGreaterThan(0);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [
            { ...buyTx, date: "2026-08-10", yearMonth: "2026-09" },
          ],
        },
      }).some((e) => e.includes("yearMonth")),
    ).toBe(true);
  });

  it("detecta violaciones de matriz type × scope en goals e importes monetarios no enteros seguros", () => {
    const backup = buildValidDemoBackupV1();
    const vehicle0 = backup.data.vehicles[0];
    const firstGoal = backup.data.goals[0];
    const firstAccount = backup.data.accounts[0];
    if (!vehicle0 || !firstGoal || !firstAccount) {
      return;
    }

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          goals: [
            {
              ...firstGoal,
              type: "spending_cap",
              scope: "vehicles",
              scopeIds: [vehicle0.id],
            },
          ],
        },
      }).length,
    ).toBeGreaterThan(0);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          goals: [
            {
              ...firstGoal,
              type: "net_worth_target",
              scope: "global",
              scopeIds: [],
              priorAccumulatedCents: 100_000,
            },
          ],
        },
      }).length,
    ).toBeGreaterThan(0);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          accounts: [
            {
              ...firstAccount,
              initialBalanceCents: Number.MAX_SAFE_INTEGER + 100,
            },
            ...backup.data.accounts.slice(1),
          ],
        },
      }).length,
    ).toBeGreaterThan(0);
  });

  it("rechaza cadenas de solo espacios en name e institution de accounts y vehicles", () => {
    const backup = buildValidDemoBackupV1();
    const firstAccount = backup.data.accounts[0];
    const firstVehicle = backup.data.vehicles[0];
    if (!firstAccount || !firstVehicle) {
      return;
    }

    const blankAccountErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        accounts: [
          { ...firstAccount, name: "   ", institution: " \t " },
          ...backup.data.accounts.slice(1),
        ],
      },
    });
    expect(blankAccountErrors.some((e) => e.includes("name"))).toBe(true);
    expect(blankAccountErrors.some((e) => e.includes("institution"))).toBe(
      true,
    );

    const blankVehicleErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        vehicles: [
          { ...firstVehicle, name: "   ", institution: "   " },
          ...backup.data.vehicles.slice(1),
        ],
      },
    });
    expect(blankVehicleErrors.some((e) => e.includes("name"))).toBe(true);
    expect(blankVehicleErrors.some((e) => e.includes("institution"))).toBe(
      true,
    );
  });

  it("en v2 valida integridad referencial de linkedVehicleId, unicidad de IDs y benchmarkKey, y textos en blanco de analysisInstruments", () => {
    const backup = buildValidDemoBackupV2();
    const missingVehicleId = "99999999-9999-4999-8999-999999999999";
    const benchmark = backup.data.analysisInstruments[0];
    const fund = backup.data.analysisInstruments[1];
    if (!benchmark || !fund) {
      return;
    }

    // linkedVehicleId inexistente en vehicles
    const brokenLinkedVehicle = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, linkedVehicleId: missingVehicleId },
        ],
      },
    });
    expect(
      brokenLinkedVehicle.some((e) => e.includes(missingVehicleId)),
    ).toBe(true);

    // ID duplicado en analysisInstruments
    const duplicateInstrumentId = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          ...backup.data.analysisInstruments,
          { ...fund, benchmarkKey: null },
        ],
      },
    });
    expect(
      duplicateInstrumentId.some((e) => e.includes(fund.id)),
    ).toBe(true);

    // benchmarkKey duplicado no nulo (incluyendo espacios alrededor)
    const duplicateBenchmarkKey = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, benchmarkKey: " msci_world_eur " },
        ],
      },
    });
    expect(
      duplicateBenchmarkKey.some((e) => e.includes("msci_world_eur")),
    ).toBe(true);

    // name y benchmarkKey de solo espacios
    const blankFields = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, name: "   ", benchmarkKey: "  " },
        ],
      },
    });
    expect(blankFields.some((e) => e.includes("name"))).toBe(true);
    expect(blankFields.some((e) => e.includes("benchmarkKey"))).toBe(true);

    // linkedVehicleId duplicado entre dos analysisInstruments (viola UNIQUE(user_id, linked_vehicle_id))
    const etf = backup.data.analysisInstruments[2];
    if (etf && fund.linkedVehicleId !== null) {
      const duplicateLinkedVehicle = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            benchmark,
            fund,
            { ...etf, linkedVehicleId: fund.linkedVehicleId },
          ],
        },
      });
      expect(
        duplicateLinkedVehicle.some((e) =>
          e.includes(fund.linkedVehicleId ?? ""),
        ),
      ).toBe(true);
    }

    // Índice de referencia en analysisInstruments no puede tener linkedVehicleId
    if (fund.linkedVehicleId !== null) {
      const indexWithVehicle = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            { ...benchmark, linkedVehicleId: fund.linkedVehicleId },
            { ...fund, linkedVehicleId: null },
          ],
        },
      });
      expect(
        indexWithVehicle.some((e) => e.includes("linkedVehicleId")),
      ).toBe(true);
    }

    // Retrocompatibilidad v2: instrumento no-índice sin linkedVehicleId sigue siendo válido
    const legacyUnlinkedV2 = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, linkedVehicleId: null },
          ...backup.data.analysisInstruments.slice(2),
        ],
      },
    });
    expect(legacyUnlinkedV2).toEqual([]);
  });

  it("en v2 valida FKs de instrumentId, unicidad de ID y claves compuestas en instrumentAnnualReturns e instrumentMonthlyReturns", () => {
    const backup = buildValidDemoBackupV2();
    const missingInstrumentId = "88888888-8888-4888-8888-888888888888";
    const firstAnnual = backup.data.instrumentAnnualReturns[0];
    const firstMonthly = backup.data.instrumentMonthlyReturns[0];
    if (!firstAnnual || !firstMonthly) {
      return;
    }

    // Annual: FK instrumentId rota
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            { ...firstAnnual, instrumentId: missingInstrumentId },
          ],
        },
      }).some((e) => e.includes(missingInstrumentId)),
    ).toBe(true);

    // Annual: ID duplicado
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            ...backup.data.instrumentAnnualReturns,
            { ...firstAnnual, year: 2020 },
          ],
        },
      }).some((e) => e.includes(firstAnnual.id)),
    ).toBe(true);

    // Annual: clave compuesta (instrumentId, year) duplicada
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            ...backup.data.instrumentAnnualReturns,
            {
              ...firstAnnual,
              id: "77777777-7777-4777-8777-777777777771",
            },
          ],
        },
      }).some((e) => e.includes(String(firstAnnual.year))),
    ).toBe(true);

    // Monthly: FK instrumentId rota
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            { ...firstMonthly, instrumentId: missingInstrumentId },
          ],
        },
      }).some((e) => e.includes(missingInstrumentId)),
    ).toBe(true);

    // Monthly: ID duplicado
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            ...backup.data.instrumentMonthlyReturns,
            { ...firstMonthly, yearMonth: "2024-01" },
          ],
        },
      }).some((e) => e.includes(firstMonthly.id)),
    ).toBe(true);

    // Monthly: clave compuesta (instrumentId, yearMonth) duplicada
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            ...backup.data.instrumentMonthlyReturns,
            {
              ...firstMonthly,
              id: "77777777-7777-4777-8777-777777777772",
            },
          ],
        },
      }).some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);
  });

  it("en v2 valida el invariante mensual (closePrice !== null || returnBps !== null) y los rangos de año, returnBps y closePrice", () => {
    const backup = buildValidDemoBackupV2();
    const firstAnnual = backup.data.instrumentAnnualReturns[0];
    const firstMonthly = backup.data.instrumentMonthlyReturns[0];
    if (!firstAnnual || !firstMonthly) {
      return;
    }

    // Monthly con closePrice === null y returnBps === null
    const bothNullErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentMonthlyReturns: [
          { ...firstMonthly, closePrice: null, returnBps: null },
        ],
      },
    });
    expect(bothNullErrors.length).toBeGreaterThan(0);
    expect(
      bothNullErrors.some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);

    // Monthly con closePrice inválido ("0" o más de 6 decimales) y returnBps fuera de rango
    const invalidMonthlyValues = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentMonthlyReturns: [
          { ...firstMonthly, closePrice: "0", returnBps: -10001 },
        ],
      },
    });
    expect(invalidMonthlyValues.length).toBeGreaterThanOrEqual(2);

    // Annual con year y returnBps fuera de rango
    const invalidAnnualValues = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentAnnualReturns: [
          { ...firstAnnual, year: 1899, returnBps: 1_000_001 },
        ],
      },
    });
    expect(invalidAnnualValues.length).toBeGreaterThanOrEqual(2);

    // Coherencia isBenchmark <-> benchmarkKey
    const firstInstrument = backup.data.analysisInstruments[0];
    if (firstInstrument) {
      const mismatchedBenchmark = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            { ...firstInstrument, benchmarkKey: "msci_world_eur", isBenchmark: false },
            ...backup.data.analysisInstruments.slice(1),
          ],
        },
      });
      expect(
        mismatchedBenchmark.some((e) => e.includes("isBenchmark")),
      ).toBe(true);

      const missingKeyForBenchmark = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            { ...firstInstrument, benchmarkKey: null, isBenchmark: true },
            ...backup.data.analysisInstruments.slice(1),
          ],
        },
      });
      expect(
        missingKeyForBenchmark.some((e) => e.includes("benchmarkKey")),
      ).toBe(true);
    }
  });

  it("en v3 valida tablas de análisis + Watchlist instruments (FKs linkedVehicleId y benchmarkInstrumentId hacia índice, auto-referencia, ciclos, terBps, unicidades)", () => {
    const backup = buildValidDemoBackupV3();
    const missingId = "99999999-9999-4999-8999-999999999999";
    const wlMsci = backup.data.watchlistInstruments[0];
    const wlSp500 = backup.data.watchlistInstruments[1];
    const wlFund = backup.data.watchlistInstruments[2];
    const wlEtf = backup.data.watchlistInstruments[3];
    const vehicle0 = backup.data.vehicles[0];
    if (!wlMsci || !wlSp500 || !wlFund || !wlEtf || !vehicle0) {
      return;
    }

    // 1. También valida errores en tablas de Análisis dentro de v3
    const firstAnalysisAnnual = backup.data.instrumentAnnualReturns[0];
    if (firstAnalysisAnnual) {
      expect(
        BackupIntegrityValidator.validate({
          ...backup,
          data: {
            ...backup.data,
            instrumentAnnualReturns: [
              { ...firstAnalysisAnnual, instrumentId: missingId },
            ],
          },
        }).some((e) => e.includes(missingId)),
      ).toBe(true);
    }

    // 2. linkedVehicleId inexistente y linkedVehicleId en índice
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            { ...wlSp500, linkedVehicleId: vehicle0.id },
            { ...wlFund, linkedVehicleId: missingId },
            wlEtf,
          ],
        },
      }).length,
    ).toBeGreaterThanOrEqual(2);

    // 3. benchmarkInstrumentId inexistente, apuntando a no-índice y auto-referencia
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            wlSp500,
            { ...wlFund, benchmarkInstrumentId: missingId },
            wlEtf,
          ],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            wlSp500,
            wlFund,
            { ...wlEtf, benchmarkInstrumentId: wlFund.id },
          ],
        },
      }).some((e) => e.includes("índice")),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            { ...wlSp500, benchmarkInstrumentId: wlSp500.id },
            wlFund,
            wlEtf,
          ],
        },
      }).some((e) => e.includes("sí mismo")),
    ).toBe(true);

    // 4. Ciclo entre índices en benchmarkInstrumentId
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            { ...wlMsci, benchmarkInstrumentId: wlSp500.id },
            { ...wlSp500, benchmarkInstrumentId: wlMsci.id },
            wlFund,
            wlEtf,
          ],
        },
      }).some((e) => e.includes("ciclo")),
    ).toBe(true);

    // 5. terBps fuera de rango, name vacío y benchmarkKey duplicado
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            { ...wlSp500, benchmarkKey: "msci_world_eur" },
            { ...wlFund, name: "   ", terBps: 10_001 },
            wlEtf,
          ],
        },
      }).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it("en v3 rechaza infracciones OWASP en watchlistLinks (http://, javascript:, credenciales, >10 enlaces) y en watchlistTags (>15 tags, duplicados, normalizedTag incoherente)", () => {
    const backup = buildValidDemoBackupV3();
    const firstLink = backup.data.watchlistLinks[0];
    const firstTag = backup.data.watchlistTags[0];
    const wlFund = backup.data.watchlistInstruments[2];
    if (!firstLink || !firstTag || !wlFund) {
      return;
    }

    // 1. URLs no-https / javascript / credenciales embebidas
    for (const badUrl of [
      "http://www.morningstar.es/fondo",
      "javascript:alert(1)",
      "https://user:pass@evil.example.com/path",
      "data:text/html,<script>alert(1)</script>",
    ]) {
      const errs = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistLinks: [{ ...firstLink, url: badUrl }],
        },
      });
      expect(errs.some((e) => e.includes("https://"))).toBe(true);
    }

    // 2. Más de 10 enlaces en un mismo instrumento
    const elevenLinks = Array.from({ length: 11 }, (_, idx) => ({
      ...firstLink,
      id: `bbbb0000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
      label: `Enlace ${idx + 1}`,
      url: `https://example.com/link-${idx + 1}`,
      sortOrder: idx,
    }));
    const tooManyLinksErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        watchlistLinks: elevenLinks,
      },
    });
    expect(tooManyLinksErrors.some((e) => e.includes("10"))).toBe(true);

    // 3. Más de 15 tags en un mismo instrumento
    const sixteenTags = Array.from({ length: 16 }, (_, idx) => ({
      ...firstTag,
      id: `cccc0000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
      tag: `Etiqueta ${idx + 1}`,
      normalizedTag: `etiqueta ${idx + 1}`,
    }));
    const tooManyTagsErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        watchlistTags: sixteenTags,
      },
    });
    expect(tooManyTagsErrors.some((e) => e.includes("15"))).toBe(true);

    // 4. Tag duplicado por normalizedTag y tag con normalizedTag manipulado
    const dupTagErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        watchlistTags: [
          firstTag,
          {
            ...firstTag,
            id: "cccc9999-9999-4999-8999-999999999999",
            tag: "INDEXADO",
            normalizedTag: "indexado",
          },
        ],
      },
    });
    expect(dupTagErrors.some((e) => e.includes("indexado"))).toBe(true);

    const mismatchedTagErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        watchlistTags: [
          {
            ...firstTag,
            tag: "Quality",
            normalizedTag: "otro-valor",
          },
        ],
      },
    });
    expect(mismatchedTagErrors.some((e) => e.includes("normalizedTag"))).toBe(
      true,
    );

    // 5. FK instrumentId rota en links y tags
    const missingId = "99999999-9999-4999-8999-999999999999";
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistLinks: [{ ...firstLink, instrumentId: missingId }],
          watchlistTags: [{ ...firstTag, instrumentId: missingId }],
        },
      }).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("en v3 valida watchlistAnnualReturns y watchlistMonthlyReturns (FKs, unicidades, rangos e invariante mensual)", () => {
    const backup = buildValidDemoBackupV3();
    const missingId = "99999999-9999-4999-8999-999999999999";
    const firstAnnual = backup.data.watchlistAnnualReturns[0];
    const firstMonthly = backup.data.watchlistMonthlyReturns[0];
    if (!firstAnnual || !firstMonthly) {
      return;
    }

    // Annual: FK rota, duplicado (instrumentId, year), rangos
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistAnnualReturns: [{ ...firstAnnual, instrumentId: missingId }],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistAnnualReturns: [
            ...backup.data.watchlistAnnualReturns,
            {
              ...firstAnnual,
              id: "dddd9999-9999-4999-8999-999999999999",
            },
          ],
        },
      }).some((e) => e.includes(String(firstAnnual.year))),
    ).toBe(true);

    // Monthly: FK rota, duplicado (instrumentId, yearMonth), ambos nulos e inválidos
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistMonthlyReturns: [
            { ...firstMonthly, instrumentId: missingId },
          ],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistMonthlyReturns: [
            { ...firstMonthly, closePrice: null, returnBps: null },
          ],
        },
      }).some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistMonthlyReturns: [
            ...backup.data.watchlistMonthlyReturns,
            {
              ...firstMonthly,
              id: "eeee9999-9999-4999-8999-999999999999",
            },
          ],
        },
      }).some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);
  });

  it("en v4 valida bucketTargets (0 o 4 filas, unicidad ID/bucketKey, rangos 0..10000 y suma exacta 10000) y kidRiskLevel 0..7 en cuentas y vehículos", () => {
    const backup = buildValidDemoBackupV4();
    const firstAcc = backup.data.accounts[0];
    const firstVeh = backup.data.vehicles[0];
    const firstTarget = backup.data.bucketTargets[0];
    if (!firstAcc || !firstVeh || !firstTarget) {
      return;
    }

    // 1. bucketTargets vacío es válido (se aplican defaults en lectura)
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: { ...backup.data, bucketTargets: [] },
      }),
    ).toEqual([]);

    // 2. bucketTargets con cantidad distinta de 0 o 4 (ej. 3 filas) -> error
    const incompleteErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        bucketTargets: backup.data.bucketTargets.slice(0, 3),
      },
    });
    expect(incompleteErrors.some((e) => e.includes("bucketTargets"))).toBe(
      true,
    );

    // 3. bucketTargets con suma != 10000 -> error
    const badSumErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        bucketTargets: backup.data.bucketTargets.map((t, idx) =>
          idx === 0 ? { ...t, targetBps: 2000 } : t,
        ),
      },
    });
    expect(badSumErrors.some((e) => e.includes("10000"))).toBe(true);

    // 4. bucketTargets con bucketKey duplicado e ID duplicado -> error
    const dupBucketErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        bucketTargets: [
          firstTarget,
          { ...firstTarget, targetBps: 3500 },
          backup.data.bucketTargets[2]!,
          backup.data.bucketTargets[3]!,
        ],
      },
    });
    expect(dupBucketErrors.length).toBeGreaterThanOrEqual(2);

    // 5. kidRiskLevel fuera de 0..7 o no entero en cuenta y vehículo -> error
    const badKidErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        accounts: [
          { ...firstAcc, kidRiskLevel: 8 },
          ...backup.data.accounts.slice(1),
        ],
        vehicles: [
          { ...firstVeh, kidRiskLevel: -1 },
          ...backup.data.vehicles.slice(1),
        ],
      },
    });
    expect(badKidErrors.filter((e) => e.includes("kidRiskLevel"))).toHaveLength(
      2,
    );
  });
});
