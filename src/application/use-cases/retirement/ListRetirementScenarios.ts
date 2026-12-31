import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { RetirementScenarioRepository } from "@/domain/ports/repositories";
import {
  ListRetirementScenariosResponseSchema,
  type ListRetirementScenariosResponseDto,
} from "@/shared/contracts/retirement.contract";
import { toRetirementScenarioDto } from "./retirement-dto.mappers";

export interface ListRetirementScenariosDeps {
  readonly retirementScenarioRepository: Pick<
    RetirementScenarioRepository,
    "findAll"
  >;
}

export class ListRetirementScenariosUseCase {
  private readonly deps: ListRetirementScenariosDeps;

  constructor(deps: ListRetirementScenariosDeps) {
    this.deps = deps;
  }

  async execute(userId: string): Promise<ListRetirementScenariosResponseDto> {
    const scenarios =
      await this.deps.retirementScenarioRepository.findAll(userId);
    return parseOutputDto(ListRetirementScenariosResponseSchema, {
      scenarios: scenarios.map(toRetirementScenarioDto),
    });
  }
}
