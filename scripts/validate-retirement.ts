import type { AppContainer } from "@/infrastructure/di/container";
import type {
  BackupFileV9Dto,
  BackupFileV10Dto,
  BackupFileV11Dto,
} from "@/shared/contracts/backup.contract";
import {
  EvaluateRetirementResponseSchema,
  GetRetirementDefaultsResponseSchema,
  type RetirementScenarioDto,
  type RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function toScenarioParams(
  scenario: RetirementScenarioDto,
): RetirementScenarioParamsDto {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...params } =
    scenario;
  return params;
}

export async function validateRetirementSampleData(params: {
  readonly container: AppContainer;
  readonly userId: string;
  readonly backup: BackupFileV9Dto | BackupFileV10Dto | BackupFileV11Dto;
  readonly assertNoBadNumbers: (value: unknown, pathLabel: string) => void;
}): Promise<void> {
  const { container, userId, backup, assertNoBadNumbers } = params;

  const storedScenarios =
    await container.useCases.retirement.listScenarios.execute(userId);
  assertNoBadNumbers(storedScenarios, "retirement.listScenarios");

  assert(
    storedScenarios.scenarios.length ===
      backup.data.retirementScenarios.length,
    `Esperados ${backup.data.retirementScenarios.length} escenarios de jubilación, recibidos ${storedScenarios.scenarios.length}`,
  );
  assert(
    storedScenarios.scenarios[0]?.isDefault === true,
    "El primer escenario ordenado debe ser el predeterminado (isDefault=true)",
  );

  const defaults =
    await container.useCases.retirement.getDefaults.execute(userId);
  assertNoBadNumbers(defaults, "retirement.getDefaults");
  GetRetirementDefaultsResponseSchema.parse(defaults);

  assert(
    defaults.initialLiquidCapitalCents > 0 &&
      defaults.closedMonthsSampleCount > 0,
    "GetRetirementDefaults debe devolver capital líquido positivo y muestra de meses cerrados > 0 en el dataset 5y",
  );
  assert(
    defaults.presets.prudent.realReturnBps <
      defaults.presets.base.realReturnBps &&
      defaults.presets.base.realReturnBps <
        defaults.presets.optimistic.realReturnBps,
    "Los presets de rentabilidad real deben cumplir prudente < base < optimista",
  );

  const scenarioA = storedScenarios.scenarios[0];
  const scenarioB = storedScenarios.scenarios[1] ?? null;
  assert(
    scenarioA !== undefined,
    "Debe existir al menos un escenario de jubilación en el dataset 5y",
  );

  const evaluation = await container.useCases.retirement.evaluate.execute(
    userId,
    {
      scenarioA: toScenarioParams(scenarioA),
      scenarioB: scenarioB !== null ? toScenarioParams(scenarioB) : null,
      includeStressTest: true,
    },
  );
  assertNoBadNumbers(evaluation, "retirement.evaluate");
  EvaluateRetirementResponseSchema.parse(evaluation);

  assert(
    evaluation.projectionA.annualSeries.length > 0,
    "EvaluateRetirement debe generar serie anual no vacía para el escenario A",
  );
  assert(
    evaluation.projectionA.stressTest !== null &&
      evaluation.projectionA.stressTest.fanSeries.length ===
        evaluation.projectionA.annualSeries.length,
    "EvaluateRetirement con includeStressTest=true debe generar abanico Monte Carlo completo",
  );
  if (scenarioB !== null) {
    assert(
      evaluation.projectionB !== null && evaluation.comparisonDelta !== null,
      "EvaluateRetirement con escenario B debe devolver projectionB y comparisonDelta",
    );
  }

  const converted = container.useCases.retirement.convertPension.execute({
    grossMonthly14PaymentsCents: 195_000,
    estimatedIrpfBps: 1400,
  });
  assertNoBadNumbers(converted, "retirement.convertPension");
  assert(
    converted.netMonthly12PaymentsCents === 195_650,
    `ConvertRetirementPension esperado 195650, recibido ${converted.netMonthly12PaymentsCents}`,
  );

  console.log(
    `[OK] Plan de Jubilación Spec 23: ${storedScenarios.scenarios.length} escenarios (default="${scenarioA.name}"), GetDefaults, Evaluate (A vs. B + Monte Carlo) y ConvertPension verificados`,
  );
}
