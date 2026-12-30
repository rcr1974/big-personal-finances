import { NotFoundError } from "@/domain/errors/DomainError";
import type { RetirementScenarioRepository } from "@/domain/ports/repositories";
import { UuidParamSchema } from "@/shared/contracts/common.contract";

export interface DeleteRetirementScenarioDeps {
  readonly retirementScenarioRepository: Pick<
    RetirementScenarioRepository,
    "findById" | "delete"
  >;
}

export class DeleteRetirementScenarioUseCase {
  private readonly deps: DeleteRetirementScenarioDeps;

  constructor(deps: DeleteRetirementScenarioDeps) {
    this.deps = deps;
  }

  async execute(userId: string, scenarioId: string): Promise<void> {
    const validScenarioId = UuidParamSchema.parse(scenarioId);

    const existing = await this.deps.retirementScenarioRepository.findById(
      userId,
      validScenarioId,
    );
    if (existing === null) {
      throw new NotFoundError("Escenario de jubilación no encontrado.", {
        scenarioId: validScenarioId,
      });
    }

    await this.deps.retirementScenarioRepository.delete(
      userId,
      validScenarioId,
    );
  }
}
