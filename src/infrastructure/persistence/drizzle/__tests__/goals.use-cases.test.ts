import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CreateGoalUseCase,
  DeleteGoalUseCase,
  GetAnnualGoalsUseCase,
  UpdateGoalUseCase,
} from "@/application/use-cases/goals";
import { createAnnualGoal } from "@/domain/entities/AnnualGoal";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_ID = "user-a";
const OTHER_USER_ID = "user-b";
const MISSING_UUID = "99999999-9999-4999-8999-999999999999";

describe("Casos de uso de Objetivos Anuales + DrizzleAnnualGoalRepository sobre SQLite :memory: (S18)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let goalRepo: DrizzleAnnualGoalRepository;
  let getAnnualGoals: GetAnnualGoalsUseCase;
  let createGoal: CreateGoalUseCase;
  let updateGoal: UpdateGoalUseCase;
  let deleteGoal: DeleteGoalUseCase;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });

    goalRepo = new DrizzleAnnualGoalRepository(container.db);
    getAnnualGoals = new GetAnnualGoalsUseCase(
      goalRepo,
      container.repositories.accounts,
      container.repositories.monthlyFlows,
      container.repositories.vehicles,
      container.repositories.valuations,
      container.repositories.transactions,
      clock,
    );
    createGoal = new CreateGoalUseCase(
      goalRepo,
      container.repositories.accounts,
      container.repositories.monthlyFlows,
      container.repositories.vehicles,
      container.repositories.valuations,
      container.repositories.transactions,
      clock,
    );
    updateGoal = new UpdateGoalUseCase(
      goalRepo,
      container.repositories.accounts,
      container.repositories.monthlyFlows,
      container.repositories.vehicles,
      container.repositories.valuations,
      container.repositories.transactions,
      clock,
    );
    deleteGoal = new DeleteGoalUseCase(goalRepo);
  });

  afterEach(async () => {
    await container.close();
  });

  it("CreateGoal valida existencia y pertenencia de scopeIds (accounts y vehicles) lanzando NotFoundError sin persistir", async () => {
    const foreignAccount = await container.useCases.accounts.create.execute(
      OTHER_USER_ID,
      {
        name: "Cuenta Ajena",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      },
    );
    const foreignVehicle = await container.useCases.vehicles.create.execute(
      OTHER_USER_ID,
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 200_000,
        startMonth: "2026-01",
      },
    );

    await expect(
      createGoal.execute(USER_ID, {
        year: 2026,
        name: "Ahorro cuenta inexistente",
        type: "annual_savings",
        scope: "accounts",
        scopeIds: [MISSING_UUID],
        targetCents: 500_000,
      }),
    ).rejects.toThrow(NotFoundError);

    await expect(
      createGoal.execute(USER_ID, {
        year: 2026,
        name: "Ahorro cuenta ajena",
        type: "annual_savings",
        scope: "accounts",
        scopeIds: [foreignAccount.id],
        targetCents: 500_000,
      }),
    ).rejects.toThrow(NotFoundError);

    await expect(
      createGoal.execute(USER_ID, {
        year: 2026,
        name: "Meta vehículo inexistente",
        type: "net_worth_target",
        scope: "vehicles",
        scopeIds: [MISSING_UUID],
        targetCents: 1_000_000,
      }),
    ).rejects.toThrow(NotFoundError);

    await expect(
      createGoal.execute(USER_ID, {
        year: 2026,
        name: "Meta vehículo ajeno",
        type: "net_worth_target",
        scope: "vehicles",
        scopeIds: [foreignVehicle.id],
        targetCents: 1_000_000,
      }),
    ).rejects.toThrow(NotFoundError);

    expect(await goalRepo.findAll(USER_ID)).toHaveLength(0);
  });

  it("GetAnnualGoals evalúa en vivo flujos, transacciones y valoraciones reales de SQLite con scopeLabels y summary exactos", async () => {
    const checking = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Nómina",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 1_000_000,
      startMonth: "2026-01",
    });
    const fund = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Vanguard Global Stock",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 2_000_000,
      startMonth: "2026-01",
    });

    // Flujos en 2026-02 y 2026-05 -> ingresos 800k, gastos 300k => ahorro neto 500k
    await container.useCases.monthlyFlows.upsert.execute(
      USER_ID,
      checking.id,
      "2026-02",
      { incomeCents: 400_000, expenseCents: 150_000, adjustmentCents: 0 },
    );
    await container.useCases.monthlyFlows.upsert.execute(
      USER_ID,
      checking.id,
      "2026-05",
      { incomeCents: 400_000, expenseCents: 150_000, adjustmentCents: 0 },
    );

    // Compra al fondo de 250k en 2026-03 (reduce liquidez en 250k -> liquidez = 1M + 500k - 250k = 1.250k)
    await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-03-10",
      type: "buy",
      sourceAccountId: checking.id,
      targetVehicleId: fund.id,
      amountCents: 250_000,
    });

    // Valoración abril del fondo: 2.800k (carry-forward hasta junio) -> patrimonio global = 1.250k + 2.800k = 4.050k
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      fund.id,
      "2026-04",
      { totalValueCents: 2_800_000 },
    );

    clock.setIso("2026-06-01T10:00:00.000Z");
    const g1 = await createGoal.execute(USER_ID, {
      year: 2026,
      name: "Ahorro anual 2026",
      type: "annual_savings",
      scope: "global",
      targetCents: 1_200_000,
      priorAccumulatedCents: 200_000, // 500k + 200k = 700k (58.3% -> ahead)
    });
    expect(g1.currentCents).toBe(700_000);
    expect(g1.status).toBe("ahead");
    expect(g1.scopeLabels).toEqual(["Global"]);

    clock.setIso("2026-06-02T10:00:00.000Z");
    const g2 = await createGoal.execute(USER_ID, {
      year: 2026,
      name: "Patrimonio 40k",
      type: "net_worth_target",
      scope: "global",
      targetCents: 4_000_000, // 4.050k >= 4.000k -> completed
    });
    expect(g2.currentCents).toBe(4_050_000);
    expect(g2.status).toBe("completed");
    expect(g2.projectedYearEndCents).toBeNull();

    clock.setIso("2026-06-03T10:00:00.000Z");
    const g3 = await createGoal.execute(USER_ID, {
      year: 2026,
      name: "Techo gasto nómina",
      type: "spending_cap",
      scope: "accounts",
      scopeIds: [checking.id],
      targetCents: 400_000, // 300k / 400k = 75% en junio (expected 50%) -> warning
    });
    expect(g3.currentCents).toBe(300_000);
    expect(g3.status).toBe("warning");
    expect(g3.scopeLabels).toEqual(["Cuenta Nómina"]);

    // Objetivo de otro usuario y de otro año no deben contaminar
    await createGoal.execute(OTHER_USER_ID, {
      year: 2026,
      name: "Objetivo ajeno",
      type: "annual_savings",
      scope: "global",
      targetCents: 100_000,
    });
    await createGoal.execute(USER_ID, {
      year: 2025,
      name: "Objetivo pasado",
      type: "annual_savings",
      scope: "global",
      targetCents: 100_000,
    });

    clock.setIso("2026-06-15T10:00:00.000Z");
    const response = await getAnnualGoals.execute(USER_ID);

    expect(response.year).toBe(2026);
    expect(response.monthsElapsed).toBe(6);
    expect(response.expectedPaceRatio).toBe(0.5);
    expect(response.goals.map((g) => g.id)).toEqual([g1.id, g2.id, g3.id]);
    expect(response.summary).toEqual({
      totalCount: 3,
      onTrackOrCompletedCount: 2,
      attentionNeededCount: 1,
    });

    const allUserGoals = await goalRepo.findAll(USER_ID);
    expect(allUserGoals).toHaveLength(4);
    expect(allUserGoals[0]?.year).toBe(2025);
  });

  it("UpdateGoal y DeleteGoal respetan aislamiento por userId, revalidan matriz/scopeIds y actualizan SQLite", async () => {
    const acc = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Ahorro",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 500_000,
      startMonth: "2026-01",
    });

    const created = await createGoal.execute(USER_ID, {
      year: 2026,
      name: "Ahorro inicial",
      type: "annual_savings",
      scope: "global",
      targetCents: 1_000_000,
      priorAccumulatedCents: 100_000,
    });

    // Otro usuario no puede actualizar ni eliminar
    await expect(
      updateGoal.execute(OTHER_USER_ID, created.id, { name: "Secuestro" }),
    ).rejects.toThrow(NotFoundError);
    await expect(
      deleteGoal.execute(OTHER_USER_ID, created.id),
    ).rejects.toThrow(NotFoundError);

    // Cambio incompatible (net_worth_target conservando priorAccumulatedCents > 0) -> ValidationError
    await expect(
      updateGoal.execute(USER_ID, created.id, { type: "net_worth_target" }),
    ).rejects.toThrow(ValidationError);

    // Cambio a cuenta inexistente -> NotFoundError
    await expect(
      updateGoal.execute(USER_ID, created.id, {
        scope: "accounts",
        scopeIds: [MISSING_UUID],
      }),
    ).rejects.toThrow(NotFoundError);

    // Cambio válido a net_worth_target en cuenta existente limpiando priorAccumulatedCents
    clock.setIso("2026-06-20T12:00:00.000Z");
    const updated = await updateGoal.execute(USER_ID, created.id, {
      name: "Colchón emergencia",
      type: "net_worth_target",
      scope: "accounts",
      scopeIds: [acc.id],
      priorAccumulatedCents: 0,
      targetCents: 1_000_000,
    });

    expect(updated.name).toBe("Colchón emergencia");
    expect(updated.type).toBe("net_worth_target");
    expect(updated.scope).toBe("accounts");
    expect(updated.scopeIds).toEqual([acc.id]);
    expect(updated.scopeLabels).toEqual(["Cuenta Ahorro"]);
    expect(updated.currentCents).toBe(500_000);
    expect(updated.projectedYearEndCents).toBeNull();
    expect(updated.status).toBe("on_track");
    expect(updated.updatedAt).toBe("2026-06-20T12:00:00.000Z");

    // Borrado físico
    await deleteGoal.execute(USER_ID, created.id);
    expect(await goalRepo.findById(USER_ID, created.id)).toBeNull();

    // Segundo borrado -> NotFoundError
    await expect(deleteGoal.execute(USER_ID, created.id)).rejects.toThrow(
      NotFoundError,
    );
  });

  it("DrizzleAnnualGoalRepository revierte escrituras en rollback real de DrizzleUnitOfWork", async () => {
    const uow = new DrizzleUnitOfWork(container.db, (tx) => ({
      goals: new DrizzleAnnualGoalRepository(tx),
    }));

    const goal = createAnnualGoal({
      id: "44444444-4444-4444-8444-444444444444",
      userId: USER_ID,
      year: 2026,
      name: "Objetivo rollback",
      type: "annual_savings",
      scope: "global",
      scopeIds: [],
      targetCents: 100_000,
      priorAccumulatedCents: 0,
      nowIso: clock.nowIso(),
    });

    await expect(
      uow.run(async (repos) => {
        await repos.goals.save(USER_ID, goal);
        throw new Error("Fallo forzado para rollback");
      }),
    ).rejects.toThrow("Fallo forzado para rollback");

    expect(await goalRepo.findById(USER_ID, goal.id)).toBeNull();
  });
});
