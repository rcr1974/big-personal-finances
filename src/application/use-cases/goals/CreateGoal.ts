import {
  assertGoalScopeIdsExist,
  loadGoalCalculationContext,
} from "@/application/use-cases/goals/goal-evaluation-context";
import { createAnnualGoal } from "@/domain/entities/AnnualGoal";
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
  CreateGoalInputSchema,
  type CreateGoalInput,
  type GoalDto,
} from "@/shared/contracts/goals.contract";

export class CreateGoalUseCase {
  private readonly goalRepository: Pick<AnnualGoalRepository, "save">;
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
    goalRepository: Pick<AnnualGoalRepository, "save">,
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

  async execute(userId: string, input: CreateGoalInput): Promise<GoalDto> {
    const parsed = CreateGoalInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    const goal = createAnnualGoal({
      id: crypto.randomUUID(),
      userId,
      year: parsed.year,
      name: parsed.name,
      type: parsed.type,
      scope: parsed.scope,
      scopeIds: parsed.scopeIds,
      targetCents: parsed.targetCents,
      priorAccumulatedCents: parsed.priorAccumulatedCents,
      nowIso,
    });

    const context = await loadGoalCalculationContext(
      {
        accountRepository: this.accountRepository,
        monthlyFlowRepository: this.monthlyFlowRepository,
        vehicleRepository: this.vehicleRepository,
        valuationRepository: this.valuationRepository,
        transactionRepository: this.transactionRepository,
        clock: this.clock,
      },
      userId,
      goal.year,
    );

    assertGoalScopeIdsExist(goal, context);

    await this.goalRepository.save(userId, goal);

    return GoalCalculator.toGoalDto(goal, context);
  }
}
