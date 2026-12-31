import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { validateBackupPayload } from "@/application/use-cases/backup/backup-validation";
import type {
  AccountRepository,
  AnalysisInstrumentRepository,
  AnnualGoalRepository,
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
import {
  PreviewBackupImportResponseSchema,
  type PreviewBackupImportResponseDto,
} from "@/shared/contracts/backup.contract";

export interface PreviewBackupRepositories {
  readonly accounts: Pick<AccountRepository, "countByUser">;
  readonly monthlyFlows: Pick<MonthlyFlowRepository, "countByUser">;
  readonly vehicles: Pick<VehicleRepository, "countByUser">;
  readonly valuations: Pick<ValuationRepository, "countByUser">;
  readonly transactions: Pick<CapitalTransactionRepository, "countByUser">;
  readonly goals: Pick<AnnualGoalRepository, "countByUser">;
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "countByUser"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "countByUser"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "countByUser"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "countByUser"
  >;
  readonly watchlistLinks: Pick<WatchlistLinkRepository, "countByUser">;
  readonly watchlistTags: Pick<WatchlistTagRepository, "countByUser">;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "countByUser"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "countByUser"
  >;
  readonly bucketTargets: Pick<BucketTargetRepository, "countByUser">;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "countByUser"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "countByUser"
  >;
  readonly stressTestAssumptions: Pick<
    StressTestAssumptionRepository,
    "countByUser"
  >;
  readonly stressTestCustomCrises: Pick<
    CustomStressCrisisRepository,
    "countByUser"
  >;
  readonly catalogOptions: Pick<CatalogOptionRepository, "countByUser">;
  readonly retirementScenarios: Pick<
    RetirementScenarioRepository,
    "countByUser"
  >;
  readonly marketFundSheets: Pick<MarketFundSheetRepository, "countByUser">;
  readonly marketFundMonthlyQuotes: Pick<
    MarketFundMonthlyQuoteRepository,
    "countByUser"
  >;
}

export class PreviewBackupImportUseCase {
  private readonly repositories: PreviewBackupRepositories;

  constructor(repositories: PreviewBackupRepositories) {
    this.repositories = repositories;
  }

  async execute(
    userId: string,
    rawPayload: unknown,
  ): Promise<PreviewBackupImportResponseDto> {
    const [
      accounts,
      monthlyFlows,
      vehicles,
      valuations,
      transactions,
      goals,
      analysisInstruments,
      instrumentAnnualReturns,
      instrumentMonthlyReturns,
      watchlistInstruments,
      watchlistLinks,
      watchlistTags,
      watchlistAnnualReturns,
      watchlistMonthlyReturns,
      bucketTargets,
      instrumentXraySnapshots,
      instrumentDividendSnapshots,
      stressTestAssumptions,
      stressTestCustomCrises,
      catalogOptions,
      retirementScenarios,
      marketFundSheets,
      marketFundMonthlyQuotes,
    ] = await Promise.all([
      this.repositories.accounts.countByUser(userId),
      this.repositories.monthlyFlows.countByUser(userId),
      this.repositories.vehicles.countByUser(userId),
      this.repositories.valuations.countByUser(userId),
      this.repositories.transactions.countByUser(userId),
      this.repositories.goals.countByUser(userId),
      this.repositories.analysisInstruments.countByUser(userId),
      this.repositories.instrumentAnnualReturns.countByUser(userId),
      this.repositories.instrumentMonthlyReturns.countByUser(userId),
      this.repositories.watchlistInstruments.countByUser(userId),
      this.repositories.watchlistLinks.countByUser(userId),
      this.repositories.watchlistTags.countByUser(userId),
      this.repositories.watchlistAnnualReturns.countByUser(userId),
      this.repositories.watchlistMonthlyReturns.countByUser(userId),
      this.repositories.bucketTargets.countByUser(userId),
      this.repositories.instrumentXraySnapshots.countByUser(userId),
      this.repositories.instrumentDividendSnapshots.countByUser(userId),
      this.repositories.stressTestAssumptions.countByUser(userId),
      this.repositories.stressTestCustomCrises.countByUser(userId),
      this.repositories.catalogOptions.countByUser(userId),
      this.repositories.retirementScenarios.countByUser(userId),
      this.repositories.marketFundSheets.countByUser(userId),
      this.repositories.marketFundMonthlyQuotes.countByUser(userId),
    ]);

    const currentCounts = {
      accounts,
      monthlyFlows,
      vehicles,
      valuations,
      transactions,
      goals,
      analysisInstruments,
      instrumentAnnualReturns,
      instrumentMonthlyReturns,
      watchlistInstruments,
      watchlistLinks,
      watchlistTags,
      watchlistAnnualReturns,
      watchlistMonthlyReturns,
      bucketTargets,
      instrumentXraySnapshots,
      instrumentDividendSnapshots,
      stressTestAssumptions,
      stressTestCustomCrises,
      catalogOptions,
      retirementScenarios,
      marketFundSheets,
      marketFundMonthlyQuotes,
    };

    const validation = validateBackupPayload(rawPayload);

    if (!validation.ok) {
      return parseOutputDto(PreviewBackupImportResponseSchema, {
        isValid: false,
        schemaVersion: validation.schemaVersion,
        exportedAt: validation.exportedAt,
        incomingCounts: validation.incomingCounts,
        currentCounts,
        errors: validation.errors,
      });
    }

    return parseOutputDto(PreviewBackupImportResponseSchema, {
      isValid: true,
      schemaVersion: validation.backup.schemaVersion,
      exportedAt: validation.backup.exportedAt,
      incomingCounts: validation.counts,
      currentCounts,
      errors: [],
    });
  }
}
