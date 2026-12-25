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

export const LEGACY_CLEAN_CODE_PROD_FILES = [
  // Application use-cases (25)
  "src/application/use-cases/backup/ImportBackupJson.ts",
  "src/application/use-cases/buckets/GetBucketsOverview.ts",
  "src/application/use-cases/dashboard/GetDashboardSnapshot.ts",
  "src/application/use-cases/goals/CreateGoal.ts",
  "src/application/use-cases/goals/GetAnnualGoals.ts",
  "src/application/use-cases/goals/UpdateGoal.ts",
  "src/application/use-cases/instruments/ImportInstrumentCsv.ts",
  "src/application/use-cases/instruments/PreviewInstrumentCsvImport.ts",
  "src/application/use-cases/market-data/ApplyYahooHistoricalRange.ts",
  "src/application/use-cases/market-data/ApplyYahooMonthlyBatch.ts",
  "src/application/use-cases/market-data/PreviewYahooHistoricalRange.ts",
  "src/application/use-cases/market-data/PreviewYahooMonthlyBatch.ts",
  "src/application/use-cases/monthly-close/CloseEmptyMonth.ts",
  "src/application/use-cases/monthly-close/ExecuteMonthlyClose.ts",
  "src/application/use-cases/monthly-close/GetMonthlyCloseDraft.ts",
  "src/application/use-cases/monthly-close/PreviewMonthlyClose.ts",
  "src/application/use-cases/monthly-close/monthly-close-helpers.ts",
  "src/application/use-cases/transactions/RecordTransaction.ts",
  "src/application/use-cases/watchlist/CopyWatchlistToAnalysis.ts",
  "src/application/use-cases/watchlist/GetWatchlistComparison.ts",
  "src/application/use-cases/watchlist/GetWatchlistDetail.ts",
  "src/application/use-cases/watchlist/ImportWatchlistCsv.ts",
  "src/application/use-cases/watchlist/ListWatchlistInstruments.ts",
  "src/application/use-cases/watchlist/PreviewWatchlistCsvImport.ts",
  "src/application/use-cases/watchlist/UpdateWatchlistInstrument.ts",

  // Domain entities & services (11)
  "src/domain/entities/CapitalTransaction.ts",
  "src/domain/entities/Vehicle.ts",
  "src/domain/entities/WatchlistInstrument.ts",
  "src/domain/services/BackupIntegrityValidator.ts",
  "src/domain/services/BucketsCalculator.ts",
  "src/domain/services/DemoDataBuilder.ts",
  "src/domain/services/InstrumentAnalyticsCalculator.ts",
  "src/domain/services/InstrumentCsvParser.ts",
  "src/domain/services/MarketHistoryAggregator.ts",
  "src/domain/services/PortfolioCalculator.ts",
  "src/domain/services/ReturnMath.ts",

  // Infrastructure & shared (6)
  "src/infrastructure/di/container.ts",
  "src/infrastructure/http/routes/instruments.routes.ts",
  "src/infrastructure/http/routes/watchlist.routes.ts",
  "src/infrastructure/http/server.ts",
  "src/infrastructure/market-data/YahooFinanceMarketDataProvider.ts",
  "src/shared/contracts/transactions.contract.ts",

  // UI domain components (10)
  "src/ui/components/domain/TransactionDrawer.tsx",
  "src/ui/components/domain/historical/AddYearBatchDrawer.tsx",
  "src/ui/components/domain/historical/AnnualComparisonBarChart.tsx",
  "src/ui/components/domain/historical/AnnualComparisonLineChart.tsx",
  "src/ui/components/domain/historical/AnnualReturnsEditorForm.tsx",
  "src/ui/components/domain/historical/ComparisonExcelTable.tsx",
  "src/ui/components/domain/historical/CsvImportDialog.tsx",
  "src/ui/components/domain/historical/ManualReturnsDrawer.tsx",
  "src/ui/components/domain/historical/MonthlyYearChart.tsx",
  "src/ui/components/domain/historical/YahooMarketDataDialog.tsx",

  // UI features (25)
  "src/ui/features/accounts/AccountDrawer.tsx",
  "src/ui/features/accounts/AccountsCatalogTab.tsx",
  "src/ui/features/accounts/MonthlyFlowTab.tsx",
  "src/ui/features/analysis/AnalysisPage.tsx",
  "src/ui/features/analysis/InstrumentDetailPage.tsx",
  "src/ui/features/analysis/InstrumentFormDrawer.tsx",
  "src/ui/features/buckets/BucketTargetsDrawer.tsx",
  "src/ui/features/buckets/BucketsPage.tsx",
  "src/ui/features/buckets/BucketsStatusTable.tsx",
  "src/ui/features/buckets/BulkAssignBucketsDrawer.tsx",
  "src/ui/features/dashboard/DashboardPage.tsx",
  "src/ui/features/goals/GoalModal.tsx",
  "src/ui/features/goals/GoalsPage.tsx",
  "src/ui/features/monthly-close/MonthlyClosePage.tsx",
  "src/ui/features/monthly-close/Step4ReviewAndClose.tsx",
  "src/ui/features/portfolio/PortfolioPage.tsx",
  "src/ui/features/portfolio/ValuationDrawer.tsx",
  "src/ui/features/portfolio/VehicleDetailPage.tsx",
  "src/ui/features/portfolio/VehicleDrawer.tsx",
  "src/ui/features/settings/BackupCard.tsx",
  "src/ui/features/transactions/TransactionsPage.tsx",
  "src/ui/features/watchlist/CopyToAnalysisDialog.tsx",
  "src/ui/features/watchlist/WatchlistDetailPage.tsx",
  "src/ui/features/watchlist/WatchlistFormDrawer.tsx",
  "src/ui/features/watchlist/WatchlistPage.tsx",
];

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
