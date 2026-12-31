import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import {
  buildRestoredBackupData,
  type RestoredBackupData,
} from "@/application/use-cases/backup/backup-restore-mappers";
import { validateBackupPayload } from "@/application/use-cases/backup/backup-validation";
import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnalysisInstrumentRepository,
  AnnualGoalRepository,
  AppSettingsRepository,
  BucketTargetRepository,
  CapitalTransactionRepository,
  CatalogOptionRepository,
  CustomStressCrisisRepository,
  InstrumentAnnualReturnRepository,
  InstrumentDividendSnapshotRepository,
  InstrumentMonthlyReturnRepository,
  InstrumentXRaySnapshotRepository,
  MarketFundMonthlyQuoteRepository,
  MarketFundSheetRepository,
  MonthlyFlowRepository,
  RetirementScenarioRepository,
  StressTestAssumptionRepository,
  ValuationRepository,
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  ImportBackupResponseSchema,
  type ImportBackupResponseDto,
} from "@/shared/contracts/backup.contract";

export interface ImportBackupRepositories {
  readonly accounts: Pick<AccountRepository, "deleteAllByUser" | "insertMany">;
  readonly monthlyFlows: Pick<
    MonthlyFlowRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly vehicles: Pick<VehicleRepository, "deleteAllByUser" | "insertMany">;
  readonly valuations: Pick<
    ValuationRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly transactions: Pick<
    CapitalTransactionRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly goals: Pick<AnnualGoalRepository, "deleteAllByUser" | "insertMany">;
  readonly settings: Pick<AppSettingsRepository, "upsert">;
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistLinks: Pick<
    WatchlistLinkRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistTags: Pick<
    WatchlistTagRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly bucketTargets: Pick<
    BucketTargetRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly stressTestAssumptions: Pick<
    StressTestAssumptionRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly stressTestCustomCrises: Pick<
    CustomStressCrisisRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly catalogOptions: Pick<
    CatalogOptionRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly retirementScenarios: Pick<
    RetirementScenarioRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly marketFundSheets: Pick<
    MarketFundSheetRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly marketFundMonthlyQuotes: Pick<
    MarketFundMonthlyQuoteRepository,
    "deleteAllByUser" | "insertMany"
  >;
}

async function replaceAllBackupTables(
  repos: ImportBackupRepositories,
  userId: string,
  restored: RestoredBackupData,
): Promise<void> {
  // Orden estricto de borrado por FKs: hijos -> padres (23 tablas de datos)
  await repos.marketFundMonthlyQuotes.deleteAllByUser(userId);
  await repos.marketFundSheets.deleteAllByUser(userId);
  await repos.retirementScenarios.deleteAllByUser(userId);
  await repos.stressTestCustomCrises.deleteAllByUser(userId);
  await repos.stressTestAssumptions.deleteAllByUser(userId);
  await repos.instrumentDividendSnapshots.deleteAllByUser(userId);
  await repos.instrumentXraySnapshots.deleteAllByUser(userId);
  await repos.bucketTargets.deleteAllByUser(userId);
  await repos.watchlistMonthlyReturns.deleteAllByUser(userId);
  await repos.watchlistAnnualReturns.deleteAllByUser(userId);
  await repos.watchlistTags.deleteAllByUser(userId);
  await repos.watchlistLinks.deleteAllByUser(userId);
  await repos.watchlistInstruments.deleteAllByUser(userId);
  await repos.instrumentMonthlyReturns.deleteAllByUser(userId);
  await repos.instrumentAnnualReturns.deleteAllByUser(userId);
  await repos.analysisInstruments.deleteAllByUser(userId);
  await repos.transactions.deleteAllByUser(userId);
  await repos.monthlyFlows.deleteAllByUser(userId);
  await repos.valuations.deleteAllByUser(userId);
  await repos.goals.deleteAllByUser(userId);
  await repos.accounts.deleteAllByUser(userId);
  await repos.vehicles.deleteAllByUser(userId);
  await repos.catalogOptions.deleteAllByUser(userId);

  // Orden estricto de inserción por FKs: padres -> hijos (24 tablas)
  await repos.settings.upsert(userId, restored.settings);
  await repos.catalogOptions.insertMany(userId, restored.catalogOptions);
  await repos.accounts.insertMany(userId, restored.accounts);
  await repos.vehicles.insertMany(userId, restored.vehicles);
  await repos.monthlyFlows.insertMany(userId, restored.monthlyFlows);
  await repos.valuations.insertMany(userId, restored.valuations);
  await repos.transactions.insertMany(userId, restored.transactions);
  await repos.goals.insertMany(userId, restored.goals);
  await repos.analysisInstruments.insertMany(
    userId,
    restored.analysisInstruments,
  );
  await repos.instrumentAnnualReturns.insertMany(
    userId,
    restored.instrumentAnnualReturns,
  );
  await repos.instrumentMonthlyReturns.insertMany(
    userId,
    restored.instrumentMonthlyReturns,
  );
  await repos.watchlistInstruments.insertMany(
    userId,
    restored.watchlistInstruments,
  );
  await repos.watchlistLinks.insertMany(userId, restored.watchlistLinks);
  await repos.watchlistTags.insertMany(userId, restored.watchlistTags);
  await repos.watchlistAnnualReturns.insertMany(
    userId,
    restored.watchlistAnnualReturns,
  );
  await repos.watchlistMonthlyReturns.insertMany(
    userId,
    restored.watchlistMonthlyReturns,
  );
  await repos.bucketTargets.insertMany(userId, restored.bucketTargets);
  await repos.instrumentXraySnapshots.insertMany(
    userId,
    restored.instrumentXraySnapshots,
  );
  await repos.instrumentDividendSnapshots.insertMany(
    userId,
    restored.instrumentDividendSnapshots,
  );
  await repos.stressTestAssumptions.insertMany(
    userId,
    restored.stressTestAssumptions,
  );
  await repos.stressTestCustomCrises.insertMany(
    userId,
    restored.stressTestCustomCrises,
  );
  await repos.retirementScenarios.insertMany(
    userId,
    restored.retirementScenarios,
  );
  await repos.marketFundSheets.insertMany(userId, restored.marketFundSheets);
  await repos.marketFundMonthlyQuotes.insertMany(
    userId,
    restored.marketFundMonthlyQuotes,
  );
}

export class ImportBackupJsonUseCase {
  private readonly unitOfWork: UnitOfWork<ImportBackupRepositories>;
  private readonly clock: Clock;

  constructor(unitOfWork: UnitOfWork<ImportBackupRepositories>, clock: Clock) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    rawPayload: unknown,
  ): Promise<ImportBackupResponseDto> {
    const validation = validateBackupPayload(rawPayload);

    if (!validation.ok) {
      throw new ValidationError(
        "El archivo de copia de seguridad no es válido.",
        { errors: validation.errors },
      );
    }

    const restored = buildRestoredBackupData(
      validation.backup,
      userId,
      this.clock.nowIso(),
    );

    await this.unitOfWork.run((repos) =>
      replaceAllBackupTables(repos, userId, restored),
    );

    return parseOutputDto(ImportBackupResponseSchema, {
      imported: true,
      counts: validation.counts,
    });
  }
}
