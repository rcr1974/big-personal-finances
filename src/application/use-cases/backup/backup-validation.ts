import type { ZodIssue } from "zod";
import {
  BackupIntegrityValidator,
  MAX_BACKUP_VALIDATION_ERRORS,
  capBackupValidationErrors,
} from "@/domain/services/BackupIntegrityValidator";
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
    return "schemaVersion: Versión de esquema no soportada (solo se admiten schemaVersion 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 o 11).";
  }
  return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
}

const ZERO_DATA_COUNTS: DataCountsDto = {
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

type BackupFileV6PlusDto = Exclude<
  BackupFileDto,
  { schemaVersion: 1 | 2 | 3 | 4 | 5 }
>;

function extractV6PlusCounts(
  backup: BackupFileV6PlusDto,
): Partial<DataCountsDto> {
  const enrichmentCounts: Partial<DataCountsDto> = {
    instrumentXraySnapshots: backup.data.instrumentXraySnapshots.length,
    instrumentDividendSnapshots: backup.data.instrumentDividendSnapshots.length,
  };
  if (backup.schemaVersion === 6) {
    return enrichmentCounts;
  }

  const stressCounts: Partial<DataCountsDto> = {
    ...enrichmentCounts,
    stressTestAssumptions: backup.data.stressTestAssumptions.length,
    stressTestCustomCrises: backup.data.stressTestCustomCrises.length,
  };
  if (backup.schemaVersion === 7) {
    return stressCounts;
  }

  const catalogCounts: Partial<DataCountsDto> = {
    ...stressCounts,
    catalogOptions: backup.data.catalogOptions.length,
  };
  if (backup.schemaVersion === 8) {
    return catalogCounts;
  }

  const retirementCounts: Partial<DataCountsDto> = {
    ...catalogCounts,
    retirementScenarios: backup.data.retirementScenarios.length,
  };
  if (backup.schemaVersion === 9 || backup.schemaVersion === 10) {
    return retirementCounts;
  }

  return {
    ...retirementCounts,
    marketFundSheets: backup.data.marketFundSheets.length,
    marketFundMonthlyQuotes: backup.data.marketFundMonthlyQuotes.length,
  };
}

export function extractDataCounts(backup: BackupFileDto): DataCountsDto {
  const baseCounts: DataCountsDto = {
    ...ZERO_DATA_COUNTS,
    accounts: backup.data.accounts.length,
    monthlyFlows: backup.data.monthlyFlows.length,
    vehicles: backup.data.vehicles.length,
    valuations: backup.data.valuations.length,
    transactions: backup.data.transactions.length,
    goals: backup.data.goals.length,
  };
  if (backup.schemaVersion === 1) {
    return baseCounts;
  }

  const withAnalysis: DataCountsDto = {
    ...baseCounts,
    analysisInstruments: backup.data.analysisInstruments.length,
    instrumentAnnualReturns: backup.data.instrumentAnnualReturns.length,
    instrumentMonthlyReturns: backup.data.instrumentMonthlyReturns.length,
  };
  if (backup.schemaVersion === 2) {
    return withAnalysis;
  }

  const withWatchlist: DataCountsDto = {
    ...withAnalysis,
    watchlistInstruments: backup.data.watchlistInstruments.length,
    watchlistLinks: backup.data.watchlistLinks.length,
    watchlistTags: backup.data.watchlistTags.length,
    watchlistAnnualReturns: backup.data.watchlistAnnualReturns.length,
    watchlistMonthlyReturns: backup.data.watchlistMonthlyReturns.length,
  };
  if (backup.schemaVersion === 3) {
    return withWatchlist;
  }

  const withBuckets: DataCountsDto = {
    ...withWatchlist,
    bucketTargets: backup.data.bucketTargets.length,
  };
  if (backup.schemaVersion === 4 || backup.schemaVersion === 5) {
    return withBuckets;
  }

  return {
    ...withBuckets,
    ...extractV6PlusCounts(backup),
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

    const issues = parsed.error.issues;
    const formattedErrors = issues
      .slice(0, MAX_BACKUP_VALIDATION_ERRORS)
      .map(formatZodIssue);
    if (issues.length > MAX_BACKUP_VALIDATION_ERRORS) {
      formattedErrors.push(
        `Se omitieron ${issues.length - MAX_BACKUP_VALIDATION_ERRORS} errores adicionales (se muestran los primeros ${MAX_BACKUP_VALIDATION_ERRORS}).`,
      );
    }

    return {
      ok: false,
      schemaVersion,
      exportedAt,
      incomingCounts: null,
      errors:
        formattedErrors.length > 0
          ? formattedErrors
          : ["El archivo no tiene una estructura de copia de seguridad válida."],
    };
  }

  const counts = extractDataCounts(parsed.data);
  const integrityErrors = capBackupValidationErrors(
    BackupIntegrityValidator.validate(parsed.data),
  );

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
