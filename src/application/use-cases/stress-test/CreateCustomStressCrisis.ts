import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { createCustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { CustomStressCrisisRepository } from "@/domain/ports/repositories";
import {
  CreateCustomStressCrisisInputSchema,
  CustomStressCrisisDtoSchema,
  STRESS_MAX_CUSTOM_CRISES,
  type CreateCustomStressCrisisInput,
  type CustomStressCrisisDto,
} from "@/shared/contracts/stress-test.contract";
import { toCustomStressCrisisDto } from "./stress-test-dto.mappers";

export interface CreateCustomStressCrisisDeps {
  readonly customCrisisRepository: Pick<
    CustomStressCrisisRepository,
    "save" | "countByUser"
  >;
  readonly clock: Clock;
}

export class CreateCustomStressCrisisUseCase {
  private readonly deps: CreateCustomStressCrisisDeps;

  constructor(deps: CreateCustomStressCrisisDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: CreateCustomStressCrisisInput,
  ): Promise<CustomStressCrisisDto> {
    const parsed = CreateCustomStressCrisisInputSchema.parse(input);
    const existingCount =
      await this.deps.customCrisisRepository.countByUser(userId);
    if (existingCount >= STRESS_MAX_CUSTOM_CRISES) {
      throw new ValidationError(
        `No puedes guardar más de ${STRESS_MAX_CUSTOM_CRISES} episodios históricos personalizados.`,
        {
          field: "customCrises",
          maxItems: STRESS_MAX_CUSTOM_CRISES,
        },
      );
    }

    const crisis = createCustomStressCrisis({
      id: crypto.randomUUID(),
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
      nowIso: this.deps.clock.nowIso(),
      maxYearMonth: this.deps.clock.currentYearMonth(),
    });

    await this.deps.customCrisisRepository.save(userId, crisis);

    return parseOutputDto(
      CustomStressCrisisDtoSchema,
      toCustomStressCrisisDto(crisis),
    );
  }
}
