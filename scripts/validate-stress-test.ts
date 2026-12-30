import type { AppContainer } from "@/infrastructure/di/container";
import type {
  BackupFileV7Dto,
  BackupFileV8Dto,
  BackupFileV9Dto,
  BackupFileV10Dto,
  BackupFileV11Dto,
} from "@/shared/contracts/backup.contract";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

export async function validateStressTestSampleData(params: {
  readonly container: AppContainer;
  readonly userId: string;
  readonly backup:
    | BackupFileV7Dto
    | BackupFileV8Dto
    | BackupFileV9Dto
    | BackupFileV10Dto
    | BackupFileV11Dto;
  readonly assertNoBadNumbers: (value: unknown, pathLabel: string) => void;
}): Promise<void> {
  const { container, userId, backup, assertNoBadNumbers } = params;

  const modes = new Set(
    backup.data.stressTestAssumptions.map((item) => item.mode),
  );
  for (const mode of ["auto", "proxy", "manual"] as const) {
    assert(
      modes.has(mode),
      `El backup v7 debe incluir supuestos de test de estrés en modo "${mode}"`,
    );
  }

  assert(
    backup.data.stressTestCustomCrises.length >= 2,
    `Se esperaban >= 2 episodios personalizados en el backup v7, recibidos ${backup.data.stressTestCustomCrises.length}`,
  );

  const persistedAssumptions =
    await container.repositories.stressTestAssumptions.findAll(userId);
  const persistedCrises =
    await container.repositories.stressTestCustomCrises.findAll(userId);

  assertNoBadNumbers(persistedAssumptions, "stressTest.assumptions");
  assertNoBadNumbers(persistedCrises, "stressTest.customCrises");

  assert(
    persistedAssumptions.length === backup.data.stressTestAssumptions.length,
    `Desajuste en stressTestAssumptions persistidos (${persistedAssumptions.length} vs ${backup.data.stressTestAssumptions.length})`,
  );
  assert(
    persistedCrises.length === backup.data.stressTestCustomCrises.length,
    `Desajuste en stressTestCustomCrises persistidos (${persistedCrises.length} vs ${backup.data.stressTestCustomCrises.length})`,
  );

  for (const crisis of persistedCrises) {
    assert(
      crisis.msciWorldDrawdownBps < 0 && crisis.troughMonth >= crisis.peakMonth,
      `Crisis personalizada "${crisis.name}" inconsistente tras importación`,
    );
  }

  const evalDefault = await container.useCases.stressTest.evaluate.execute(
    userId,
    { shockBps: -2000 },
  );
  assertNoBadNumbers(evalDefault, "stressTest.evaluate.default");

  assert(
    evalDefault.hasData && evalDefault.sensitivity.analyzedPortfolioCents > 0,
    "EvaluateStressTest debe devolver hasData=true y patrimonio positivo en el dataset 5y",
  );
  assert(
    evalDefault.episodes.length === 4 + persistedCrises.length,
    `Se esperaban ${4 + persistedCrises.length} episodios (4 curados + personalizados), recibidos ${evalDefault.episodes.length}`,
  );

  const sumVehicleImpact = evalDefault.sensitivity.vehicles.reduce(
    (acc, vehicle) => acc + vehicle.estimatedImpactCents,
    0,
  );
  assert(
    sumVehicleImpact === evalDefault.sensitivity.estimatedImpactCents,
    `La suma de impactos de vehículos (${sumVehicleImpact}) no cuadra con estimatedImpactCents (${evalDefault.sensitivity.estimatedImpactCents})`,
  );

  const sumBucketCurrent = evalDefault.sensitivity.buckets.reduce(
    (acc, bucket) => acc + bucket.currentValueCents,
    0,
  );
  assert(
    sumBucketCurrent === evalDefault.sensitivity.analyzedPortfolioCents,
    `La suma de cubos (${sumBucketCurrent}) no cuadra con analyzedPortfolioCents (${evalDefault.sensitivity.analyzedPortfolioCents})`,
  );

  const resolvedSources = new Set(
    evalDefault.sensitivity.vehicles.map((vehicle) => vehicle.resolvedSource),
  );
  assert(
    resolvedSources.has("manual_override") &&
      resolvedSources.has("category_proxy"),
    "EvaluateStressTest debe resolver al menos manual_override y category_proxy en el dataset 5y",
  );

  const firstCustom = persistedCrises[0];
  assert(firstCustom !== undefined, "Debe existir al menos una crisis personalizada");
  const evalCustom = await container.useCases.stressTest.evaluate.execute(
    userId,
    {
      shockBps: -3000,
      crisisId: firstCustom.id,
      customMonthlyExpenseCents: 250_000,
    },
  );
  assertNoBadNumbers(evalCustom, "stressTest.evaluate.custom");
  assert(
    evalCustom.crisisReplay.activeEpisode.id === firstCustom.id &&
      !evalCustom.crisisReplay.activeEpisode.isSystem,
    "El replay con crisis personalizada no seleccionó el episodio solicitado",
  );
  assert(
    evalCustom.runway.isCustomMonthlyExpense &&
      evalCustom.runway.effectiveMonthlyExpenseCents === 250_000,
    "El override de gasto mensual de referencia del colchón no se aplicó correctamente",
  );

  console.log(
    `[OK] Test de Estrés Spec 21: ${persistedAssumptions.length} supuestos, ${persistedCrises.length} crisis personalizadas, EvaluateStressTest (-20%/-30%, replay personalizado, colchón y cuadre al céntimo) verificados`,
  );
}
