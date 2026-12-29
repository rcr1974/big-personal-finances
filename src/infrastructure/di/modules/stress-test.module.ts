import {
  CreateCustomStressCrisisUseCase,
  DeleteCustomStressCrisisUseCase,
  DeleteStressTestAssumptionUseCase,
  EvaluateStressTestUseCase,
  UpdateCustomStressCrisisUseCase,
  UpsertStressTestAssumptionUseCase,
} from "@/application/use-cases/stress-test";
import type { Clock } from "@/domain/ports/Clock";
import type { AppRepositories } from "./repositories.module";

export interface StressTestUseCases {
  readonly evaluate: EvaluateStressTestUseCase;
  readonly upsertAssumption: UpsertStressTestAssumptionUseCase;
  readonly deleteAssumption: DeleteStressTestAssumptionUseCase;
  readonly createCustomCrisis: CreateCustomStressCrisisUseCase;
  readonly updateCustomCrisis: UpdateCustomStressCrisisUseCase;
  readonly deleteCustomCrisis: DeleteCustomStressCrisisUseCase;
}

export interface StressTestModuleDeps {
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    | "accounts"
    | "monthlyFlows"
    | "vehicles"
    | "valuations"
    | "transactions"
    | "analysisInstruments"
    | "instrumentMonthlyReturns"
    | "stressTestAssumptions"
    | "stressTestCustomCrises"
  >;
}

export function createStressTestModule(
  deps: StressTestModuleDeps,
): StressTestUseCases {
  const { clock, repos } = deps;

  return {
    evaluate: new EvaluateStressTestUseCase({
      accountRepository: repos.accounts,
      monthlyFlowRepository: repos.monthlyFlows,
      vehicleRepository: repos.vehicles,
      valuationRepository: repos.valuations,
      transactionRepository: repos.transactions,
      analysisInstrumentRepository: repos.analysisInstruments,
      instrumentMonthlyReturnRepository: repos.instrumentMonthlyReturns,
      assumptionRepository: repos.stressTestAssumptions,
      customCrisisRepository: repos.stressTestCustomCrises,
      clock,
    }),
    upsertAssumption: new UpsertStressTestAssumptionUseCase({
      vehicleRepository: repos.vehicles,
      assumptionRepository: repos.stressTestAssumptions,
      clock,
    }),
    deleteAssumption: new DeleteStressTestAssumptionUseCase({
      vehicleRepository: repos.vehicles,
      assumptionRepository: repos.stressTestAssumptions,
    }),
    createCustomCrisis: new CreateCustomStressCrisisUseCase({
      customCrisisRepository: repos.stressTestCustomCrises,
      clock,
    }),
    updateCustomCrisis: new UpdateCustomStressCrisisUseCase({
      customCrisisRepository: repos.stressTestCustomCrises,
      clock,
    }),
    deleteCustomCrisis: new DeleteCustomStressCrisisUseCase({
      customCrisisRepository: repos.stressTestCustomCrises,
    }),
  };
}
