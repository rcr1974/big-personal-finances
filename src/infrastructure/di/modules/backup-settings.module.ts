import {
  ImportBackupJsonUseCase,
  PreviewBackupImportUseCase,
} from "@/application/use-cases/backup";
import {
  CreateCatalogOptionUseCase,
  DeleteCatalogOptionUseCase,
  ExportBackupJsonUseCase,
  GetSettingsUseCase,
  ListCatalogOptionsUseCase,
  LoadDemoDataUseCase,
  ResetAppDataUseCase,
  UpdateCatalogOptionUseCase,
  UpdateSettingsUseCase,
} from "@/application/use-cases/settings";
import type { Clock } from "@/domain/ports/Clock";
import type { TransactionalRepositories } from "@/domain/ports/UnitOfWork";
import { APP_VERSION } from "@/infrastructure/http/routes/health.routes";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import {
  createTransactionalRepositories,
  type AppRepositories,
} from "./repositories.module";

export interface SettingsUseCases {
  readonly get: GetSettingsUseCase;
  readonly update: UpdateSettingsUseCase;
  readonly loadDemoData: LoadDemoDataUseCase;
  readonly resetAppData: ResetAppDataUseCase;
  readonly listCatalogOptions: ListCatalogOptionsUseCase;
  readonly createCatalogOption: CreateCatalogOptionUseCase;
  readonly updateCatalogOption: UpdateCatalogOptionUseCase;
  readonly deleteCatalogOption: DeleteCatalogOptionUseCase;
}

export interface BackupUseCases {
  readonly exportJson: ExportBackupJsonUseCase;
  readonly previewImport: PreviewBackupImportUseCase;
  readonly importJson: ImportBackupJsonUseCase;
}

export interface BackupSettingsModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly repos: AppRepositories;
}

export function createBackupSettingsModule(deps: BackupSettingsModuleDeps): {
  readonly settings: SettingsUseCases;
  readonly backup: BackupUseCases;
} {
  const { db, clock, repos } = deps;
  const settingsUnitOfWork = new DrizzleUnitOfWork<TransactionalRepositories>(
    db,
    createTransactionalRepositories,
  );

  return {
    settings: {
      get: new GetSettingsUseCase(repos.appSettings, clock),
      update: new UpdateSettingsUseCase(repos.appSettings, clock),
      loadDemoData: new LoadDemoDataUseCase(settingsUnitOfWork, clock),
      resetAppData: new ResetAppDataUseCase(settingsUnitOfWork, clock),
      listCatalogOptions: new ListCatalogOptionsUseCase(
        settingsUnitOfWork,
        clock,
      ),
      createCatalogOption: new CreateCatalogOptionUseCase(
        settingsUnitOfWork,
        clock,
      ),
      updateCatalogOption: new UpdateCatalogOptionUseCase(
        settingsUnitOfWork,
        clock,
      ),
      deleteCatalogOption: new DeleteCatalogOptionUseCase(
        settingsUnitOfWork,
        clock,
      ),
    },
    backup: {
      exportJson: new ExportBackupJsonUseCase(
        settingsUnitOfWork,
        clock,
        APP_VERSION,
      ),
      previewImport: new PreviewBackupImportUseCase({
        accounts: repos.accounts,
        monthlyFlows: repos.monthlyFlows,
        vehicles: repos.vehicles,
        valuations: repos.valuations,
        transactions: repos.transactions,
        goals: repos.goals,
        analysisInstruments: repos.analysisInstruments,
        instrumentAnnualReturns: repos.instrumentAnnualReturns,
        instrumentMonthlyReturns: repos.instrumentMonthlyReturns,
        watchlistInstruments: repos.watchlistInstruments,
        watchlistLinks: repos.watchlistLinks,
        watchlistTags: repos.watchlistTags,
        watchlistAnnualReturns: repos.watchlistAnnualReturns,
        watchlistMonthlyReturns: repos.watchlistMonthlyReturns,
        bucketTargets: repos.bucketTargets,
        instrumentXraySnapshots: repos.instrumentXraySnapshots,
        instrumentDividendSnapshots: repos.instrumentDividendSnapshots,
        stressTestAssumptions: repos.stressTestAssumptions,
        stressTestCustomCrises: repos.stressTestCustomCrises,
        catalogOptions: repos.catalogOptions,
        retirementScenarios: repos.retirementScenarios,
        marketFundSheets: repos.marketFundSheets,
        marketFundMonthlyQuotes: repos.marketFundMonthlyQuotes,
      }),
      importJson: new ImportBackupJsonUseCase(settingsUnitOfWork, clock),
    },
  };
}
