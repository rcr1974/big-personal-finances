import { describe, expect, it } from "vitest";
import { validateBackupPayload } from "@/application/use-cases/backup/backup-validation";
import {
  BackupIntegrityValidator,
  MAX_BACKUP_VALIDATION_ERRORS,
} from "@/domain/services/BackupIntegrityValidator";
import type { BackupFileV1Dto } from "@/shared/contracts/backup.contract";

function buildEmptyV1Backup(): BackupFileV1Dto {
  return {
    schemaVersion: 1,
    exportedAt: "2026-11-15T10:00:00.000Z",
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
}

describe("Límite de errores de validación de backups (SEC-06)", () => {
  it("acota el array de errores de integridad a MAX_BACKUP_VALIDATION_ERRORS + 1 mensaje resumen", () => {
    const backup = buildEmptyV1Backup();
    const brokenFlows = Array.from({ length: 160 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      accountId: "99999999-9999-4999-8999-999999999999",
      yearMonth: "2026-01",
      incomeCents: 100_00,
      expenseCents: 50_00,
      adjustmentCents: 0,
      isClosed: true,
      updatedAt: "2026-11-15T10:00:00.000Z",
    }));

    const corruptBackup: BackupFileV1Dto = {
      ...backup,
      data: {
        ...backup.data,
        monthlyFlows: brokenFlows,
      },
    };

    const domainErrors = BackupIntegrityValidator.validate(corruptBackup);
    expect(domainErrors).toHaveLength(MAX_BACKUP_VALIDATION_ERRORS + 1);
    expect(domainErrors.at(-1)).toMatch(/límite|adicionales/i);

    const appValidation = validateBackupPayload(corruptBackup);
    expect(appValidation.ok).toBe(false);
    if (!appValidation.ok) {
      expect(appValidation.errors).toHaveLength(
        MAX_BACKUP_VALIDATION_ERRORS + 1,
      );
      expect(appValidation.errors.at(-1)).toMatch(/límite|adicionales/i);
    }
  });

  it("acota los errores de esquema Zod en validateBackupPayload cuando llegan cientos de entradas inválidas", () => {
    const base = buildEmptyV1Backup();
    const invalidAccounts = Array.from({ length: 150 }, () => ({
      id: "no-es-uuid",
      name: "",
    }));

    const result = validateBackupPayload({
      ...base,
      data: {
        ...base.data,
        accounts: invalidAccounts,
      },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toHaveLength(MAX_BACKUP_VALIDATION_ERRORS + 1);
      expect(result.errors.at(-1)).toMatch(/límite|adicionales/i);
    }
  });
});
