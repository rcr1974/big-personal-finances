import { NotFoundError } from "@/domain/errors/DomainError";
import type { AnnualGoalRepository } from "@/domain/ports/repositories";

export class DeleteGoalUseCase {
  private readonly goalRepository: Pick<
    AnnualGoalRepository,
    "findById" | "delete"
  >;

  constructor(
    goalRepository: Pick<AnnualGoalRepository, "findById" | "delete">,
  ) {
    this.goalRepository = goalRepository;
  }

  async execute(userId: string, goalId: string): Promise<void> {
    const existing = await this.goalRepository.findById(userId, goalId);
    if (existing === null) {
      throw new NotFoundError("Objetivo anual no encontrado.", { goalId });
    }

    await this.goalRepository.delete(userId, goalId);
  }
}
