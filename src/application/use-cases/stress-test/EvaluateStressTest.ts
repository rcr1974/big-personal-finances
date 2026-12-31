import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnalysisInstrumentRepository,
  CapitalTransactionRepository,
  CustomStressCrisisRepository,
  InstrumentMonthlyReturnRepository,
  MonthlyFlowRepository,
  StressTestAssumptionRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { StressTestCalculator } from "@/domain/services/stress-test/StressTestCalculator";
import {
  EvaluateStressTestInputSchema,
  EvaluateStressTestResponseSchema,
  type EvaluateStressTestInput,
  type EvaluateStressTestResponseDto,
} from "@/shared/contracts/stress-test.contract";

export interface EvaluateStressTestDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  readonly analysisInstrumentRepository: Pick<
    AnalysisInstrumentRepository,
    "findAll"
  >;
  readonly instrumentMonthlyReturnRepository: Pick<
    InstrumentMonthlyReturnRepository,
    "findAll"
  >;
  readonly assumptionRepository: Pick<
    StressTestAssumptionRepository,
    "findAll"
  >;
  readonly customCrisisRepository: Pick<
    CustomStressCrisisRepository,
    "findAll"
  >;
  readonly clock: Clock;
}

export class EvaluateStressTestUseCase {
  private readonly deps: EvaluateStressTestDeps;

  constructor(deps: EvaluateStressTestDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: EvaluateStressTestInput = {},
  ): Promise<EvaluateStressTestResponseDto> {
    const parsed = EvaluateStressTestInputSchema.parse(input);
    const asOfMonth = this.deps.clock.currentYearMonth();
    const asOfMonthStr = asOfMonth.toString();

    const [
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      analysisInstruments,
      instrumentMonthlyReturns,
      assumptions,
      customCrises,
    ] = await Promise.all([
      this.deps.accountRepository.findAll(userId, { includeArchived: true }),
      this.deps.monthlyFlowRepository.findUpToMonth(userId, asOfMonthStr),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.deps.valuationRepository.findAll(userId),
      this.deps.transactionRepository.findUpToMonth(userId, asOfMonthStr),
      this.deps.analysisInstrumentRepository.findAll(userId),
      this.deps.instrumentMonthlyReturnRepository.findAll(userId),
      this.deps.assumptionRepository.findAll(userId),
      this.deps.customCrisisRepository.findAll(userId),
    ]);

    const result = StressTestCalculator.evaluate({
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      analysisInstruments,
      instrumentMonthlyReturns,
      assumptions,
      customCrises,
      asOfMonth,
      shockBps: parsed.shockBps,
      crisisId: parsed.crisisId,
      customMonthlyExpenseCents: parsed.customMonthlyExpenseCents,
    });

    return parseOutputDto(EvaluateStressTestResponseSchema, result);
  }
}
