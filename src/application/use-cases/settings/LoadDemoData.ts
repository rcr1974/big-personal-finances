import { parseOutputDto } from "@/application/helpers/parse-output-dto";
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
  DemoDataBuilder,
  type DemoDataSet,
} from "@/domain/services/DemoDataBuilder";
import {
  LoadDemoDataResponseSchema,
  type LoadDemoDataResponseDto,
} from "@/shared/contracts/settings.contract";

export interface LoadDemoDataRepositories {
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

async function replaceAllDemoTables(
  repos: LoadDemoDataRepositories,
  userId: string,
  demo: DemoDataSet,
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

  // Orden estricto de inserción por FKs: padres -> hijos (22 tablas)
  await repos.settings.upsert(userId, demo.settings);
  await repos.catalogOptions.insertMany(userId, demo.catalogOptions);
  await repos.accounts.insertMany(userId, demo.accounts);
  await repos.vehicles.insertMany(userId, demo.vehicles);
  await repos.monthlyFlows.insertMany(userId, demo.monthlyFlows);
  await repos.valuations.insertMany(userId, demo.valuations);
  await repos.transactions.insertMany(userId, demo.transactions);
  await repos.goals.insertMany(userId, demo.goals);
  await repos.analysisInstruments.insertMany(userId, demo.analysisInstruments);
  await repos.instrumentAnnualReturns.insertMany(
    userId,
    demo.instrumentAnnualReturns,
  );
  await repos.instrumentMonthlyReturns.insertMany(
    userId,
    demo.instrumentMonthlyReturns,
  );
  await repos.watchlistInstruments.insertMany(
    userId,
    demo.watchlistInstruments,
  );
  await repos.watchlistLinks.insertMany(userId, demo.watchlistLinks);
  await repos.watchlistTags.insertMany(userId, demo.watchlistTags);
  await repos.watchlistAnnualReturns.insertMany(
    userId,
    demo.watchlistAnnualReturns,
  );
  await repos.watchlistMonthlyReturns.insertMany(
    userId,
    demo.watchlistMonthlyReturns,
  );
  await repos.bucketTargets.insertMany(userId, demo.bucketTargets);
  await repos.instrumentXraySnapshots.insertMany(
    userId,
    demo.instrumentXraySnapshots,
  );
  await repos.instrumentDividendSnapshots.insertMany(
    userId,
    demo.instrumentDividendSnapshots,
  );
  await repos.stressTestAssumptions.insertMany(
    userId,
    demo.stressTestAssumptions,
  );
  await repos.stressTestCustomCrises.insertMany(
    userId,
    demo.stressTestCustomCrises,
  );
  await repos.retirementScenarios.insertMany(userId, demo.retirementScenarios);
  await repos.marketFundSheets.insertMany(userId, demo.marketFundSheets);
  await repos.marketFundMonthlyQuotes.insertMany(
    userId,
    demo.marketFundMonthlyQuotes,
  );
}

export class LoadDemoDataUseCase {
  private readonly unitOfWork: UnitOfWork<LoadDemoDataRepositories>;
  private readonly clock: Clock;

  constructor(unitOfWork: UnitOfWork<LoadDemoDataRepositories>, clock: Clock) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string): Promise<LoadDemoDataResponseDto> {
    const demo = DemoDataBuilder.build(userId, this.clock);

    await this.unitOfWork.run((repos) =>
      replaceAllDemoTables(repos, userId, demo),
    );

    return parseOutputDto(LoadDemoDataResponseSchema, {
      loaded: true,
      counts: {
        accounts: demo.accounts.length,
        monthlyFlows: demo.monthlyFlows.length,
        vehicles: demo.vehicles.length,
        valuations: demo.valuations.length,
        transactions: demo.transactions.length,
        goals: demo.goals.length,
        analysisInstruments: demo.analysisInstruments.length,
        instrumentAnnualReturns: demo.instrumentAnnualReturns.length,
        instrumentMonthlyReturns: demo.instrumentMonthlyReturns.length,
        watchlistInstruments: demo.watchlistInstruments.length,
        watchlistLinks: demo.watchlistLinks.length,
        watchlistTags: demo.watchlistTags.length,
        watchlistAnnualReturns: demo.watchlistAnnualReturns.length,
        watchlistMonthlyReturns: demo.watchlistMonthlyReturns.length,
        bucketTargets: demo.bucketTargets.length,
        instrumentXraySnapshots: demo.instrumentXraySnapshots.length,
        instrumentDividendSnapshots: demo.instrumentDividendSnapshots.length,
        stressTestAssumptions: demo.stressTestAssumptions.length,
        stressTestCustomCrises: demo.stressTestCustomCrises.length,
        catalogOptions: demo.catalogOptions.length,
        retirementScenarios: demo.retirementScenarios.length,
        marketFundSheets: demo.marketFundSheets.length,
        marketFundMonthlyQuotes: demo.marketFundMonthlyQuotes.length,
      },
    });
  }
}
