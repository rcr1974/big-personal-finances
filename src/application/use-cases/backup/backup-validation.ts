import type { ZodIssue } from "zod";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import {
  BackupFileSchema,
  type BackupFileDto,
} from "@/shared/contracts/backup.contract";
import type { DataCountsDto } from "@/shared/contracts/settings.contract";

export type BackupValidationResult =
  | {
      readonly ok: true;
      readonly backup: BackupFileDto;
      readonly counts: DataCountsDto;
    }
  | {
      readonly ok: false;
      readonly schemaVersion: number | null;
      readonly exportedAt: string | null;
      readonly incomingCounts: DataCountsDto | null;
      readonly errors: string[];
    };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatZodIssue(issue: ZodIssue): string {
  const path = issue.path.join(".");
  if (path === "schemaVersion") {
    return "schemaVersion: Versión de esquema no soportada (solo se admiten schemaVersion 1, 2, 3, 4, 5, 6, 7 u 8).";
  }
  return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
}

const ZERO_STRESS_TEST_COUNTS = {
  stressTestAssumptions: 0,
  stressTestCustomCrises: 0,
  catalogOptions: 0,
} as const;

export function extractDataCounts(backup: BackupFileDto): DataCountsDto {
  const baseCounts = {
    accounts: backup.data.accounts.length,
    monthlyFlows: backup.data.monthlyFlows.length,
    vehicles: backup.data.vehicles.length,
    valuations: backup.data.valuations.length,
    transactions: backup.data.transactions.length,
    goals: backup.data.goals.length,
  };

  if (backup.schemaVersion === 1) {
    return {
      ...baseCounts,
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
      ...ZERO_STRESS_TEST_COUNTS,
    };
  }

  const analysisCounts = {
    analysisInstruments: backup.data.analysisInstruments.length,
    instrumentAnnualReturns: backup.data.instrumentAnnualReturns.length,
    instrumentMonthlyReturns: backup.data.instrumentMonthlyReturns.length,
  };

  if (backup.schemaVersion === 2) {
    return {
      ...baseCounts,
      ...analysisCounts,
      watchlistInstruments: 0,
      watchlistLinks: 0,
      watchlistTags: 0,
      watchlistAnnualReturns: 0,
      watchlistMonthlyReturns: 0,
      bucketTargets: 0,
      instrumentXraySnapshots: 0,
      instrumentDividendSnapshots: 0,
      ...ZERO_STRESS_TEST_COUNTS,
    };
  }

  const watchlistCounts = {
    watchlistInstruments: backup.data.watchlistInstruments.length,
    watchlistLinks: backup.data.watchlistLinks.length,
    watchlistTags: backup.data.watchlistTags.length,
    watchlistAnnualReturns: backup.data.watchlistAnnualReturns.length,
    watchlistMonthlyReturns: backup.data.watchlistMonthlyReturns.length,
  };

  if (backup.schemaVersion === 3) {
    return {
      ...baseCounts,
      ...analysisCounts,
      ...watchlistCounts,
      bucketTargets: 0,
      instrumentXraySnapshots: 0,
      instrumentDividendSnapshots: 0,
      ...ZERO_STRESS_TEST_COUNTS,
    };
  }

  if (backup.schemaVersion === 4 || backup.schemaVersion === 5) {
    return {
      ...baseCounts,
      ...analysisCounts,
      ...watchlistCounts,
      bucketTargets: backup.data.bucketTargets.length,
      instrumentXraySnapshots: 0,
      instrumentDividendSnapshots: 0,
      ...ZERO_STRESS_TEST_COUNTS,
    };
  }

  if (backup.schemaVersion === 6) {
    return {
      ...baseCounts,
      ...analysisCounts,
      ...watchlistCounts,
      bucketTargets: backup.data.bucketTargets.length,
      instrumentXraySnapshots: backup.data.instrumentXraySnapshots.length,
      instrumentDividendSnapshots:
        backup.data.instrumentDividendSnapshots.length,
      ...ZERO_STRESS_TEST_COUNTS,
    };
  }

  if (backup.schemaVersion === 7) {
    return {
      ...baseCounts,
      ...analysisCounts,
      ...watchlistCounts,
      bucketTargets: backup.data.bucketTargets.length,
      instrumentXraySnapshots: backup.data.instrumentXraySnapshots.length,
      instrumentDividendSnapshots:
        backup.data.instrumentDividendSnapshots.length,
      stressTestAssumptions: backup.data.stressTestAssumptions.length,
      stressTestCustomCrises: backup.data.stressTestCustomCrises.length,
      catalogOptions: 0,
    };
  }

  return {
    ...baseCounts,
    ...analysisCounts,
    ...watchlistCounts,
    bucketTargets: backup.data.bucketTargets.length,
    instrumentXraySnapshots: backup.data.instrumentXraySnapshots.length,
    instrumentDividendSnapshots: backup.data.instrumentDividendSnapshots.length,
    stressTestAssumptions: backup.data.stressTestAssumptions.length,
    stressTestCustomCrises: backup.data.stressTestCustomCrises.length,
    catalogOptions: backup.data.catalogOptions.length,
  };
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  const parsed = BackupFileSchema.safeParse(raw);

  if (!parsed.success) {
    let schemaVersion: number | null = null;
    let exportedAt: string | null = null;

    if (isPlainObject(raw)) {
      const rawVersion = raw.schemaVersion;
      if (
        typeof rawVersion === "number" &&
        Number.isSafeInteger(rawVersion)
      ) {
        schemaVersion = rawVersion;
      }
      if (typeof raw.exportedAt === "string") {
        exportedAt = raw.exportedAt;
      }
    }

    const errors = parsed.error.issues.map(formatZodIssue);
    return {
      ok: false,
      schemaVersion,
      exportedAt,
      incomingCounts: null,
      errors:
        errors.length > 0
          ? errors
          : ["El archivo no tiene una estructura de copia de seguridad válida."],
    };
  }

  const counts = extractDataCounts(parsed.data);
  const integrityErrors = BackupIntegrityValidator.validate(parsed.data);

  if (integrityErrors.length > 0) {
    return {
      ok: false,
      schemaVersion: parsed.data.schemaVersion,
      exportedAt: parsed.data.exportedAt,
      incomingCounts: counts,
      errors: integrityErrors,
    };
  }

  return {
    ok: true,
    backup: parsed.data,
    counts,
  };
}
