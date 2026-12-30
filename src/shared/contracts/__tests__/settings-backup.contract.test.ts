import { describe, expect, it } from "vitest";
import {
  BackupFileSchema,
  BackupFileV2Schema,
  BackupFileV3Schema,
  BackupFileV4Schema,
  BackupFileV5Schema,
  ImportBackupResponseSchema,
  PreviewBackupImportResponseSchema,
} from "@/shared/contracts/backup.contract";
import {
  AppSettingsDtoSchema,
  LoadDemoDataResponseSchema,
  ResetAppDataResponseSchema,
  UpdateSettingsInputSchema,
} from "@/shared/contracts/settings.contract";

const ZERO_COUNTS = {
  accounts: 0,
  monthlyFlows: 0,
  vehicles: 0,
  valuations: 0,
  transactions: 0,
  goals: 0,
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
};

const SAMPLE_DEMO_COUNTS = {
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
};

describe("Contratos Zod de Ajustes y Backup (v1, v2, v3 y v4 — S39)", () => {
  describe("AppSettingsDtoSchema y UpdateSettingsInputSchema", () => {
    it("acepta preferencias válidas y rechaza umbral fuera del rango 5..100 o decimal", () => {
      const dto = AppSettingsDtoSchema.parse({
        currency: "EUR",
        anomalyThresholdPct: 25,
        anomalyAlertsEnabled: true,
        lastBackupAt: null,
        updatedAt: "2026-11-15T10:00:00.000Z",
      });
      expect(dto.currency).toBe("EUR");

      expect(
        UpdateSettingsInputSchema.safeParse({ anomalyThresholdPct: 5 }).success,
      ).toBe(true);
      expect(
        UpdateSettingsInputSchema.safeParse({ anomalyThresholdPct: 100 })
          .success,
      ).toBe(true);
      expect(
        UpdateSettingsInputSchema.safeParse({ anomalyAlertsEnabled: false })
          .success,
      ).toBe(true);

      expect(
        UpdateSettingsInputSchema.safeParse({ anomalyThresholdPct: 4 }).success,
      ).toBe(false);
      expect(
        UpdateSettingsInputSchema.safeParse({ anomalyThresholdPct: 101 })
          .success,
      ).toBe(false);
      expect(
        UpdateSettingsInputSchema.safeParse({ anomalyThresholdPct: 25.5 })
          .success,
      ).toBe(false);
      expect(UpdateSettingsInputSchema.safeParse({}).success).toBe(false);
    });

    it("valida respuestas de LoadDemoData (15 contadores) y ResetAppData", () => {
      const demo = LoadDemoDataResponseSchema.parse({
        loaded: true,
        counts: SAMPLE_DEMO_COUNTS,
      });
      expect(demo.loaded).toBe(true);
      expect(demo.counts.watchlistInstruments).toBe(5);
      expect(demo.counts.watchlistMonthlyReturns).toBe(33);
      expect(demo.counts.bucketTargets).toBe(4);

      // Falta bucketTargets en counts -> inválido
      const { bucketTargets: _bt, ...legacyCounts } = SAMPLE_DEMO_COUNTS;
      expect(
        LoadDemoDataResponseSchema.safeParse({
          loaded: true,
          counts: legacyCounts,
        }).success,
      ).toBe(false);

      const reset = ResetAppDataResponseSchema.parse({ reset: true });
      expect(reset.reset).toBe(true);
    });
  });

  describe("BackupFileSchema (unión discriminada v1 | v2 | v3 | v4)", () => {
    it("acepta backups válidos v1, v2, v3 y v4, rechaza v2/v3/v4 incompletos, KID inválido, URLs no-https y schemaVersion 5", () => {
      const validV1Payload = {
        schemaVersion: 1 as const,
        exportedAt: "2026-11-15T10:00:00.000Z",
        appVersion: "1.0.0",
        data: {
          settings: {
            currency: "EUR" as const,
            anomalyThresholdPct: 25,
            anomalyAlertsEnabled: true,
          },
          accounts: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              name: "Cuenta Nómina",
              institution: "BBVA",
              type: "checking" as const,
              initialBalanceCents: 450_000,
              startMonth: "2026-06",
              archivedAt: null,
              createdAt: "2026-11-15T10:00:00.000Z",
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          monthlyFlows: [
            {
              id: "22222222-2222-4222-8222-222222222222",
              accountId: "11111111-1111-4111-8111-111111111111",
              yearMonth: "2026-06",
              incomeCents: 300_000,
              expenseCents: 180_000,
              adjustmentCents: 0,
              isClosed: true,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          vehicles: [
            {
              id: "33333333-3333-4333-8333-333333333333",
              name: "Vanguard Global",
              isinOrTicker: "IE00B03HD191",
              type: "fund" as const,
              institution: "MyInvestor",
              initialValueCents: 1_000_000,
              startMonth: "2026-06",
              infoUnits: "100.5000",
              infoUnitPriceCents: 10_000,
              infoUpdatedAt: "2026-11-15T10:00:00.000Z",
              archivedAt: null,
              createdAt: "2026-11-15T10:00:00.000Z",
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          valuations: [
            {
              id: "44444444-4444-4444-8444-444444444444",
              vehicleId: "33333333-3333-4333-8333-333333333333",
              yearMonth: "2026-06",
              totalValueCents: 1_050_000,
              infoUnits: "100.5000",
              infoUnitPriceCents: 10_448,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          transactions: [
            {
              id: "55555555-5555-4555-8555-555555555555",
              date: "2026-06-15",
              yearMonth: "2026-06",
              type: "buy" as const,
              sourceAccountId: "11111111-1111-4111-8111-111111111111",
              targetAccountId: null,
              sourceVehicleId: null,
              targetVehicleId: "33333333-3333-4333-8333-333333333333",
              amountCents: 50_000,
              isFullLiquidation: false,
              notes: "Aportación mensual",
              createdAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          goals: [
            {
              id: "66666666-6666-4666-8666-666666666666",
              year: 2026,
              name: "Ahorro anual",
              type: "annual_savings" as const,
              scope: "global" as const,
              scopeIds: [],
              targetCents: 1_500_000,
              priorAccumulatedCents: 0,
              createdAt: "2026-11-15T10:00:00.000Z",
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
        },
      };

      const validV2Payload = {
        ...validV1Payload,
        schemaVersion: 2 as const,
        data: {
          ...validV1Payload.data,
          analysisInstruments: [
            {
              id: "77777777-7777-4777-8777-777777777777",
              name: "MSCI World (EUR, Acumulación)",
              isinOrTicker: "NDDUWI",
              type: "index" as const,
              linkedVehicleId: null,
              benchmarkKey: "msci_world_eur",
              isBenchmark: true,
              notes: null,
              createdAt: "2026-11-15T10:00:00.000Z",
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          instrumentAnnualReturns: [
            {
              id: "88888888-8888-4888-8888-888888888888",
              instrumentId: "77777777-7777-4777-8777-777777777777",
              year: 2024,
              returnBps: 2660,
              source: "system_seed" as const,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          instrumentMonthlyReturns: [
            {
              id: "99999999-9999-4999-8999-999999999999",
              instrumentId: "77777777-7777-4777-8777-777777777777",
              yearMonth: "2025-01",
              closePrice: "105.420",
              returnBps: 312,
              source: "csv" as const,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
        },
      };

      const validV3Payload = {
        ...validV2Payload,
        schemaVersion: 3 as const,
        data: {
          ...validV2Payload.data,
          watchlistInstruments: [
            {
              id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
              name: "MSCI World (EUR, Acumulación)",
              isin: null,
              ticker: "NDDUWI",
              morningstarId: null,
              type: "index" as const,
              assetManager: "MSCI",
              terBps: null,
              benchmarkInstrumentId: null,
              benchmarkLabel: null,
              linkedVehicleId: null,
              benchmarkKey: "msci_world_eur",
              isBenchmark: true,
              description: "Índice global desarrollado",
              notes: null,
              createdAt: "2026-11-15T10:00:00.000Z",
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          watchlistLinks: [
            {
              id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
              instrumentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
              provider: "morningstar" as const,
              label: "Ficha Morningstar",
              url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F0GBR04SKK",
              sortOrder: 0,
              createdAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          watchlistTags: [
            {
              id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
              instrumentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
              tag: "Indexado",
              normalizedTag: "indexado",
              createdAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          watchlistAnnualReturns: [
            {
              id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd1",
              instrumentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
              year: 2024,
              returnBps: 2660,
              source: "system_seed" as const,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
          watchlistMonthlyReturns: [
            {
              id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1",
              instrumentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
              yearMonth: "2025-01",
              closePrice: "105.420",
              returnBps: 312,
              source: "csv" as const,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
        },
      };

      const validV4Payload = {
        ...validV3Payload,
        schemaVersion: 4 as const,
        data: {
          ...validV3Payload.data,
          accounts: validV3Payload.data.accounts.map((acc) => ({
            ...acc,
            bucketKey: "safety_liquidity" as const,
            kidRiskLevel: 0,
          })),
          vehicles: validV3Payload.data.vehicles.map((veh) => ({
            ...veh,
            bucketKey: "liquid_growth" as const,
            kidRiskLevel: 4,
          })),
          bucketTargets: [
            {
              id: "ffffffff-ffff-4fff-8fff-fffffffffff1",
              bucketKey: "safety_liquidity" as const,
              targetBps: 1500,
              toleranceBps: 500,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
            {
              id: "ffffffff-ffff-4fff-8fff-fffffffffff2",
              bucketKey: "defensive_income" as const,
              targetBps: 3500,
              toleranceBps: 500,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
            {
              id: "ffffffff-ffff-4fff-8fff-fffffffffff3",
              bucketKey: "liquid_growth" as const,
              targetBps: 4000,
              toleranceBps: 500,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
            {
              id: "ffffffff-ffff-4fff-8fff-fffffffffff4",
              bucketKey: "alternatives_illiquid" as const,
              targetBps: 1000,
              toleranceBps: 500,
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
        },
      };

      const validV5Payload = {
        ...validV4Payload,
        schemaVersion: 5 as const,
        data: {
          ...validV4Payload.data,
          vehicles: validV4Payload.data.vehicles.map((veh) => ({
            ...veh,
            yahooTicker: "VWCE.DE",
          })),
          analysisInstruments: validV4Payload.data.analysisInstruments.map(
            (inst) => ({
              ...inst,
              yahooTicker: inst.isBenchmark ? null : "VWCE.DE",
            }),
          ),
          instrumentMonthlyReturns:
            validV4Payload.data.instrumentMonthlyReturns.map((row) => ({
              ...row,
              source: "yahoo_finance" as const,
            })),
          watchlistInstruments: validV4Payload.data.watchlistInstruments.map(
            (inst) => ({
              ...inst,
              yahooTicker: inst.isBenchmark ? null : "0P00000RQC.F",
            }),
          ),
        },
      };

      expect(BackupFileSchema.safeParse(validV1Payload).success).toBe(true);
      expect(BackupFileSchema.safeParse(validV2Payload).success).toBe(true);
      expect(BackupFileV2Schema.safeParse(validV2Payload).success).toBe(true);
      expect(BackupFileSchema.safeParse(validV3Payload).success).toBe(true);
      expect(BackupFileV3Schema.safeParse(validV3Payload).success).toBe(true);
      expect(BackupFileSchema.safeParse(validV4Payload).success).toBe(true);
      expect(BackupFileV4Schema.safeParse(validV4Payload).success).toBe(true);
      expect(BackupFileSchema.safeParse(validV5Payload).success).toBe(true);
      expect(BackupFileV5Schema.safeParse(validV5Payload).success).toBe(true);

      // v5 sin yahooTicker es inválido
      expect(
        BackupFileSchema.safeParse({ ...validV4Payload, schemaVersion: 5 })
          .success,
      ).toBe(false);

      // v5 con yahooTicker malicioso (anti-SSRF) es inválido
      expect(
        BackupFileV5Schema.safeParse({
          ...validV5Payload,
          data: {
            ...validV5Payload.data,
            vehicles: [
              {
                ...validV5Payload.data.vehicles[0],
                yahooTicker: "../evil",
              },
            ],
          },
        }).success,
      ).toBe(false);

      // v2 sin tablas de análisis es inválido
      expect(
        BackupFileSchema.safeParse({ ...validV1Payload, schemaVersion: 2 })
          .success,
      ).toBe(false);

      // v3 sin tablas de watchlist es inválido
      expect(
        BackupFileSchema.safeParse({ ...validV2Payload, schemaVersion: 3 })
          .success,
      ).toBe(false);

      // v4 sin bucketTargets o sin bucketKey/kidRiskLevel es inválido
      expect(
        BackupFileSchema.safeParse({ ...validV3Payload, schemaVersion: 4 })
          .success,
      ).toBe(false);

      // v4 con kidRiskLevel fuera de 0..7 es inválido
      expect(
        BackupFileV4Schema.safeParse({
          ...validV4Payload,
          data: {
            ...validV4Payload.data,
            vehicles: [
              {
                ...validV4Payload.data.vehicles[0],
                kidRiskLevel: 8,
              },
            ],
          },
        }).success,
      ).toBe(false);

      // v3 con URL insegura (http:// o javascript:) en watchlistLinks es inválido
      expect(
        BackupFileV3Schema.safeParse({
          ...validV3Payload,
          data: {
            ...validV3Payload.data,
            watchlistLinks: [
              {
                ...validV3Payload.data.watchlistLinks[0],
                url: "http://inseguro.example.com",
              },
            ],
          },
        }).success,
      ).toBe(false);

      expect(
        BackupFileV3Schema.safeParse({
          ...validV3Payload,
          data: {
            ...validV3Payload.data,
            watchlistLinks: [
              {
                ...validV3Payload.data.watchlistLinks[0],
                url: "javascript:alert(1)",
              },
            ],
          },
        }).success,
      ).toBe(false);

      // schemaVersion 6 no soportada
      expect(
        BackupFileSchema.safeParse({ ...validV5Payload, schemaVersion: 6 })
          .success,
      ).toBe(false);
    });
  });

  describe("PreviewBackupImportResponseSchema e ImportBackupResponseSchema", () => {
    it("valida respuestas válidas e inválidas de PreviewBackupImport", () => {
      const validPreview = PreviewBackupImportResponseSchema.parse({
        isValid: true,
        schemaVersion: 4,
        exportedAt: "2026-11-15T10:00:00.000Z",
        incomingCounts: SAMPLE_DEMO_COUNTS,
        currentCounts: {
          ...ZERO_COUNTS,
          accounts: 1,
          monthlyFlows: 2,
          vehicles: 1,
          valuations: 1,
          analysisInstruments: 1,
          instrumentAnnualReturns: 25,
          watchlistInstruments: 1,
          watchlistAnnualReturns: 25,
          bucketTargets: 4,
        },
        errors: [],
      });
      expect(validPreview.isValid).toBe(true);

      const invalidPreview = PreviewBackupImportResponseSchema.parse({
        isValid: false,
        schemaVersion: 5,
        exportedAt: null,
        incomingCounts: null,
        currentCounts: ZERO_COUNTS,
        errors: ["schemaVersion: Versión no soportada"],
      });
      expect(invalidPreview.isValid).toBe(false);
      expect(invalidPreview.incomingCounts).toBeNull();

      expect(
        PreviewBackupImportResponseSchema.safeParse({
          isValid: true,
          schemaVersion: 1.5,
          exportedAt: null,
          incomingCounts: null,
          currentCounts: ZERO_COUNTS,
          errors: [],
        }).success,
      ).toBe(false);
    });

    it("valida ImportBackupResponseSchema y exige imported: true", () => {
      const imported = ImportBackupResponseSchema.parse({
        imported: true,
        counts: SAMPLE_DEMO_COUNTS,
      });
      expect(imported.imported).toBe(true);

      expect(
        ImportBackupResponseSchema.safeParse({
          imported: false,
          counts: ZERO_COUNTS,
        }).success,
      ).toBe(false);
    });
  });
});
