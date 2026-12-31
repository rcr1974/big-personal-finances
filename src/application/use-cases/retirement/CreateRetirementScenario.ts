import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { createRetirementScenario } from "@/domain/entities/RetirementScenario";
import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { RetirementScenarioRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  CreateRetirementScenarioInputSchema,
  MAX_RETIREMENT_SCENARIOS,
  RetirementScenarioDtoSchema,
  type CreateRetirementScenarioInput,
  type RetirementScenarioDto,
} from "@/shared/contracts/retirement.contract";
import { toRetirementScenarioDto } from "./retirement-dto.mappers";

export interface CreateRetirementScenarioRepos {
  readonly retirementScenarios: Pick<
    RetirementScenarioRepository,
    "countByUser" | "clearDefaultByUser" | "save"
  >;
}

export interface CreateRetirementScenarioDeps {
  readonly unitOfWork: UnitOfWork<CreateRetirementScenarioRepos>;
  readonly clock: Clock;
}

export class CreateRetirementScenarioUseCase {
  private readonly deps: CreateRetirementScenarioDeps;

  constructor(deps: CreateRetirementScenarioDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: CreateRetirementScenarioInput,
  ): Promise<RetirementScenarioDto> {
    const parsed = CreateRetirementScenarioInputSchema.parse(input);
    const nowIso = this.deps.clock.nowIso();

    const scenario = createRetirementScenario({
      id: crypto.randomUUID(),
      userId,
      name: parsed.name,
      isDefault: parsed.isDefault,
      currentAge: parsed.currentAge,
      targetRetirementAge: parsed.targetRetirementAge,
      horizonAge: parsed.horizonAge,
      initialLiquidCapitalCents: parsed.initialLiquidCapitalCents,
      includeIlliquidAssets: parsed.includeIlliquidAssets,
      monthlyContributionCents: parsed.monthlyContributionCents,
      monthlyRetirementExpenseCents: parsed.monthlyRetirementExpenseCents,
      publicPensionMonthlyNetCents: parsed.publicPensionMonthlyNetCents,
      publicPensionStartAge: parsed.publicPensionStartAge,
      marketProfile: parsed.marketProfile,
      customRealReturnBps: parsed.customRealReturnBps,
      withdrawalTaxRateBps: parsed.withdrawalTaxRateBps,
      referenceInflationBps: parsed.referenceInflationBps,
      events: parsed.events,
      nowIso,
    });

    await this.deps.unitOfWork.run(async (repos) => {
      const existingCount =
        await repos.retirementScenarios.countByUser(userId);
      if (existingCount >= MAX_RETIREMENT_SCENARIOS) {
        throw new ValidationError(
          `No puedes guardar más de ${MAX_RETIREMENT_SCENARIOS} escenarios de jubilación.`,
          { field: "scenarios", maxItems: MAX_RETIREMENT_SCENARIOS },
        );
      }
      if (scenario.isDefault) {
        await repos.retirementScenarios.clearDefaultByUser(userId);
      }
      await repos.retirementScenarios.save(userId, scenario);
    });

    return parseOutputDto(
      RetirementScenarioDtoSchema,
      toRetirementScenarioDto(scenario),
    );
  }
}
