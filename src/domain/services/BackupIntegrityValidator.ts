import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import {
  validateAccounts,
  validateMonthlyFlows,
} from "./backup-validation/accounts-flows.validator";
import { validateBucketsSection } from "./backup-validation/buckets.validator";
import {
  resolveAllowedCatalogTypes,
  validateCatalogTypeReferences,
} from "./backup-validation/catalog-options.validator";
import { validateEnrichmentSection } from "./backup-validation/enrichment.validator";
import { validateV5YahooTickers } from "./backup-validation/field-validators";
import { validateAnalysisInstrumentsSection } from "./backup-validation/instruments.validator";
import { validateMarketFundSheetSection } from "./backup-validation/market-fund-sheet.validator";
import {
  validateGoals,
  validateTransactions,
  validateValuations,
  validateVehicles,
} from "./backup-validation/portfolio-goals.validator";
import { validateRetirementSection } from "./backup-validation/retirement.validator";
import { validateStressTestSection } from "./backup-validation/stress-test.validator";
import { validateWatchlistSection } from "./backup-validation/watchlist.validator";

const SUPPORTED_SCHEMA_VERSIONS = new Set<number>([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
]);

export const MAX_BACKUP_VALIDATION_ERRORS = 100;

export function capBackupValidationErrors(
  errors: readonly string[],
  maxErrors: number = MAX_BACKUP_VALIDATION_ERRORS,
): string[] {
  if (errors.length <= maxErrors) {
    return [...errors];
  }
  return [
    ...errors.slice(0, maxErrors),
    `Se superó el límite de ${maxErrors} errores de validación (se muestran los primeros ${maxErrors}).`,
  ];
}

function hasExceededErrorCap(errors: readonly string[]): boolean {
  return errors.length > MAX_BACKUP_VALIDATION_ERRORS;
}

type BackupFileV6PlusDto = Exclude<
  BackupFileDto,
  { schemaVersion: 1 | 2 | 3 | 4 | 5 }
>;

function validateV6PlusSections(
  errors: string[],
  backup: BackupFileV6PlusDto,
  refs: {
    vehicleIds: Set<string>;
    analysisInstrumentIds: Set<string>;
    watchlistInstrumentIds: Set<string>;
  },
): void {
  validateEnrichmentSection(
    errors,
    backup.data,
    refs,
    backup.schemaVersion >= 10 ? 50 : 10,
  );
  if (backup.schemaVersion === 6 || hasExceededErrorCap(errors)) {
    return;
  }

  validateStressTestSection(errors, backup.data, {
    vehicleIds: refs.vehicleIds,
  });
  if (
    backup.schemaVersion === 7 ||
    backup.schemaVersion === 8 ||
    hasExceededErrorCap(errors)
  ) {
    return;
  }

  validateRetirementSection(errors, backup.data);
  if (
    backup.schemaVersion === 9 ||
    backup.schemaVersion === 10 ||
    hasExceededErrorCap(errors)
  ) {
    return;
  }

  validateMarketFundSheetSection(errors, backup.data);
}

export class BackupIntegrityValidator {
  static validate(backup: BackupFileDto): string[] {
    const errors: string[] = [];

    if (!SUPPORTED_SCHEMA_VERSIONS.has(backup.schemaVersion)) {
      errors.push(
        `schemaVersion no soportada (${String(backup.schemaVersion)}). Solo se admiten schemaVersion 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 o 11.`,
      );
      return errors;
    }

    const allowedCatalogTypes = resolveAllowedCatalogTypes(errors, backup);
    validateCatalogTypeReferences(errors, backup, allowedCatalogTypes);

    const { data } = backup;
    const accountIds = validateAccounts(errors, data.accounts);
    const vehicleIds = validateVehicles(errors, data.vehicles);
    validateMonthlyFlows(errors, data.monthlyFlows, accountIds);
    validateValuations(errors, data.valuations, vehicleIds);
    validateTransactions(errors, data.transactions, { accountIds, vehicleIds });
    validateGoals(errors, data.goals, { accountIds, vehicleIds });

    if (backup.schemaVersion === 1 || hasExceededErrorCap(errors)) {
      return capBackupValidationErrors(errors);
    }
    const analysisInstrumentIds = validateAnalysisInstrumentsSection(
      errors,
      backup.data,
      vehicleIds,
    );

    if (backup.schemaVersion === 2 || hasExceededErrorCap(errors)) {
      return capBackupValidationErrors(errors);
    }
    const watchlistInstrumentIds = validateWatchlistSection(
      errors,
      backup.data,
      vehicleIds,
    );

    if (backup.schemaVersion === 3 || hasExceededErrorCap(errors)) {
      return capBackupValidationErrors(errors);
    }
    validateBucketsSection(errors, backup.data);

    if (backup.schemaVersion === 4 || hasExceededErrorCap(errors)) {
      return capBackupValidationErrors(errors);
    }
    validateV5YahooTickers(errors, backup.data);

    if (backup.schemaVersion === 5 || hasExceededErrorCap(errors)) {
      return capBackupValidationErrors(errors);
    }

    validateV6PlusSections(errors, backup, {
      vehicleIds,
      analysisInstrumentIds,
      watchlistInstrumentIds,
    });

    return capBackupValidationErrors(errors);
  }
}
