import { describe, expect, it } from "vitest";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { ALL_DEFAULT_CATALOG_OPTION_SEEDS } from "@/domain/services/CatalogOptionSeed";
import {
  BackupFileSchema,
  BackupFileV8Schema,
  type BackupFileV7Dto,
  type BackupFileV8Dto,
} from "@/shared/contracts/backup.contract";

const NOW_ISO = "2026-12-29T10:00:00.000Z";
const ACC_OPT_CUSTOM = "10000000-0000-4000-8000-000000000090";
const VEH_OPT_CUSTOM = "20000000-0000-4000-8000-000000000090";
const ACCOUNT_ID = "30000000-0000-4000-8000-000000000001";
const VEHICLE_ID = "40000000-0000-4000-8000-000000000001";
const GOAL_ID = "50000000-0000-4000-8000-000000000001";
const ANALYSIS_ID = "60000000-0000-4000-8000-000000000001";
const BENCHMARK_ID = "60000000-0000-4000-8000-000000000002";
const WATCHLIST_ID = "70000000-0000-4000-8000-000000000001";

function buildSystemCatalogOptionsForV8() {
  return ALL_DEFAULT_CATALOG_OPTION_SEEDS.map((spec, index) => ({
    id: `10000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    catalogType: spec.catalogType,
    key: spec.key,
    label: spec.label,
    shortLabel: spec.shortLabel,
    sortOrder: spec.sortOrder,
    isSystem: true,
    isActive: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  }));
}

function buildValidV8Backup(): BackupFileV8Dto {
  return {
    schemaVersion: 8,
    exportedAt: NOW_ISO,
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 25,
        anomalyAlertsEnabled: true,
      },
      catalogOptions: [
        ...buildSystemCatalogOptionsForV8(),
        {
          id: ACC_OPT_CUSTOM,
          catalogType: "account_type",
          key: "fintech_wallet",
          label: "Monedero Fintech",
          shortLabel: "Fintech",
          sortOrder: 4,
          isSystem: false,
          isActive: false,
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
        {
          id: VEH_OPT_CUSTOM,
          catalogType: "vehicle_type",
          key: "crowdlending",
          label: "Crowdlending",
          shortLabel: "Crowd",
          sortOrder: 5,
          isSystem: false,
          isActive: true,
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
      accounts: [
        {
          id: ACCOUNT_ID,
          name: "Cuenta Fintech",
          institution: "Revolut",
          type: "fintech_wallet",
          initialBalanceCents: 100_000,
          startMonth: "2026-01",
          bucketKey: "safety_liquidity",
          kidRiskLevel: 0,
          archivedAt: null,
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
      monthlyFlows: [],
      vehicles: [
        {
          id: VEHICLE_ID,
          name: "Cartera Metal",
          isinOrTicker: null,
          yahooTicker: null,
          type: "fund_portfolio",
          institution: "MyInvestor",
          initialValueCents: 500_000,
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
      valuations: [],
      transactions: [],
      goals: [
        {
          id: GOAL_ID,
          year: 2026,
          name: "Objetivo alternativas",
          type: "annual_savings",
          scope: "vehicle_types",
          scopeIds: ["fund_portfolio", "crowdlending"],
          targetCents: 600_000,
          priorAccumulatedCents: 0,
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
      analysisInstruments: [
        {
          id: ANALYSIS_ID,
          name: "Plataforma Crowd",
          isinOrTicker: null,
          yahooTicker: null,
          type: "crowdlending",
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          notes: null,
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
        {
          id: BENCHMARK_ID,
          name: "MSCI World",
          isinOrTicker: null,
          yahooTicker: null,
          type: "index",
          linkedVehicleId: null,
          benchmarkKey: "msci_world_eur",
          isBenchmark: true,
          notes: null,
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
      instrumentAnnualReturns: [],
      instrumentMonthlyReturns: [],
      watchlistInstruments: [
        {
          id: WATCHLIST_ID,
          name: "Cartera Robo",
          isin: null,
          ticker: null,
          yahooTicker: null,
          morningstarId: null,
          type: "fund_portfolio",
          assetManager: "Indexa",
          terBps: 45,
          category: null,
          aumMillions: null,
          aumCurrency: null,
          dividendYieldBps: null,
          benchmarkInstrumentId: null,
          benchmarkLabel: null,
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          description: null,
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
      instrumentXraySnapshots: [],
      instrumentDividendSnapshots: [],
      stressTestAssumptions: [],
      stressTestCustomCrises: [],
    },
  };
}

describe("BackupIntegrityValidator — schemaVersion 8 y catalogOptions (Spec 22 — S2B)", () => {
  it("acepta un backup v8 válido con tipos custom, inactivos en histórico e índice protegido, y rechaza schemaVersion 9", () => {
    const valid = buildValidV8Backup();
    expect(BackupFileV8Schema.parse(valid).schemaVersion).toBe(8);
    expect(BackupFileSchema.parse(valid).schemaVersion).toBe(8);
    expect(BackupIntegrityValidator.validate(valid)).toEqual([]);

    expect(
      BackupFileSchema.safeParse({
        ...valid,
        schemaVersion: 9,
      }).success,
    ).toBe(false);
  });

  it("detecta duplicados de id, clave y etiqueta normalizada y exige >= 1 opción activa por catálogo en v8", () => {
    const dupId = structuredClone(buildValidV8Backup());
    dupId.data.catalogOptions.push({
      ...dupId.data.catalogOptions[0]!,
      key: "checking_extra",
      label: "Otra corriente",
    });
    expect(
      BackupIntegrityValidator.validate(dupId).some((e) =>
        e.includes("duplicada con id"),
      ),
    ).toBe(true);

    const dupKey = structuredClone(buildValidV8Backup());
    dupKey.data.catalogOptions.push({
      ...dupKey.data.catalogOptions[0]!,
      id: "10000000-0000-4000-8000-000000000099",
      label: "Cuenta alternativa",
    });
    expect(
      BackupIntegrityValidator.validate(dupKey).some((e) =>
        e.includes("clave duplicada"),
      ),
    ).toBe(true);

    const dupLabel = structuredClone(buildValidV8Backup());
    const fundOption = dupLabel.data.catalogOptions.find(
      (o) => o.catalogType === "vehicle_type" && o.key === "fund",
    );
    dupLabel.data.catalogOptions.push({
      ...fundOption!,
      id: "20000000-0000-4000-8000-000000000099",
      key: "fondo_dup",
      label: "  fondo de inversion ",
    });
    expect(
      BackupIntegrityValidator.validate(dupLabel).some((e) =>
        e.includes("etiqueta duplicada"),
      ),
    ).toBe(true);

    const noActiveAccount = structuredClone(buildValidV8Backup());
    for (const opt of noActiveAccount.data.catalogOptions) {
      if (opt.catalogType === "account_type") {
        opt.isActive = false;
      }
    }
    expect(
      BackupIntegrityValidator.validate(noActiveAccount).some(
        (e) => e.includes("account_type") && e.includes("activa"),
      ),
    ).toBe(true);

    const missingSystemKey = structuredClone(buildValidV8Backup());
    missingSystemKey.data.catalogOptions =
      missingSystemKey.data.catalogOptions.filter((o) => o.key !== "checking");
    expect(
      BackupIntegrityValidator.validate(missingSystemKey).some(
        (e) => e.includes("checking") && e.includes("sistema"),
      ),
    ).toBe(true);

    const noActiveVehicle = structuredClone(buildValidV8Backup());
    for (const opt of noActiveVehicle.data.catalogOptions) {
      if (opt.catalogType === "vehicle_type") {
        opt.isActive = false;
      }
    }
    expect(
      BackupIntegrityValidator.validate(noActiveVehicle).some((e) =>
        e.includes("vehicle_type") && e.includes("activa"),
      ),
    ).toBe(true);
  });

  it("rechaza tipos no definidos en catalogOptions en accounts, vehicles, goals, analysisInstruments y watchlistInstruments", () => {
    const badAccount = structuredClone(buildValidV8Backup());
    badAccount.data.accounts[0]!.type = "tipo_inexistente";
    expect(
      BackupIntegrityValidator.validate(badAccount).some((e) =>
        e.includes("tipo_inexistente"),
      ),
    ).toBe(true);

    const badVehicle = structuredClone(buildValidV8Backup());
    badVehicle.data.vehicles[0]!.type = "vehiculo_fantasma";
    expect(
      BackupIntegrityValidator.validate(badVehicle).some((e) =>
        e.includes("vehiculo_fantasma"),
      ),
    ).toBe(true);

    const badGoal = structuredClone(buildValidV8Backup());
    badGoal.data.goals[0]!.scopeIds = ["tipo_objetivo_malo"];
    expect(
      BackupIntegrityValidator.validate(badGoal).some((e) =>
        e.includes("tipo_objetivo_malo"),
      ),
    ).toBe(true);

    const badAnalysis = structuredClone(buildValidV8Backup());
    badAnalysis.data.analysisInstruments[0]!.type = "analisis_malo";
    expect(
      BackupIntegrityValidator.validate(badAnalysis).some((e) =>
        e.includes("analisis_malo"),
      ),
    ).toBe(true);

    const badWatchlist = structuredClone(buildValidV8Backup());
    badWatchlist.data.watchlistInstruments[0]!.type = "watchlist_malo";
    expect(
      BackupIntegrityValidator.validate(badWatchlist).some((e) =>
        e.includes("watchlist_malo"),
      ),
    ).toBe(true);
  });

  it("valida backups v7 contra los tipos por defecto y rechaza tipos custom desconocidos en v7", () => {
    const validV8 = buildValidV8Backup();
    const { catalogOptions: _co, ...restData } = validV8.data;
    const v7WithUnknownType: BackupFileV7Dto = {
      schemaVersion: 7,
      exportedAt: NOW_ISO,
      appVersion: "1.0.0",
      data: {
        ...restData,
        accounts: [
          {
            ...validV8.data.accounts[0]!,
            type: "fintech_wallet",
          },
        ],
        goals: [],
        analysisInstruments: [],
        watchlistInstruments: [],
      },
    };
    expect(
      BackupIntegrityValidator.validate(v7WithUnknownType).some((e) =>
        e.includes("fintech_wallet"),
      ),
    ).toBe(true);
  });
});
