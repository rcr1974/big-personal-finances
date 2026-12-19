import { loadGoalCalculationContext } from "@/application/use-cases/goals/goal-evaluation-context";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnnualGoalRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { GoalCalculator } from "@/domain/services/GoalCalculator";
import {
  GoalYearSchema,
  type GetAnnualGoalsResponseDto,
} from "@/shared/contracts/goals.contract";

export interface GetAnnualGoalsOptions {
  readonly year?: number | undefined;
}

export class GetAnnualGoalsUseCase {
  private readonly goalRepository: Pick<AnnualGoalRepository, "findByYear">;
  private readonly accountRepository: Pick<AccountRepository, "findAll">;
  private readonly monthlyFlowRepository: Pick<
    MonthlyFlowRepository,
    "findUpToMonth"
  >;
  private readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  private readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  private readonly clock: Clock;

  constructor(
    goalRepository: Pick<AnnualGoalRepository, "findByYear">,
    accountRepository: Pick<AccountRepository, "findAll">,
    monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">,
    vehicleRepository: Pick<VehicleRepository, "findAll">,
    valuationRepository: Pick<ValuationRepository, "findAll">,
    transactionRepository: Pick<CapitalTransactionRepository, "findUpToMonth">,
    clock: Clock,
  ) {
    this.goalRepository = goalRepository;
    this.accountRepository = accountRepository;
    this.monthlyFlowRepository = monthlyFlowRepository;
    this.vehicleRepository = vehicleRepository;
    this.valuationRepository = valuationRepository;
    this.transactionRepository = transactionRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    options: GetAnnualGoalsOptions = {},
  ): Promise<GetAnnualGoalsResponseDto> {
    const year =
      options.year !== undefined
        ? GoalYearSchema.parse(options.year)
        : this.clock.currentYearMonth().year;

    const [goals, context] = await Promise.all([
      this.goalRepository.findByYear(userId, year),
      loadGoalCalculationContext(
        {
          accountRepository: this.accountRepository,
          monthlyFlowRepository: this.monthlyFlowRepository,
          vehicleRepository: this.vehicleRepository,
          valuationRepository: this.valuationRepository,
          transactionRepository: this.transactionRepository,
          clock: this.clock,
        },
        userId,
        year,
      ),
    ]);

    return GoalCalculator.evaluateAnnualGoals(goals, year, context);
  }
}
