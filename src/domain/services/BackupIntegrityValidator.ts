import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import {
  validateAccounts,
  validateMonthlyFlows,
} from "./backup-validation/accounts-flows.validator";
import { validateBucketsSection } from "./backup-validation/buckets.validator";
import { validateEnrichmentSection } from "./backup-validation/enrichment.validator";
import { validateV5YahooTickers } from "./backup-validation/field-validators";
import { validateAnalysisInstrumentsSection } from "./backup-validation/instruments.validator";
import {
  validateGoals,
  validateTransactions,
  validateValuations,
  validateVehicles,
} from "./backup-validation/portfolio-goals.validator";
import { validateWatchlistSection } from "./backup-validation/watchlist.validator";

const SUPPORTED_SCHEMA_VERSIONS = new Set<number>([1, 2, 3, 4, 5, 6]);

export class BackupIntegrityValidator {
  static validate(backup: BackupFileDto): string[] {
    const errors: string[] = [];

    if (!SUPPORTED_SCHEMA_VERSIONS.has(backup.schemaVersion)) {
      errors.push(
        `schemaVersion no soportada (${String(backup.schemaVersion)}). Solo se admiten schemaVersion 1, 2, 3, 4, 5 o 6.`,
      );
      return errors;
    }

    const { data } = backup;

    const accountIds = validateAccounts(errors, data.accounts);
    const vehicleIds = validateVehicles(errors, data.vehicles);
    validateMonthlyFlows(errors, data.monthlyFlows, accountIds);
    validateValuations(errors, data.valuations, vehicleIds);
    validateTransactions(errors, data.transactions, { accountIds, vehicleIds });
    validateGoals(errors, data.goals, { accountIds, vehicleIds });

    let analysisInstrumentIds = new Set<string>();
    if (
      backup.schemaVersion === 2 ||
      backup.schemaVersion === 3 ||
      backup.schemaVersion === 4 ||
      backup.schemaVersion === 5 ||
      backup.schemaVersion === 6
    ) {
      analysisInstrumentIds = validateAnalysisInstrumentsSection(
        errors,
        backup.data,
        vehicleIds,
      );
    }

    let watchlistInstrumentIds = new Set<string>();
    if (
      backup.schemaVersion === 3 ||
      backup.schemaVersion === 4 ||
      backup.schemaVersion === 5 ||
      backup.schemaVersion === 6
    ) {
      watchlistInstrumentIds = validateWatchlistSection(
        errors,
        backup.data,
        vehicleIds,
      );
    }

    if (
      backup.schemaVersion === 4 ||
      backup.schemaVersion === 5 ||
      backup.schemaVersion === 6
    ) {
      validateBucketsSection(errors, backup.data);
    }

    if (backup.schemaVersion === 5 || backup.schemaVersion === 6) {
      validateV5YahooTickers(errors, backup.data);
    }

    if (backup.schemaVersion === 6) {
      validateEnrichmentSection(errors, backup.data, {
        analysisInstrumentIds,
        watchlistInstrumentIds,
      });
    }

    return errors;
  }
}
