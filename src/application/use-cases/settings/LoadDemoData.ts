import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnalysisInstrumentRepository,
  AnnualGoalRepository,
  AppSettingsRepository,
  CapitalTransactionRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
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

    await this.unitOfWork.run(async (repos) => {
      // Orden estricto de borrado por FKs: hijos -> padres (9 tablas)
      await repos.instrumentMonthlyReturns.deleteAllByUser(userId);
      await repos.instrumentAnnualReturns.deleteAllByUser(userId);
      await repos.analysisInstruments.deleteAllByUser(userId);
      await repos.transactions.deleteAllByUser(userId);
      await repos.monthlyFlows.deleteAllByUser(userId);
      await repos.valuations.deleteAllByUser(userId);
      await repos.goals.deleteAllByUser(userId);
      await repos.accounts.deleteAllByUser(userId);
      await repos.vehicles.deleteAllByUser(userId);

      // Orden estricto de inserción por FKs: padres -> hijos (10 tablas)
      await repos.settings.upsert(userId, demo.settings);
      await repos.accounts.insertMany(userId, demo.accounts);
      await repos.vehicles.insertMany(userId, demo.vehicles);
      await repos.monthlyFlows.insertMany(userId, demo.monthlyFlows);
      await repos.valuations.insertMany(userId, demo.valuations);
      await repos.transactions.insertMany(userId, demo.transactions);
      await repos.goals.insertMany(userId, demo.goals);
      await repos.analysisInstruments.insertMany(
        userId,
        demo.analysisInstruments,
      );
      await repos.instrumentAnnualReturns.insertMany(
        userId,
        demo.instrumentAnnualReturns,
      );
      await repos.instrumentMonthlyReturns.insertMany(
        userId,
        demo.instrumentMonthlyReturns,
      );
    });

    return LoadDemoDataResponseSchema.parse({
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
      },
    });
  }
}
