import {
  assertGoalScopeIdsExist,
  loadGoalCalculationContext,
} from "@/application/use-cases/goals/goal-evaluation-context";
import { updateAnnualGoal } from "@/domain/entities/AnnualGoal";
import { NotFoundError } from "@/domain/errors/DomainError";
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
  UpdateGoalInputSchema,
  type GoalDto,
  type UpdateGoalInput,
} from "@/shared/contracts/goals.contract";

export class UpdateGoalUseCase {
  private readonly goalRepository: Pick<
    AnnualGoalRepository,
    "findById" | "update"
  >;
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
    goalRepository: Pick<AnnualGoalRepository, "findById" | "update">,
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
    goalId: string,
    input: UpdateGoalInput,
  ): Promise<GoalDto> {
    const parsed = UpdateGoalInputSchema.parse(input);
    const existing = await this.goalRepository.findById(userId, goalId);
    if (existing === null) {
      throw new NotFoundError("Objetivo anual no encontrado.", { goalId });
    }

    const updated = updateAnnualGoal(existing, parsed, this.clock.nowIso());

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
      updated.year,
    );

    assertGoalScopeIdsExist(updated, context);

    await this.goalRepository.update(userId, updated);

    return GoalCalculator.toGoalDto(updated, context);
  }
}
