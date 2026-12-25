import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  SaveMonthlyCloseDraftUseCase,
  type SaveMonthlyCloseDraftRepositories,
} from "@/application/use-cases/monthly-close/SaveMonthlyCloseDraft";
import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";
import {
  ConflictError,
  NotFoundError,
} from "@/domain/errors/DomainError";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import {
  monthlyFlows,
  valuations,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-a";

describe("SaveMonthlyCloseDraftUseCase sobre SQLite :memory:", () => {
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

  it("guarda flujos abiertos (isClosed=false), preserva isClosed=true en meses cerrados y sincroniza vehicles solo si es el mes más reciente", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Principal",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-09",
    });
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "MSCI World",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2026-09",
    });

    // Guardar borrador para 2026-11 -> isClosed = false y sincroniza infoUnits en vehicle
    const savedNov = await container.useCases.monthlyClose.saveDraft.execute(
      USER_A,
      {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: account.id,
            incomeCents: 250_000,
            expenseCents: 120_000,
            adjustmentCents: 500,
          },
        ],
        valuations: [
          {
            vehicleId: vehicle.id,
            totalValueCents: 620_000,
            infoUnits: "50.25",
            infoUnitPriceCents: 12_338,
          },
        ],
      },
    );

    expect(savedNov).toEqual({
      yearMonth: "2026-11",
      savedFlowsCount: 1,
      savedValuationsCount: 1,
    });

    const novFlow =
      await container.repositories.monthlyFlows.findByAccountAndMonth(
        USER_A,
        account.id,
        "2026-11",
      );
    expect(novFlow?.isClosed).toBe(false);
    expect(novFlow?.incomeCents).toBe(250_000);

    const syncedVehicle = await container.repositories.vehicles.findById(
      USER_A,
      vehicle.id,
    );
    expect(syncedVehicle?.infoUnits).toBe("50.25");
    expect(syncedVehicle?.infoUnitPriceCents).toBe(12_338);

    // Marcamos 2026-10 como cerrado y re-guardamos borrador en 2026-10:
    // debe preservar isClosed=true y NO sobrescribir vehicles.infoUnits (2026-11 es más reciente)
    await container.repositories.monthlyFlows.upsert(
      USER_A,
      createMonthlyFlow({
        id: crypto.randomUUID(),
        userId: USER_A,
        accountId: account.id,
        yearMonth: "2026-10",
        incomeCents: 200_000,
        expenseCents: 100_000,
        adjustmentCents: 0,
        isClosed: true,
        nowIso: clock.nowIso(),
      }),
    );

    await container.useCases.monthlyClose.saveDraft.execute(USER_A, {
      yearMonth: "2026-10",
      flows: [
        {
          accountId: account.id,
          incomeCents: 210_000,
          expenseCents: 100_000,
          adjustmentCents: 0,
        },
      ],
      valuations: [
        {
          vehicleId: vehicle.id,
          totalValueCents: 550_000,
          infoUnits: "45.0",
          infoUnitPriceCents: 12_222,
        },
      ],
    });

    const octFlow =
      await container.repositories.monthlyFlows.findByAccountAndMonth(
        USER_A,
        account.id,
        "2026-10",
      );
    expect(octFlow?.isClosed).toBe(true);
    expect(octFlow?.incomeCents).toBe(210_000);

    const vehicleAfterRetroactive =
      await container.repositories.vehicles.findById(USER_A, vehicle.id);
    expect(vehicleAfterRetroactive?.infoUnits).toBe("50.25");
    expect(vehicleAfterRetroactive?.infoUnitPriceCents).toBe(12_338);
  });

  it("revierte atómicamente si falla una entidad en el lote", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Principal",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-10",
    });

    await expect(
      container.useCases.monthlyClose.saveDraft.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: account.id,
            incomeCents: 200_000,
            expenseCents: 100_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: "99999999-9999-4999-8999-999999999999",
            totalValueCents: 500_000,
          },
        ],
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(
      await container.repositories.monthlyFlows.findAll(USER_A),
    ).toHaveLength(0);
  });

  it("lanza ConflictError ante vehículo archivado o cuenta archivada antes de targetMonth (protección Zero-Balance Gate)", async () => {
    const archivedVehicle = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Fondo Archivado",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-09",
      },
    );
    const archivedAccount = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Archivada",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-09",
      },
    );
    clock.setIso("2026-09-25T10:00:00.000Z");
    await container.useCases.vehicles.archive.execute(
      USER_A,
      archivedVehicle.id,
    );
    await container.useCases.accounts.archive.execute(
      USER_A,
      archivedAccount.id,
    );
    clock.setIso("2026-11-15T10:00:00.000Z");

    await expect(
      container.useCases.monthlyClose.saveDraft.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [],
        valuations: [
          {
            vehicleId: archivedVehicle.id,
            totalValueCents: 250_000,
          },
        ],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      container.useCases.monthlyClose.saveDraft.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: archivedAccount.id,
            incomeCents: 100_000,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(
      await container.repositories.valuations.findAll(USER_A),
    ).toHaveLength(0);
    expect(
      await container.repositories.monthlyFlows.findAll(USER_A),
    ).toHaveLength(0);
  });

  it("ROLLBACK REAL: si falla al guardar una valoración tras haber escrito flujos en la transacción, revierte 100% en SQLite", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Rollback Draft",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 200_000,
      startMonth: "2026-10",
    });
    const vehicle1 = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Fondo 1",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-10",
        infoUnits: "50",
        infoUnitPriceCents: 10_000,
      },
    );
    const vehicle2 = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Fondo 2",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 300_000,
        startMonth: "2026-10",
      },
    );

    let flowsWritten = 0;
    let valAttempts = 0;

    const failingUow =
      new DrizzleUnitOfWork<SaveMonthlyCloseDraftRepositories>(
        container.db,
        (tx) => {
          const flowRepo = new DrizzleMonthlyFlowRepository(tx);
          const valRepo = new DrizzleValuationRepository(tx);
          return {
            accounts: new DrizzleAccountRepository(tx),
            monthlyFlows: {
              findByAccountAndMonth: (uid, accId, ym) =>
                flowRepo.findByAccountAndMonth(uid, accId, ym),
              upsert: async (uid, flow) => {
                await flowRepo.upsert(uid, flow);
                flowsWritten += 1;
              },
            },
            vehicles: new DrizzleVehicleRepository(tx),
            valuations: {
              findByVehicleAndMonth: (uid, vid, ym) =>
                valRepo.findByVehicleAndMonth(uid, vid, ym),
              findLatestByVehicle: (uid, vid) =>
                valRepo.findLatestByVehicle(uid, vid),
              upsert: async (uid, valuation) => {
                valAttempts += 1;
                if (valAttempts === 2) {
                  throw new Error("Fallo real a mitad de SaveMonthlyCloseDraft");
                }
                await valRepo.upsert(uid, valuation);
              },
            },
          };
        },
      );

    const useCase = new SaveMonthlyCloseDraftUseCase(failingUow, clock);

    await expect(
      useCase.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: account.id,
            incomeCents: 250_000,
            expenseCents: 100_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: vehicle1.id,
            totalValueCents: 550_000,
            infoUnits: "50",
            infoUnitPriceCents: 11_000,
          },
          {
            vehicleId: vehicle2.id,
            totalValueCents: 320_000,
          },
        ],
      }),
    ).rejects.toThrow("Fallo real a mitad de SaveMonthlyCloseDraft");

    expect(flowsWritten).toBe(1);
    expect(valAttempts).toBe(2);

    const persistedFlows = await container.db
      .select()
      .from(monthlyFlows)
      .where(eq(monthlyFlows.userId, USER_A));
    expect(persistedFlows).toHaveLength(0);

    const persistedVals = await container.db
      .select()
      .from(valuations)
      .where(eq(valuations.userId, USER_A));
    expect(persistedVals).toHaveLength(0);

    const v1After = await container.repositories.vehicles.findById(
      USER_A,
      vehicle1.id,
    );
    expect(v1After?.infoUnitPriceCents).toBe(10_000);
  });
});
