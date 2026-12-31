import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import {
  createRetirementScenario,
  type RetirementScenario,
} from "@/domain/entities/RetirementScenario";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { RetirementScenarioRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { UuidParamSchema } from "@/shared/contracts/common.contract";
import {
  RetirementScenarioDtoSchema,
  UpdateRetirementScenarioInputSchema,
  type RetirementScenarioDto,
  type UpdateRetirementScenarioInput,
} from "@/shared/contracts/retirement.contract";
import { toRetirementScenarioDto } from "./retirement-dto.mappers";

export interface UpdateRetirementScenarioRepos {
  readonly retirementScenarios: Pick<
    RetirementScenarioRepository,
    "findById" | "clearDefaultByUser" | "update"
  >;
}

export interface UpdateRetirementScenarioDeps {
  readonly unitOfWork: UnitOfWork<UpdateRetirementScenarioRepos>;
  readonly clock: Clock;
}

function resolveUpdatedCustomRealReturnBps(
  existing: RetirementScenario,
  parsed: UpdateRetirementScenarioInput,
): number | null {
  if (parsed.customRealReturnBps !== undefined) {
    return parsed.customRealReturnBps;
  }
  if (parsed.marketProfile !== undefined && parsed.marketProfile !== "custom") {
    return null;
  }
  return existing.customRealReturnBps;
}

export class UpdateRetirementScenarioUseCase {
  private readonly deps: UpdateRetirementScenarioDeps;

  constructor(deps: UpdateRetirementScenarioDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    scenarioId: string,
    input: UpdateRetirementScenarioInput,
  ): Promise<RetirementScenarioDto> {
    const validScenarioId = UuidParamSchema.parse(scenarioId);
    const parsed = UpdateRetirementScenarioInputSchema.parse(input);
    const updatedAt = this.deps.clock.nowIso();

    const updated = await this.deps.unitOfWork.run(async (repos) => {
      const existing = await repos.retirementScenarios.findById(
        userId,
        validScenarioId,
      );
      if (existing === null) {
        throw new NotFoundError("Escenario de jubilación no encontrado.", {
          scenarioId: validScenarioId,
        });
      }

      const nextScenario = createRetirementScenario({
        id: existing.id,
        userId,
        name: parsed.name ?? existing.name,
        isDefault: parsed.isDefault ?? existing.isDefault,
        currentAge: parsed.currentAge ?? existing.currentAge,
        targetRetirementAge:
          parsed.targetRetirementAge ?? existing.targetRetirementAge,
        horizonAge: parsed.horizonAge ?? existing.horizonAge,
        initialLiquidCapitalCents:
          parsed.initialLiquidCapitalCents !== undefined
            ? parsed.initialLiquidCapitalCents
            : existing.initialLiquidCapitalCents,
        includeIlliquidAssets:
          parsed.includeIlliquidAssets ?? existing.includeIlliquidAssets,
        monthlyContributionCents:
          parsed.monthlyContributionCents ?? existing.monthlyContributionCents,
        monthlyRetirementExpenseCents:
          parsed.monthlyRetirementExpenseCents ??
          existing.monthlyRetirementExpenseCents,
        publicPensionMonthlyNetCents:
          parsed.publicPensionMonthlyNetCents ??
          existing.publicPensionMonthlyNetCents,
        publicPensionStartAge:
          parsed.publicPensionStartAge ?? existing.publicPensionStartAge,
        marketProfile: parsed.marketProfile ?? existing.marketProfile,
        customRealReturnBps: resolveUpdatedCustomRealReturnBps(
          existing,
          parsed,
        ),
        withdrawalTaxRateBps:
          parsed.withdrawalTaxRateBps ?? existing.withdrawalTaxRateBps,
        referenceInflationBps:
          parsed.referenceInflationBps ?? existing.referenceInflationBps,
        events: parsed.events ?? existing.events,
        createdAt: existing.createdAt,
        updatedAt,
      });

      if (nextScenario.isDefault) {
        await repos.retirementScenarios.clearDefaultByUser(
          userId,
          nextScenario.id,
        );
      }
      await repos.retirementScenarios.update(userId, nextScenario);
      return nextScenario;
    });

    return parseOutputDto(
      RetirementScenarioDtoSchema,
      toRetirementScenarioDto(updated),
    );
  }
}
