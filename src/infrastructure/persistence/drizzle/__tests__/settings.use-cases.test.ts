import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GetSettingsUseCase,
  UpdateSettingsUseCase,
} from "@/application/use-cases/settings";
import { ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

const USER_A = "user-s22-a";
const USER_B = "user-s22-b";

describe("Casos de uso GetSettings y UpdateSettings sobre SQLite :memory: (S22)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("GetSettings devuelve defaults sin escribir en BD cuando no existe fila previa para el usuario", async () => {
    const getSettings = new GetSettingsUseCase(
      container.repositories.appSettings,
      clock,
    );

    const dto = await getSettings.execute(USER_A);

    expect(dto).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
      lastBackupAt: null,
      updatedAt: "2026-11-15T10:00:00.000Z",
    });

    const persisted = await container.repositories.appSettings.findByUserId(
      USER_A,
    );
    expect(persisted).toBeNull();
  });

  it("UpdateSettings rechaza anomalyThresholdPct < 5, > 100, decimal o payload vacío con ValidationError", async () => {
    const updateSettings = new UpdateSettingsUseCase(
      container.repositories.appSettings,
      clock,
    );

    await expect(
      updateSettings.execute(USER_A, { anomalyThresholdPct: 4 }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      updateSettings.execute(USER_A, { anomalyThresholdPct: 101 }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      updateSettings.execute(USER_A, { anomalyThresholdPct: 12.5 }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(updateSettings.execute(USER_A, {})).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it("UpdateSettings actualiza preferencias, conserva lastBackupAt y mantiene aislamiento por userId", async () => {
    const getSettings = new GetSettingsUseCase(
      container.repositories.appSettings,
      clock,
    );
    const updateSettings = new UpdateSettingsUseCase(
      container.repositories.appSettings,
      clock,
    );

    // Registro previo de USER_A con lastBackupAt
    await container.repositories.appSettings.upsert(USER_A, {
      userId: USER_A,
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
      lastBackupAt: "2026-11-01T08:30:00.000Z",
      updatedAt: "2026-11-01T08:30:00.000Z",
    });

    // Registro independiente de USER_B
    await container.repositories.appSettings.upsert(USER_B, {
      userId: USER_B,
      currency: "EUR",
      anomalyThresholdPct: 50,
      anomalyAlertsEnabled: false,
      lastBackupAt: null,
      updatedAt: "2026-11-02T09:00:00.000Z",
    });

    clock.setIso("2026-11-20T14:00:00.000Z");

    const updated = await updateSettings.execute(USER_A, {
      anomalyThresholdPct: 15,
      anomalyAlertsEnabled: false,
    });

    expect(updated).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 15,
      anomalyAlertsEnabled: false,
      lastBackupAt: "2026-11-01T08:30:00.000Z",
      updatedAt: "2026-11-20T14:00:00.000Z",
    });

    // Lectura posterior de USER_A
    expect(await getSettings.execute(USER_A)).toEqual(updated);

    // USER_B permanece intacto
    expect(await getSettings.execute(USER_B)).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 50,
      anomalyAlertsEnabled: false,
      lastBackupAt: null,
      updatedAt: "2026-11-02T09:00:00.000Z",
    });

    // Actualización parcial posterior (solo un campo)
    clock.setIso("2026-11-21T16:00:00.000Z");
    const partial = await updateSettings.execute(USER_A, {
      anomalyAlertsEnabled: true,
    });
    expect(partial).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 15,
      anomalyAlertsEnabled: true,
      lastBackupAt: "2026-11-01T08:30:00.000Z",
      updatedAt: "2026-11-21T16:00:00.000Z",
    });
  });
});
