import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  ExecuteMonthlyCloseUseCase,
  type ExecuteMonthlyCloseRepositories,
} from "@/application/use-cases/monthly-close/ExecuteMonthlyClose";
import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { ConflictError } from "@/domain/errors/DomainError";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import {
  monthlyFlows,
  valuations,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s16-a";

describe("ExecuteMonthlyCloseUseCase (entidades archivadas y rollback real)", () => {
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

  it("lanza ConflictError ante vehículo archivado (incluyendo liquidado en el mismo mes) o cuenta archivada antes de targetMonth", async () => {
    const checking = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Principal",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-09",
      },
    );
    const archivedAcc = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Cerrada",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-09",
      },
    );
    const liquidatedVeh = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Fondo Liquidado",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-09",
      },
    );

    clock.setIso("2026-09-25T10:00:00.000Z");
    await container.useCases.accounts.archive.execute(USER_A, archivedAcc.id);

    clock.setIso("2026-11-10T10:00:00.000Z");
    await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-11-10",
      type: "sell",
      sourceVehicleId: liquidatedVeh.id,
      targetAccountId: checking.id,
      amountCents: 520_000,
      isFullLiquidation: true,
    });

    await expect(
      container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: checking.id,
            incomeCents: 100_000,
            expenseCents: 50_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: liquidatedVeh.id,
            totalValueCents: 100_000,
          },
        ],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: archivedAcc.id,
            incomeCents: 10_000,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Verificamos que la valoración de liquidación (0 €) sigue intacta y ningún flujo se cerró
    const liqVal =
      await container.repositories.valuations.findByVehicleAndMonth(
        USER_A,
        liquidatedVeh.id,
        "2026-11",
      );
    expect(liqVal?.totalValueCents).toBe(0);
    expect(
      await container.repositories.monthlyFlows.findAll(USER_A),
    ).toHaveLength(0);
  });

  it("ROLLBACK REAL: si falla al guardar la segunda valoración, revierte 100% los flujos cerrados, la primera valoración y la sincronización de vehicles en SQLite", async () => {
    const accountNoDraft = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Sin Borrador",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 200_000,
        startMonth: "2026-10",
      },
    );
    const accountWithDraft = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Con Borrador",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 500_000,
        startMonth: "2026-10",
      },
    );

    // Guardamos un borrador abierto previo (isClosed = false) en accountWithDraft
    await container.repositories.monthlyFlows.upsert(
      USER_A,
      createMonthlyFlow({
        id: "draft-flow-2026-11",
        userId: USER_A,
        accountId: accountWithDraft.id,
        yearMonth: "2026-11",
        incomeCents: 10_000,
        expenseCents: 2_000,
        adjustmentCents: 0,
        isClosed: false,
        nowIso: "2026-11-10T10:00:00.000Z",
      }),
    );

    const vehicle1 = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Fondo 1",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_000_000,
        startMonth: "2026-10",
        infoUnits: "100",
        infoUnitPriceCents: 10_000,
      },
    );
    const vehicle2 = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Fondo 2",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 500_000,
        startMonth: "2026-10",
      },
    );

    const originalVehicle1InfoUpdatedAt = vehicle1.infoUpdatedAt;
    clock.setIso("2026-11-30T22:00:00.000Z");

    let flowsUpsertedCount = 0;
    let valuationUpsertAttempt = 0;
    let vehicle1Updated = false;

    const failingUnitOfWork =
      new DrizzleUnitOfWork<ExecuteMonthlyCloseRepositories>(
        container.db,
        (tx) => {
          const flowRepo = new DrizzleMonthlyFlowRepository(tx);
          const valRepo = new DrizzleValuationRepository(tx);
          const vehRepo = new DrizzleVehicleRepository(tx);

          return {
            accounts: new DrizzleAccountRepository(tx),
            monthlyFlows: {
              findUpToMonth: (uid, ym) => flowRepo.findUpToMonth(uid, ym),
              upsert: async (uid, flow) => {
                await flowRepo.upsert(uid, flow);
                flowsUpsertedCount += 1;
              },
            },
            vehicles: {
              findAll: (uid, filters) => vehRepo.findAll(uid, filters),
              update: async (uid, vehicle) => {
                await vehRepo.update(uid, vehicle);
                if (vehicle.id === vehicle1.id) {
                  vehicle1Updated = true;
                }
              },
            },
            valuations: {
              findAll: (uid) => valRepo.findAll(uid),
              findLatestByVehicle: (uid, vid) =>
                valRepo.findLatestByVehicle(uid, vid),
              upsert: async (uid, valuation) => {
                valuationUpsertAttempt += 1;
                if (valuationUpsertAttempt === 2) {
                  throw new Error(
                    "Fallo controlado al guardar segunda valoración",
                  );
                }
                await valRepo.upsert(uid, valuation);
              },
            },
            transactions: new DrizzleCapitalTransactionRepository(tx),
            appSettings: new DrizzleAppSettingsRepository(tx),
          };
        },
      );

    const useCase = new ExecuteMonthlyCloseUseCase(failingUnitOfWork, clock);

    await expect(
      useCase.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: accountNoDraft.id,
            incomeCents: 250_000,
            expenseCents: 150_000,
            adjustmentCents: 0,
          },
          {
            accountId: accountWithDraft.id,
            incomeCents: 50_000,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: vehicle1.id,
            totalValueCents: 1_150_000,
            infoUnits: "100",
            infoUnitPriceCents: 11_500,
          },
          {
            vehicleId: vehicle2.id,
            totalValueCents: 540_000,
          },
        ],
      }),
    ).rejects.toThrow("Fallo controlado al guardar segunda valoración");

    // Confirmamos que antes del fallo las escrituras sí se ejecutaron dentro de la transacción
    expect(flowsUpsertedCount).toBe(2);
    expect(valuationUpsertAttempt).toBe(2);
    expect(vehicle1Updated).toBe(true);

    // Verificación real sobre SQLite tras rollback:
    // 1. monthly_flows: ninguna fila cerrada; solo permanece intacto el borrador abierto previo
    const flowRows = await container.db
      .select()
      .from(monthlyFlows)
      .where(eq(monthlyFlows.userId, USER_A));
    expect(flowRows).toHaveLength(1);
    expect(flowRows[0]).toMatchObject({
      id: "draft-flow-2026-11",
      accountId: accountWithDraft.id,
      incomeCents: 10_000,
      expenseCents: 2_000,
      isClosed: false,
    });

    // 2. valuations: 0 filas persistidas (ni siquiera la 1.ª valoración)
    const valRows = await container.db
      .select()
      .from(valuations)
      .where(eq(valuations.userId, USER_A));
    expect(valRows).toHaveLength(0);

    // 3. vehicles: vehicle1 conserva intactos sus datos informativos previos
    const vehicle1After = await container.repositories.vehicles.findById(
      USER_A,
      vehicle1.id,
    );
    expect(vehicle1After?.infoUnits).toBe("100");
    expect(vehicle1After?.infoUnitPriceCents).toBe(10_000);
    expect(vehicle1After?.infoUpdatedAt).toBe(originalVehicle1InfoUpdatedAt);
  });
});
