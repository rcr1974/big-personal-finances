import type { Clock } from "@/domain/ports/Clock";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  BackupFileV1Dto,
  BackupFileV2Dto,
  BackupFileV3Dto,
  BackupFileV4Dto,
  BackupFileV5Dto,
} from "@/shared/contracts/backup.contract";

export const FIXED_ISO = "2026-11-15T10:00:00.000Z";

export function createTestClock(): Clock {
  return {
    now: () => new Date(FIXED_ISO),
    nowIso: () => FIXED_ISO,
    todayIso: () => "2026-11-15",
    currentYearMonth: () => YearMonth.of(2026, 11),
  };
}

export function buildValidDemoBackupV1(): BackupFileV1Dto {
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

export function buildValidDemoBackupV2(): BackupFileV2Dto {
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

export function buildValidDemoBackupV3(): BackupFileV3Dto {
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

export function buildValidDemoBackupV4(): BackupFileV4Dto {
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

export function buildValidDemoBackupV5(): BackupFileV5Dto {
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
