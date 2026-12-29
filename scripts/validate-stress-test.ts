import type { AppContainer } from "@/infrastructure/di/container";
import type { BackupFileV7Dto } from "@/shared/contracts/backup.contract";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

export async function validateStressTestSampleData(params: {
  readonly container: AppContainer;
  readonly userId: string;
  readonly backup: BackupFileV7Dto;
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

  console.log(
    `[OK] Test de Estrés Spec 21 (S59): ${persistedAssumptions.length} supuestos (auto/proxy/manual) y ${persistedCrises.length} crisis personalizadas EUR verificadas`,
  );
}
