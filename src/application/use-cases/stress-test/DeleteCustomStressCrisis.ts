import { NotFoundError } from "@/domain/errors/DomainError";
import type { CustomStressCrisisRepository } from "@/domain/ports/repositories";
import { UuidParamSchema } from "@/shared/contracts/common.contract";

export interface DeleteCustomStressCrisisDeps {
  readonly customCrisisRepository: Pick<
    CustomStressCrisisRepository,
    "findById" | "delete"
  >;
}

export class DeleteCustomStressCrisisUseCase {
  private readonly deps: DeleteCustomStressCrisisDeps;

  constructor(deps: DeleteCustomStressCrisisDeps) {
    this.deps = deps;
  }

  async execute(userId: string, crisisId: string): Promise<void> {
    const validCrisisId = UuidParamSchema.parse(crisisId);

    const existing = await this.deps.customCrisisRepository.findById(
      userId,
      validCrisisId,
    );
    if (existing === null) {
      throw new NotFoundError(
        "Episodio histórico personalizado no encontrado.",
        { crisisId: validCrisisId },
      );
    }

    await this.deps.customCrisisRepository.delete(userId, validCrisisId);
  }
}
