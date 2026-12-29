import { describe, expect, it } from "vitest";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import {
  BackupFileSchema,
  BackupFileV7Schema,
  type BackupFileV7Dto,
} from "@/shared/contracts/backup.contract";

const NOW_ISO = "2026-12-29T10:00:00.000Z";
const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
const ASSUMPTION_ID = "22222222-2222-4222-8222-222222222222";
const CRISIS_ID = "33333333-3333-4333-8333-333333333333";

function buildValidV7Backup(): BackupFileV7Dto {
  return {
    schemaVersion: 7,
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
      vehicles: [
        {
          id: VEHICLE_ID,
          name: "Vanguard Global Stock Index",
          isinOrTicker: "IE00B03HD191",
          yahooTicker: "0P00000RQC.F",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 1_000_000,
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
      stressTestAssumptions: [
        {
          id: ASSUMPTION_ID,
          vehicleId: VEHICLE_ID,
          mode: "manual",
          proxyKey: "equity_global_eur",
          manualSensitivityBps: 11000,
          manualCrisisShockBps: -3500,
          notes: "Estimación conservadora",
          updatedAt: NOW_ISO,
        },
      ],
      stressTestCustomCrises: [
        {
          id: CRISIS_ID,
          name: "Crisis de deuda soberana europea (2011–2012)",
          peakMonth: "2011-04",
          troughMonth: "2012-05",
          recoveryMonths: 14,
          msciWorldDrawdownBps: -1820,
          balanced6040DrawdownBps: -940,
          bondEurDrawdownBps: 310,
          cashEurDrawdownBps: 80,
          goldEurDrawdownBps: 1950,
          alternativesDrawdownBps: -1100,
          description: "Tensiones periféricas en EUR.",
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      ],
    },
  };
}

describe("BackupIntegrityValidator — schemaVersion 7 (Spec 21 — S59)", () => {
  it("acepta un backup v7 válido con 20 tablas en BackupFileV7Schema, BackupFileSchema y BackupIntegrityValidator", () => {
    const valid = buildValidV7Backup();
    expect(BackupFileV7Schema.parse(valid).schemaVersion).toBe(7);
    expect(BackupFileSchema.parse(valid).schemaVersion).toBe(7);
    expect(BackupIntegrityValidator.validate(valid)).toEqual([]);
  });

  it("detecta FK vehicleId huérfana, vehicleId duplicado y modo manual incompleto en stressTestAssumptions", () => {
    const orphan = structuredClone(buildValidV7Backup());
    orphan.data.stressTestAssumptions[0]!.vehicleId =
      "99999999-9999-4999-8999-999999999999";
    expect(
      BackupIntegrityValidator.validate(orphan).some((e) =>
        e.includes("vehículo inexistente"),
      ),
    ).toBe(true);

    const dupVehicle = structuredClone(buildValidV7Backup());
    dupVehicle.data.stressTestAssumptions.push({
      ...dupVehicle.data.stressTestAssumptions[0]!,
      id: "44444444-4444-4444-8444-444444444444",
    });
    expect(
      BackupIntegrityValidator.validate(dupVehicle).some((e) =>
        e.includes("duplicado"),
      ),
    ).toBe(true);

    const dupId = structuredClone(buildValidV7Backup());
    dupId.data.stressTestAssumptions.push({
      ...dupId.data.stressTestAssumptions[0]!,
      vehicleId: "11111111-1111-4111-8111-111111111112",
    });
    expect(
      BackupIntegrityValidator.validate(dupId).some((e) =>
        e.includes("duplicado con id"),
      ),
    ).toBe(true);

    const brokenProxy = structuredClone(buildValidV7Backup());
    brokenProxy.data.stressTestAssumptions[0]!.mode = "proxy";
    brokenProxy.data.stressTestAssumptions[0]!.proxyKey = null;
    expect(
      BackupIntegrityValidator.validate(brokenProxy).some((e) =>
        e.includes("proxy de categoría es obligatorio"),
      ),
    ).toBe(true);

    const brokenManual = structuredClone(buildValidV7Backup());
    brokenManual.data.stressTestAssumptions[0]!.manualCrisisShockBps = null;
    expect(BackupIntegrityValidator.validate(brokenManual).length).toBeGreaterThan(
      0,
    );
  });

  it("detecta crisis personalizada con id duplicado, fechas invertidas o msciWorldDrawdownBps >= 0 y rechaza schemaVersion 8", () => {
    const dupId = structuredClone(buildValidV7Backup());
    dupId.data.stressTestCustomCrises.push({
      ...dupId.data.stressTestCustomCrises[0]!,
    });
    expect(
      BackupIntegrityValidator.validate(dupId).some((e) =>
        e.includes("duplicada"),
      ),
    ).toBe(true);

    const inverted = structuredClone(buildValidV7Backup());
    inverted.data.stressTestCustomCrises[0]!.peakMonth = "2022-09";
    inverted.data.stressTestCustomCrises[0]!.troughMonth = "2022-01";
    expect(BackupIntegrityValidator.validate(inverted).length).toBeGreaterThan(
      0,
    );

    const positiveMsci = structuredClone(buildValidV7Backup());
    positiveMsci.data.stressTestCustomCrises[0]!.msciWorldDrawdownBps = 0;
    expect(
      BackupIntegrityValidator.validate(positiveMsci).length,
    ).toBeGreaterThan(0);

    expect(
      BackupFileSchema.safeParse({
        ...buildValidV7Backup(),
        schemaVersion: 8,
      }).success,
    ).toBe(false);
  });
});
