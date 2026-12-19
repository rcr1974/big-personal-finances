import { describe, expect, it } from "vitest";
import {
  BackupFileSchema,
  ImportBackupResponseSchema,
  PreviewBackupImportResponseSchema,
} from "@/shared/contracts/backup.contract";
import {
  AppSettingsDtoSchema,
  LoadDemoDataResponseSchema,
  ResetAppDataResponseSchema,
  UpdateSettingsInputSchema,
} from "@/shared/contracts/settings.contract";

describe("Contratos Zod de Ajustes y Backup S22", () => {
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

    it("valida respuestas de LoadDemoData y ResetAppData", () => {
      const demo = LoadDemoDataResponseSchema.parse({
        loaded: true,
        counts: {
          accounts: 3,
          monthlyFlows: 18,
          vehicles: 4,
          valuations: 24,
          transactions: 7,
          goals: 3,
        },
      });
      expect(demo.loaded).toBe(true);

      const reset = ResetAppDataResponseSchema.parse({ reset: true });
      expect(reset.reset).toBe(true);
    });
  });

  describe("BackupFileSchema", () => {
    it("acepta un backup v1 completo válido y rechaza schemaVersion distinto de 1", () => {
      const validPayload = {
        schemaVersion: 1,
        exportedAt: "2026-11-15T10:00:00.000Z",
        appVersion: "1.0.0",
        data: {
          settings: {
            currency: "EUR",
            anomalyThresholdPct: 25,
            anomalyAlertsEnabled: true,
          },
          accounts: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              name: "Cuenta Nómina",
              institution: "BBVA",
              type: "checking",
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
              type: "fund",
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
              type: "buy",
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
              type: "annual_savings",
              scope: "global",
              scopeIds: [],
              targetCents: 1_500_000,
              priorAccumulatedCents: 0,
              createdAt: "2026-11-15T10:00:00.000Z",
              updatedAt: "2026-11-15T10:00:00.000Z",
            },
          ],
        },
      };

      expect(BackupFileSchema.safeParse(validPayload).success).toBe(true);
      expect(
        BackupFileSchema.safeParse({ ...validPayload, schemaVersion: 2 })
          .success,
      ).toBe(false);
    });
  });

  describe("PreviewBackupImportResponseSchema e ImportBackupResponseSchema (S23)", () => {
    it("valida respuestas válidas e inválidas de PreviewBackupImport", () => {
      const validPreview = PreviewBackupImportResponseSchema.parse({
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
        },
        currentCounts: {
          accounts: 1,
          monthlyFlows: 2,
          vehicles: 1,
          valuations: 1,
          transactions: 0,
          goals: 0,
        },
        errors: [],
      });
      expect(validPreview.isValid).toBe(true);

      const invalidPreview = PreviewBackupImportResponseSchema.parse({
        isValid: false,
        schemaVersion: 2,
        exportedAt: null,
        incomingCounts: null,
        currentCounts: {
          accounts: 0,
          monthlyFlows: 0,
          vehicles: 0,
          valuations: 0,
          transactions: 0,
          goals: 0,
        },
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
          currentCounts: {
            accounts: 0,
            monthlyFlows: 0,
            vehicles: 0,
            valuations: 0,
            transactions: 0,
            goals: 0,
          },
          errors: [],
        }).success,
      ).toBe(false);
    });

    it("valida ImportBackupResponseSchema y exige imported: true", () => {
      const imported = ImportBackupResponseSchema.parse({
        imported: true,
        counts: {
          accounts: 3,
          monthlyFlows: 18,
          vehicles: 4,
          valuations: 24,
          transactions: 8,
          goals: 3,
        },
      });
      expect(imported.imported).toBe(true);

      expect(
        ImportBackupResponseSchema.safeParse({
          imported: false,
          counts: {
            accounts: 0,
            monthlyFlows: 0,
            vehicles: 0,
            valuations: 0,
            transactions: 0,
            goals: 0,
          },
        }).success,
      ).toBe(false);
    });
  });
});
