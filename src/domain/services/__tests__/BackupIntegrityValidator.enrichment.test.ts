import { describe, expect, it } from "vitest";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { buildDefaultCatalogOptions } from "@/domain/services/CatalogOptionSeed";
import type {
  BackupFileV10Dto,
  BackupFileV6Dto,
} from "@/shared/contracts/backup.contract";

const INST_ANALYSIS_ID = "11111111-1111-4111-8111-111111111111";
const INST_WATCHLIST_ID = "22222222-2222-4222-8222-222222222222";
const XRAY_ID_1 = "33333333-3333-4333-8333-333333333333";
const XRAY_ID_2 = "44444444-4444-4444-8444-444444444444";
const DIV_ID_1 = "55555555-5555-4555-8555-555555555555";
const NOW_ISO = "2026-11-15T10:00:00.000Z";

function buildValidV6Backup(): BackupFileV6Dto {
  return {
    schemaVersion: 6,
    exportedAt: NOW_ISO,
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
      analysisInstruments: [
        {
          id: INST_ANALYSIS_ID,
          name: "VWCE Análisis",
          isinOrTicker: "IE00BK5BQT80",
          yahooTicker: "VWCE.DE",
          type: "etf",
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          notes: null,
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
      instrumentAnnualReturns: [],
      instrumentMonthlyReturns: [],
      watchlistInstruments: [
        {
          id: INST_WATCHLIST_ID,
          name: "Vanguard FTSE All-World",
          isin: "IE00BK5BQT80",
          ticker: "VWCE",
          yahooTicker: "VWCE.DE",
          morningstarId: null,
          type: "etf",
          assetManager: "Vanguard",
          category: "Renta Variable Global",
          aumMillions: 29450,
          aumCurrency: "EUR",
          dividendYieldBps: 165,
          terBps: 22,
          benchmarkInstrumentId: null,
          benchmarkLabel: null,
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          description: "ETF global",
          notes: null,
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
      watchlistLinks: [],
      watchlistTags: [],
      watchlistAnnualReturns: [],
      watchlistMonthlyReturns: [],
      bucketTargets: [],
      instrumentXraySnapshots: [
        {
          id: XRAY_ID_1,
          scope: "analysis",
          analysisInstrumentId: INST_ANALYSIS_ID,
          watchlistInstrumentId: null,
          yahooTicker: "VWCE.DE",
          coverageStatus: "full",
          stockBps: 9840,
          bondBps: 0,
          cashBps: 120,
          otherBps: 40,
          peHundredths: 2145,
          pbHundredths: 320,
          peCategoryHundredths: 2010,
          pbCategoryHundredths: 295,
          topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 425 }],
          sectorWeights: [{ sector: "technology", weightBps: 2450 }],
          fetchedAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
      instrumentDividendSnapshots: [
        {
          id: DIV_ID_1,
          scope: "watchlist",
          analysisInstrumentId: null,
          watchlistInstrumentId: INST_WATCHLIST_ID,
          yahooTicker: "VWCE.DE",
          currency: "EUR",
          fromDate: "2020-01-01",
          toDate: "2026-11-15",
          dividends: [{ date: "2025-06-18", amount: "0.582" }],
          splits: [],
          fetchedAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
    },
  };
}

describe("BackupIntegrityValidator — schemaVersion 6 (Spec 19 — S49)", () => {
  it("acepta un backup v6 válido con snapshots X-Ray, dividendos y metadatos Watchlist v6", () => {
    const errors = BackupIntegrityValidator.validate(buildValidV6Backup());
    expect(errors).toEqual([]);
  });

  it("rechaza violaciones de FK XOR, referencias huérfanas y duplicados por instrumento en snapshots", () => {
    const broken = buildValidV6Backup();
    broken.data.instrumentXraySnapshots.push({
      ...broken.data.instrumentXraySnapshots[0]!,
      id: XRAY_ID_2,
    });
    const dupErrors = BackupIntegrityValidator.validate(broken);
    expect(dupErrors.some((e) => e.includes("duplicado"))).toBe(true);

    const xorBroken = buildValidV6Backup();
    xorBroken.data.instrumentXraySnapshots[0]!.watchlistInstrumentId =
      INST_WATCHLIST_ID;
    const xorErrors = BackupIntegrityValidator.validate(xorBroken);
    expect(xorErrors.some((e) => e.includes("watchlistInstrumentId"))).toBe(
      true,
    );

    const orphanBroken = buildValidV6Backup();
    orphanBroken.data.instrumentDividendSnapshots[0]!.watchlistInstrumentId =
      "99999999-9999-4999-8999-999999999999";
    const orphanErrors = BackupIntegrityValidator.validate(orphanBroken);
    expect(orphanErrors.some((e) => e.includes("inexistente"))).toBe(true);
  });

  it("rechaza rangos de fecha invertidos en dividendSnapshots y sectores duplicados en xraySnapshots", () => {
    const invalidDates = buildValidV6Backup();
    invalidDates.data.instrumentDividendSnapshots[0]!.fromDate = "2026-12-01";
    invalidDates.data.instrumentDividendSnapshots[0]!.toDate = "2026-01-01";
    const dateErrors = BackupIntegrityValidator.validate(invalidDates);
    expect(dateErrors.some((e) => e.includes("fromDate"))).toBe(true);

    const dupSectors = buildValidV6Backup();
    dupSectors.data.instrumentXraySnapshots[0]!.sectorWeights.push({
      sector: "technology",
      weightBps: 1000,
    });
    const sectorErrors = BackupIntegrityValidator.validate(dupSectors);
    expect(sectorErrors.some((e) => e.includes("sector"))).toBe(true);
  });

  it("valida schemaVersion 10: acepta scope='vehicle' 100% manual con hasta 50 holdings y rechaza FK vehicleId inexistente o XOR roto", () => {
    const vehicleId = "66666666-6666-4666-8666-666666666666";
    const baseV6 = buildValidV6Backup();
    const defaultCatalogs = buildDefaultCatalogOptions("local-user", NOW_ISO).map(
      ({ userId: _u, normalizedLabel: _n, ...rest }) => rest,
    );

    const validV10: BackupFileV10Dto = {
      schemaVersion: 10,
      exportedAt: NOW_ISO,
      appVersion: "1.0.0",
      data: {
        ...baseV6.data,
        vehicles: [
          {
            id: vehicleId,
            name: "Fondo UCITS Manual",
            isinOrTicker: null,
            yahooTicker: null,
            type: "fund",
            institution: "MyInvestor",
            initialValueCents: 100_000,
            startMonth: "2026-01",
            infoUnits: null,
            infoUnitPriceCents: null,
            infoUpdatedAt: null,
            bucketKey: "liquid_growth",
            kidRiskLevel: 4,
            archivedAt: null,
            createdAt: NOW_ISO,
            updatedAt: NOW_ISO,
          },
        ],
        stressTestAssumptions: [],
        stressTestCustomCrises: [],
        catalogOptions: defaultCatalogs,
        retirementScenarios: [],
        instrumentXraySnapshots: [
          {
            id: XRAY_ID_1,
            scope: "vehicle",
            vehicleId,
            analysisInstrumentId: null,
            watchlistInstrumentId: null,
            yahooTicker: null,
            coverageStatus: "full",
            stockBps: 9800,
            bondBps: 0,
            cashBps: 200,
            otherBps: 0,
            assetAllocationSource: "manual",
            peHundredths: null,
            pbHundredths: null,
            peCategoryHundredths: null,
            pbCategoryHundredths: null,
            topHoldings: Array.from({ length: 50 }, (_, idx) => ({
              symbol: `S${idx + 1}`,
              name: `Holding ${idx + 1}`,
              weightBps: 100,
              source: "manual",
              yahooWeightBps: null,
            })),
            sectorWeights: [{ sector: "technology", weightBps: 2500 }],
            sectorWeightsSource: "manual",
            fetchedAt: null,
            updatedAt: NOW_ISO,
          },
        ],
      },
    };

    expect(BackupIntegrityValidator.validate(validV10)).toEqual([]);

    const orphanVehicle: BackupFileV10Dto = {
      ...validV10,
      data: {
        ...validV10.data,
        instrumentXraySnapshots: [
          {
            ...validV10.data.instrumentXraySnapshots[0]!,
            vehicleId: "99999999-9999-4999-8999-999999999999",
          },
        ],
      },
    };
    expect(
      BackupIntegrityValidator.validate(orphanVehicle).some((e) =>
        e.includes("vehículo inexistente"),
      ),
    ).toBe(true);

    const xorVehicleBroken: BackupFileV10Dto = {
      ...validV10,
      data: {
        ...validV10.data,
        instrumentXraySnapshots: [
          {
            ...validV10.data.instrumentXraySnapshots[0]!,
            analysisInstrumentId: INST_ANALYSIS_ID,
          },
        ],
      },
    };
    expect(
      BackupIntegrityValidator.validate(xorVehicleBroken).some((e) =>
        e.includes("analysisInstrumentId"),
      ),
    ).toBe(true);
  });
});
