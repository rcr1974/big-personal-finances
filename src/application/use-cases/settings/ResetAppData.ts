import { createDefaultAppSettings } from "@/domain/entities/AppSettings";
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
import { DefaultBenchmarkSeed } from "@/domain/services/DefaultBenchmarkSeed";
import {
  ResetAppDataResponseSchema,
  type ResetAppDataResponseDto,
} from "@/shared/contracts/settings.contract";

export interface ResetAppDataRepositories {
  readonly accounts: Pick<AccountRepository, "deleteAllByUser">;
  readonly monthlyFlows: Pick<MonthlyFlowRepository, "deleteAllByUser">;
  readonly vehicles: Pick<VehicleRepository, "deleteAllByUser">;
  readonly valuations: Pick<ValuationRepository, "deleteAllByUser">;
  readonly transactions: Pick<CapitalTransactionRepository, "deleteAllByUser">;
  readonly goals: Pick<AnnualGoalRepository, "deleteAllByUser">;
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
    "deleteAllByUser"
  >;
}

export class ResetAppDataUseCase {
  private readonly unitOfWork: UnitOfWork<ResetAppDataRepositories>;
  private readonly clock: Clock;

  constructor(unitOfWork: UnitOfWork<ResetAppDataRepositories>, clock: Clock) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string): Promise<ResetAppDataResponseDto> {
    const nowIso = this.clock.nowIso();
    const defaultSettings = createDefaultAppSettings(userId, nowIso);
    const benchmarkSeed = DefaultBenchmarkSeed.build({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });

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

      // Restablecer app_settings a valores por defecto y re-sembrar únicamente MSCI World
      await repos.settings.upsert(userId, defaultSettings);
      await repos.analysisInstruments.insertMany(userId, [
        benchmarkSeed.instrument,
      ]);
      await repos.instrumentAnnualReturns.insertMany(
        userId,
        benchmarkSeed.annualReturns,
      );
    });

    return ResetAppDataResponseSchema.parse({ reset: true });
  }
}
