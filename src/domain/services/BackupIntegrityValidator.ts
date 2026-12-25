import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import {
  validateAccounts,
  validateMonthlyFlows,
} from "./backup-validation/accounts-flows.validator";
import { validateBucketsSection } from "./backup-validation/buckets.validator";
import { validateV5YahooTickers } from "./backup-validation/field-validators";
import { validateAnalysisInstrumentsSection } from "./backup-validation/instruments.validator";
import {
  validateGoals,
  validateTransactions,
  validateValuations,
  validateVehicles,
} from "./backup-validation/portfolio-goals.validator";
import { validateWatchlistSection } from "./backup-validation/watchlist.validator";

const SUPPORTED_SCHEMA_VERSIONS = new Set<number>([1, 2, 3, 4, 5]);

export class BackupIntegrityValidator {
  static validate(backup: BackupFileDto): string[] {
    const errors: string[] = [];

    if (!SUPPORTED_SCHEMA_VERSIONS.has(backup.schemaVersion)) {
      errors.push(
        `schemaVersion no soportada (${String(backup.schemaVersion)}). Solo se admiten schemaVersion 1, 2, 3, 4 o 5.`,
      );
    }

    const { data } = backup;

    const accountIds = validateAccounts(errors, data.accounts);
    const vehicleIds = validateVehicles(errors, data.vehicles);
    validateMonthlyFlows(errors, data.monthlyFlows, accountIds);
    validateValuations(errors, data.valuations, vehicleIds);
    validateTransactions(errors, data.transactions, { accountIds, vehicleIds });
    validateGoals(errors, data.goals, { accountIds, vehicleIds });

    if (
      backup.schemaVersion === 2 ||
      backup.schemaVersion === 3 ||
      backup.schemaVersion === 4 ||
      backup.schemaVersion === 5
    ) {
      validateAnalysisInstrumentsSection(errors, backup.data, vehicleIds);
    }

    if (
      backup.schemaVersion === 3 ||
      backup.schemaVersion === 4 ||
      backup.schemaVersion === 5
    ) {
      validateWatchlistSection(errors, backup.data, vehicleIds);
    }

    if (backup.schemaVersion === 4 || backup.schemaVersion === 5) {
      validateBucketsSection(errors, backup.data);
    }

    if (backup.schemaVersion === 5) {
      validateV5YahooTickers(errors, backup.data);
    }

    return errors;
  }
}
