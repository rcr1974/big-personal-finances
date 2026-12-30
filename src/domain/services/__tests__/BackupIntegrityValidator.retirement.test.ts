import { describe, expect, it } from "vitest";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { ALL_DEFAULT_CATALOG_OPTION_SEEDS } from "@/domain/services/CatalogOptionSeed";
import {
  BackupFileSchema,
  BackupFileV9Schema,
  type BackupFileV9Dto,
} from "@/shared/contracts/backup.contract";

const NOW_ISO = "2026-04-19T10:00:00.000Z";
const SCENARIO_ID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SCENARIO_ID_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const EVENT_ID_1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function buildDefaultCatalogBackupItems() {
  return ALL_DEFAULT_CATALOG_OPTION_SEEDS.map((seed, idx) => ({
    id: `10000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
    catalogType: seed.catalogType,
    key: seed.key,
    label: seed.label,
    shortLabel: seed.shortLabel,
    sortOrder: seed.sortOrder,
    isSystem: true,
    isActive: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  }));
}

function buildValidV9Backup(): BackupFileV9Dto {
  return {
    schemaVersion: 9,
    exportedAt: NOW_ISO,
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 25,
        anomalyAlertsEnabled: true,
      },
      catalogOptions: buildDefaultCatalogBackupItems(),
      accounts: [],
      monthlyFlows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      goals: [],
      analysisInstruments: [],
      instrumentAnnualReturns: [],
      instrumentMonthlyReturns: [],
      watchlistInstruments: [],
      watchlistLinks: [],
      watchlistTags: [],
      watchlistAnnualReturns: [],
      watchlistMonthlyReturns: [],
      bucketTargets: [],
      instrumentXraySnapshots: [],
      instrumentDividendSnapshots: [],
      stressTestAssumptions: [],
      stressTestCustomCrises: [],
      retirementScenarios: [
        {
          id: SCENARIO_ID_A,
          name: "Retiro 58 con convenio",
          isDefault: true,
          currentAge: 45,
          targetRetirementAge: 58,
          horizonAge: 92,
          initialLiquidCapitalCents: null,
          includeIlliquidAssets: false,
          monthlyContributionCents: 120_000,
          monthlyRetirementExpenseCents: 240_000,
          publicPensionMonthlyNetCents: 195_650,
          publicPensionStartAge: 65,
          marketProfile: "base",
          customRealReturnBps: null,
          withdrawalTaxRateBps: 1900,
          referenceInflationBps: 200,
          events: [
            {
              id: EVENT_ID_1,
              name: "Convenio Especial SS",
              kind: "expense",
              frequency: "monthly",
              templateKey: "ss_special_agreement",
              amountCents: 45_000,
              startAge: 60,
              endAge: 65,
              isInflationIndexed: true,
            },
          ],
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
        {
          id: SCENARIO_ID_B,
          name: "Retiro 58 sin convenio",
          isDefault: false,
          currentAge: 45,
          targetRetirementAge: 58,
          horizonAge: 92,
          initialLiquidCapitalCents: 18_500_000,
          includeIlliquidAssets: true,
          monthlyContributionCents: 120_000,
          monthlyRetirementExpenseCents: 240_000,
          publicPensionMonthlyNetCents: 165_000,
          publicPensionStartAge: 65,
          marketProfile: "custom",
          customRealReturnBps: 325,
          withdrawalTaxRateBps: 1900,
          referenceInflationBps: 200,
          events: [],
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
    },
  };
}

describe("BackupIntegrityValidator — Retirement v9", () => {
  it("acepta un backup v9 válido en BackupFileV9Schema, BackupFileSchema y BackupIntegrityValidator", () => {
    const valid = buildValidV9Backup();
    expect(BackupFileV9Schema.parse(valid).schemaVersion).toBe(9);
    expect(BackupFileSchema.parse(valid).schemaVersion).toBe(9);
    expect(BackupIntegrityValidator.validate(valid)).toEqual([]);
  });

  it("rechaza escenarios de jubilación con id duplicado", () => {
    const duplicate = buildValidV9Backup();
    duplicate.data.retirementScenarios[1]!.id = SCENARIO_ID_A;

    const errors = BackupIntegrityValidator.validate(duplicate);
    expect(errors.some((e) => e.includes("duplicado"))).toBe(true);
  });

  it("rechaza más de un escenario marcado como predeterminado (isDefault: true)", () => {
    const twoDefaults = buildValidV9Backup();
    twoDefaults.data.retirementScenarios[1]!.isDefault = true;

    const errors = BackupIntegrityValidator.validate(twoDefaults);
    expect(errors.some((e) => e.includes("predeterminado"))).toBe(true);
  });

  it("rechaza invariantes de dominio inválidos en escenarios v9 (edades, customRealReturnBps, eventos)", () => {
    const badAges = buildValidV9Backup();
    badAges.data.retirementScenarios[0]!.targetRetirementAge = 92;
    badAges.data.retirementScenarios[0]!.horizonAge = 92;
    expect(BackupIntegrityValidator.validate(badAges).length).toBeGreaterThan(0);

    const missingCustomReturn = buildValidV9Backup();
    missingCustomReturn.data.retirementScenarios[1]!.customRealReturnBps = null;
    expect(
      BackupIntegrityValidator.validate(missingCustomReturn).length,
    ).toBeGreaterThan(0);

    const badEvent = buildValidV9Backup();
    badEvent.data.retirementScenarios[0]!.events[0]!.endAge = 59;
    expect(
      BackupIntegrityValidator.validate(badEvent).length,
    ).toBeGreaterThan(0);
  });
});
