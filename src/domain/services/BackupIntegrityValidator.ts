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

    if (backup.schemaVersion === 1) {
      return errors;
    }
    const analysisInstrumentIds = validateAnalysisInstrumentsSection(
      errors,
      backup.data,
      vehicleIds,
    );

    if (backup.schemaVersion === 2) {
      return errors;
    }
    const watchlistInstrumentIds = validateWatchlistSection(
      errors,
      backup.data,
      vehicleIds,
    );

    if (backup.schemaVersion === 3) {
      return errors;
    }
    validateBucketsSection(errors, backup.data);

    if (backup.schemaVersion === 4) {
      return errors;
    }
    validateV5YahooTickers(errors, backup.data);

    if (backup.schemaVersion === 5) {
      return errors;
    }
    validateEnrichmentSection(
      errors,
      backup.data,
      {
        vehicleIds,
        analysisInstrumentIds,
        watchlistInstrumentIds,
      },
      backup.schemaVersion >= 10 ? 50 : 10,
    );

    if (backup.schemaVersion === 6) {
      return errors;
    }
    validateStressTestSection(errors, backup.data, { vehicleIds });

    if (backup.schemaVersion === 7 || backup.schemaVersion === 8) {
      return errors;
    }
    validateRetirementSection(errors, backup.data);

    if (backup.schemaVersion === 9 || backup.schemaVersion === 10) {
      return errors;
    }
    validateMarketFundSheetSection(errors, backup.data);

    return errors;
  }
}
