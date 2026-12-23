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
    return "schemaVersion: Versión de esquema no soportada (solo se admiten schemaVersion 1, 2 o 3).";
  }
  return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
}

export function extractDataCounts(backup: BackupFileDto): DataCountsDto {
  const hasAnalysis = backup.schemaVersion === 2 || backup.schemaVersion === 3;
  const hasWatchlist = backup.schemaVersion === 3;
  return {
    accounts: backup.data.accounts.length,
    monthlyFlows: backup.data.monthlyFlows.length,
    vehicles: backup.data.vehicles.length,
    valuations: backup.data.valuations.length,
    transactions: backup.data.transactions.length,
    goals: backup.data.goals.length,
    analysisInstruments: hasAnalysis
      ? backup.data.analysisInstruments.length
      : 0,
    instrumentAnnualReturns: hasAnalysis
      ? backup.data.instrumentAnnualReturns.length
      : 0,
    instrumentMonthlyReturns: hasAnalysis
      ? backup.data.instrumentMonthlyReturns.length
      : 0,
    watchlistInstruments: hasWatchlist
      ? backup.data.watchlistInstruments.length
      : 0,
    watchlistLinks: hasWatchlist ? backup.data.watchlistLinks.length : 0,
    watchlistTags: hasWatchlist ? backup.data.watchlistTags.length : 0,
    watchlistAnnualReturns: hasWatchlist
      ? backup.data.watchlistAnnualReturns.length
      : 0,
    watchlistMonthlyReturns: hasWatchlist
      ? backup.data.watchlistMonthlyReturns.length
      : 0,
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
