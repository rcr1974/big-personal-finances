import {
  ConflictError,
  HistoryExistsError,
  NotFoundError,
} from "@/domain/errors/DomainError";
import type {
  AccountRepository,
  AnnualGoalRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";

export interface DeleteAccountRepositories {
  readonly accounts: Pick<
    AccountRepository,
    "findById" | "hasHistory" | "delete"
  >;
  readonly annualGoals: Pick<AnnualGoalRepository, "findAll">;
}

export class DeleteAccountUseCase {
  private readonly unitOfWork: UnitOfWork<DeleteAccountRepositories>;

  constructor(unitOfWork: UnitOfWork<DeleteAccountRepositories>) {
    this.unitOfWork = unitOfWork;
  }

  async execute(userId: string, accountId: string): Promise<void> {
    await this.unitOfWork.run(async (repos) => {
      const existing = await repos.accounts.findById(userId, accountId);

      if (existing === null) {
        throw new NotFoundError("Cuenta no encontrada.", { accountId });
      }

      const hasHistory = await repos.accounts.hasHistory(userId, accountId);

      if (hasHistory) {
        throw new HistoryExistsError(
          "No se puede eliminar una cuenta con historial. Lleva su saldo a 0,00 € y archívala.",
          { accountId },
        );
      }

      const goals = await repos.annualGoals.findAll(userId);
      const referencingGoal = goals.find((goal) =>
        goal.scopeIds.includes(accountId),
      );
      if (referencingGoal !== undefined) {
        throw new ConflictError(
          "No se puede eliminar la cuenta porque está vinculada a un objetivo anual. Edita o elimina el objetivo primero.",
          { accountId, goalId: referencingGoal.id },
        );
      }

      await repos.accounts.delete(userId, accountId);
    });
  }
}
