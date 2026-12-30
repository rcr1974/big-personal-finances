import { calculateRetirementDefaults } from "@/domain/services/retirement/retirement-defaults";
import {
  GetRetirementDefaultsResponseSchema,
  type GetRetirementDefaultsResponseDto,
} from "@/shared/contracts/retirement.contract";
import {
  loadRetirementPatrimonialInput,
  type RetirementPatrimonialReadDeps,
} from "./retirement-snapshot.loader";

export type GetRetirementDefaultsDeps = RetirementPatrimonialReadDeps;

export class GetRetirementDefaultsUseCase {
  private readonly deps: GetRetirementDefaultsDeps;

  constructor(deps: GetRetirementDefaultsDeps) {
    this.deps = deps;
  }

  async execute(userId: string): Promise<GetRetirementDefaultsResponseDto> {
    const patrimonialInput = await loadRetirementPatrimonialInput(
      this.deps,
      userId,
    );
    const defaults = calculateRetirementDefaults(patrimonialInput);
    return GetRetirementDefaultsResponseSchema.parse(defaults);
  }
}
