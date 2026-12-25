/**
 * Lista temporal (burndown) de archivos previos a los techos duros Clean Code (R1).
 *
 * Techos duros ESLint (error por defecto):
 * - Prod .ts:  max-lines 500 | max-lines-per-function 120 | complexity 20 | max-depth 5 | max-params 5
 * - Prod .tsx: max-lines 500 | max-lines-per-function 220 | complexity 20 | max-depth 5 | max-params 5
 * - Tests:     max-lines 650
 *
 * REGLA ESTRICTA (AGENTS.md):
 * - PROHIBIDO añadir archivos nuevos o modificados a esta lista.
 * - Solo se permite ELIMINAR entradas conforme se refactoricen en R2–R7.
 * - Cuando quede vacía, eliminar este archivo y su bloque en eslint.config.js.
 */

export const LEGACY_CLEAN_CODE_PROD_FILES = [];

export const LEGACY_CLEAN_CODE_TEST_FILES = [
  "src/domain/services/__tests__/BackupIntegrityValidator.test.ts",
  "src/domain/services/__tests__/BucketsCalculator.test.ts",
  "src/domain/services/__tests__/GoalCalculator.test.ts",
  "src/domain/services/__tests__/PortfolioCalculator.test.ts",
  "src/infrastructure/http/__tests__/backup.routes.test.ts",
  "src/infrastructure/http/__tests__/instruments.routes.test.ts",
  "src/infrastructure/http/__tests__/transactions.routes.test.ts",
  "src/infrastructure/http/__tests__/watchlist.routes.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/backup-import.use-cases.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/database.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/execute-monthly-close.use-case.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/instruments-monthly-csv.use-cases.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/instruments.use-cases.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/market-data.use-cases.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/monthly-close-draft.use-cases.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/settings-data.use-cases.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/valuations.use-cases.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/watchlist-monthly-csv-copy.use-cases.test.ts",
  "src/infrastructure/persistence/drizzle/__tests__/watchlist.use-cases.test.ts",
  "src/ui/components/domain/historical/__tests__/YahooMarketDataDialog.test.tsx",
  "src/ui/features/monthly-close/__tests__/MonthlyClosePage.test.tsx",
  "src/ui/features/settings/__tests__/SettingsPage.test.tsx",
];

export const LEGACY_CLEAN_CODE_WARN_FILES = [
  ...LEGACY_CLEAN_CODE_PROD_FILES,
  ...LEGACY_CLEAN_CODE_TEST_FILES,
];
