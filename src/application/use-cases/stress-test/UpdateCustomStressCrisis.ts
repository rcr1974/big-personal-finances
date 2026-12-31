import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { createCustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { CustomStressCrisisRepository } from "@/domain/ports/repositories";
import { UuidParamSchema } from "@/shared/contracts/common.contract";
import {
  CustomStressCrisisDtoSchema,
  UpdateCustomStressCrisisInputSchema,
  type CustomStressCrisisDto,
  type UpdateCustomStressCrisisInput,
} from "@/shared/contracts/stress-test.contract";
import { toCustomStressCrisisDto } from "./stress-test-dto.mappers";

export interface UpdateCustomStressCrisisDeps {
  readonly customCrisisRepository: Pick<
    CustomStressCrisisRepository,
    "findById" | "update"
  >;
  readonly clock: Clock;
}

export class UpdateCustomStressCrisisUseCase {
  private readonly deps: UpdateCustomStressCrisisDeps;

  constructor(deps: UpdateCustomStressCrisisDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    crisisId: string,
    input: UpdateCustomStressCrisisInput,
  ): Promise<CustomStressCrisisDto> {
    const validCrisisId = UuidParamSchema.parse(crisisId);
    const parsed = UpdateCustomStressCrisisInputSchema.parse(input);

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

    const updated = createCustomStressCrisis({
      id: existing.id,
      userId,
      name: parsed.name,
      peakMonth: parsed.peakMonth,
      troughMonth: parsed.troughMonth,
      recoveryMonths: parsed.recoveryMonths,
      msciWorldDrawdownBps: parsed.msciWorldDrawdownBps,
      balanced6040DrawdownBps: parsed.balanced6040DrawdownBps,
      bondEurDrawdownBps: parsed.bondEurDrawdownBps,
      cashEurDrawdownBps: parsed.cashEurDrawdownBps,
      goldEurDrawdownBps: parsed.goldEurDrawdownBps,
      alternativesDrawdownBps: parsed.alternativesDrawdownBps,
      description: parsed.description ?? null,
      createdAt: existing.createdAt,
      updatedAt: this.deps.clock.nowIso(),
      maxYearMonth: this.deps.clock.currentYearMonth(),
    });

    await this.deps.customCrisisRepository.update(userId, updated);

    return parseOutputDto(
      CustomStressCrisisDtoSchema,
      toCustomStressCrisisDto(updated),
    );
  }
}
