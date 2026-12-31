import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { buildRetirementPatrimonialSnapshot } from "@/domain/services/retirement/retirement-defaults";
import { resolveStressStatus } from "@/domain/services/retirement/retirement-diagnostic";
import { RetirementProjectionCalculator } from "@/domain/services/retirement/RetirementProjectionCalculator";
import { RetirementStressSimulator } from "@/domain/services/retirement/RetirementStressSimulator";
import {
  DEFAULT_RETIREMENT_STRESS_SEED,
  EvaluateRetirementInputSchema,
  EvaluateRetirementResponseSchema,
  type EvaluateRetirementInput,
  type EvaluateRetirementResponseDto,
  type RetirementScenarioParamsDto,
  type RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import {
  loadRetirementPatrimonialInput,
  type RetirementPatrimonialReadDeps,
} from "./retirement-snapshot.loader";

export type EvaluateRetirementProjectionDeps = RetirementPatrimonialReadDeps;

function enrichProjectionWithStress(
  projection: RetirementScenarioProjectionDto,
  scenario: RetirementScenarioParamsDto,
  seed: number,
): RetirementScenarioProjectionDto {
  const stressTest = RetirementStressSimulator.simulate({
    scenario,
    initialCapitalCents: projection.initialCapitalCents,
    initialCostBasisCents: projection.initialCostBasisCents,
    effectiveRealReturnBps: projection.effectiveRealReturnBps,
    annualVolatilityBps: projection.annualVolatilityBps,
    seed,
  });

  return {
    ...projection,
    stressTest,
    diagnostic: {
      ...projection.diagnostic,
      withdrawalAndStress: {
        ...projection.diagnostic.withdrawalAndStress,
        survivalProbabilityBps: stressTest.survivalProbabilityBps,
        stressStatus: resolveStressStatus(stressTest.survivalProbabilityBps),
      },
    },
  };
}

export class EvaluateRetirementProjectionUseCase {
  private readonly deps: EvaluateRetirementProjectionDeps;

  constructor(deps: EvaluateRetirementProjectionDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: EvaluateRetirementInput,
  ): Promise<EvaluateRetirementResponseDto> {
    const parsed = EvaluateRetirementInputSchema.parse(input);
    const patrimonialInput = await loadRetirementPatrimonialInput(
      this.deps,
      userId,
    );
    const snapshot = buildRetirementPatrimonialSnapshot(patrimonialInput);

    const evaluated = RetirementProjectionCalculator.evaluate({
      asOfMonth: patrimonialInput.asOfMonth,
      scenarioA: parsed.scenarioA,
      scenarioB: parsed.scenarioB,
      snapshot,
    });

    if (parsed.includeStressTest !== true) {
      return parseOutputDto(EvaluateRetirementResponseSchema, evaluated);
    }

    const seed = parsed.stressSeed ?? DEFAULT_RETIREMENT_STRESS_SEED;
    const projectionA = enrichProjectionWithStress(
      evaluated.projectionA,
      parsed.scenarioA,
      seed,
    );
    const projectionB =
      evaluated.projectionB !== null &&
      parsed.scenarioB !== undefined &&
      parsed.scenarioB !== null
        ? enrichProjectionWithStress(
            evaluated.projectionB,
            parsed.scenarioB,
            seed,
          )
        : null;

    return parseOutputDto(EvaluateRetirementResponseSchema, {
      ...evaluated,
      projectionA,
      projectionB,
    });
  }
}
