import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  CloseEmptyMonthUseCase,
  type CloseEmptyMonthRepositories,
} from "@/application/use-cases/monthly-close/CloseEmptyMonth";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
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
const USER_B = "user-s16-b";

describe("CloseEmptyMonthUseCase sobre SQLite :memory:", () => {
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

  it("cierra cuentas visibles (0/0/0 o preservando borrador), arrastra valoraciones carry-forward sin sobrescribir explícitas y vacía skippedMonths", async () => {
    const accEmpty = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Sin Actividad",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 200_000,
        startMonth: "2026-09",
      },
    );
    const accWithDraft = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Con Borrador",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 100_000,
        startMonth: "2026-09",
      },
    );
    const accFuture = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Noviembre",
        institution: "Revolut",
        type: "checking",
        initialBalanceCents: 50_000,
        startMonth: "2026-11",
      },
    );

    const vehCarry = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "MSCI World",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_000_000,
        startMonth: "2026-09",
        infoUnits: "100",
        infoUnitPriceCents: 10_000,
      },
    );
    const vehExplicit = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "ETF Europa",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 500_000,
        startMonth: "2026-09",
      },
    );
    const vehArchivedEarlier =
      await container.useCases.vehicles.create.execute(USER_A, {
        name: "Fondo Liquidado",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-09",
      });

    // Archivamos vehArchivedEarlier en 2026-09 (no debe ser visible en 2026-10)
    clock.setIso("2026-09-25T10:00:00.000Z");
    await container.useCases.vehicles.archive.execute(
      USER_A,
      vehArchivedEarlier.id,
    );

    // Cerramos 2026-09 y guardamos valoración de vehCarry en 2026-09
    clock.setIso("2026-09-30T18:00:00.000Z");
    await container.useCases.monthlyClose.execute.execute(USER_A, {
      yearMonth: "2026-09",
      flows: [
        {
          accountId: accEmpty.id,
          incomeCents: 200_000,
          expenseCents: 100_000,
          adjustmentCents: 0,
        },
        {
          accountId: accWithDraft.id,
          incomeCents: 0,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ],
      valuations: [
        {
          vehicleId: vehCarry.id,
          totalValueCents: 1_080_000,
          infoUnits: "100",
          infoUnitPriceCents: 10_800,
        },
      ],
    });

    // Borrador abierto en 2026-10 para accWithDraft y valoración explícita en 2026-10 para vehExplicit
    clock.setIso("2026-10-20T12:00:00.000Z");
    await container.useCases.monthlyClose.saveDraft.execute(USER_A, {
      yearMonth: "2026-10",
      flows: [
        {
          accountId: accWithDraft.id,
          incomeCents: 15_000,
          expenseCents: 5_000,
          adjustmentCents: 200,
        },
      ],
      valuations: [
        {
          vehicleId: vehExplicit.id,
          totalValueCents: 525_000,
          infoUnits: "25",
          infoUnitPriceCents: 21_000,
        },
      ],
    });

    // Cuenta de otro usuario que NO debe tocarse
    const foreignAcc = await container.useCases.accounts.create.execute(
      USER_B,
      {
        name: "Ajena",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-09",
      },
    );

    // Comprobamos antes que 2026-10 figura como mes saltado al consultar 2026-11
    clock.setIso("2026-11-15T10:00:00.000Z");
    const draftBefore = await container.useCases.monthlyClose.getDraft.execute(
      USER_A,
      "2026-11",
    );
    expect(draftBefore.skippedMonths).toEqual(["2026-10"]);

    // Cerramos 2026-10 sin actividad
    const closeEmptyResult =
      await container.useCases.monthlyClose.closeEmpty.execute(USER_A, {
        yearMonth: "2026-10",
      });

    expect(closeEmptyResult).toEqual({
      yearMonth: "2026-10",
      closedAccountsCount: 2,
      carriedValuationsCount: 1,
    });

    // accEmpty -> 0/0/0 con isClosed=true
    const emptyFlow =
      await container.repositories.monthlyFlows.findByAccountAndMonth(
        USER_A,
        accEmpty.id,
        "2026-10",
      );
    expect(emptyFlow).toMatchObject({
      incomeCents: 0,
      expenseCents: 0,
      adjustmentCents: 0,
      isClosed: true,
    });

    // accWithDraft -> conserva importes del borrador y marca isClosed=true
    const draftFlowClosed =
      await container.repositories.monthlyFlows.findByAccountAndMonth(
        USER_A,
        accWithDraft.id,
        "2026-10",
      );
    expect(draftFlowClosed).toMatchObject({
      incomeCents: 15_000,
      expenseCents: 5_000,
      adjustmentCents: 200,
      isClosed: true,
    });

    // accFuture -> no existía en 2026-10
    expect(
      await container.repositories.monthlyFlows.findByAccountAndMonth(
        USER_A,
        accFuture.id,
        "2026-10",
      ),
    ).toBeNull();

    // vehCarry -> valoración carry-forward heredada de 2026-09
    const carriedVal =
      await container.repositories.valuations.findByVehicleAndMonth(
        USER_A,
        vehCarry.id,
        "2026-10",
      );
    expect(carriedVal).toMatchObject({
      totalValueCents: 1_080_000,
      infoUnits: "100",
      infoUnitPriceCents: 10_800,
    });

    // vehExplicit -> valoración explícita intacta
    const explicitVal =
      await container.repositories.valuations.findByVehicleAndMonth(
        USER_A,
        vehExplicit.id,
        "2026-10",
      );
    expect(explicitVal).toMatchObject({
      totalValueCents: 525_000,
      infoUnits: "25",
      infoUnitPriceCents: 21_000,
    });

    // vehArchivedEarlier -> no tiene valoración en 2026-10
    expect(
      await container.repositories.valuations.findByVehicleAndMonth(
        USER_A,
        vehArchivedEarlier.id,
        "2026-10",
      ),
    ).toBeNull();

    // Aislamiento userId: cuenta de USER_B intacta
    expect(
      await container.repositories.monthlyFlows.findByAccountAndMonth(
        USER_B,
        foreignAcc.id,
        "2026-10",
      ),
    ).toBeNull();

    // Después del cierre vacío, GetMonthlyCloseDraft("2026-11") devuelve skippedMonths: []
    const draftAfter = await container.useCases.monthlyClose.getDraft.execute(
      USER_A,
      "2026-11",
    );
    expect(draftAfter.skippedMonths).toEqual([]);
  });

  it("arrastra initialValueCents e info inicial del vehículo cuando no existen valoraciones previas", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Inicial",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 750_000,
      startMonth: "2026-10",
      infoUnits: "75",
      infoUnitPriceCents: 10_000,
    });

    const result = await container.useCases.monthlyClose.closeEmpty.execute(
      USER_A,
      { yearMonth: "2026-10" },
    );

    expect(result).toEqual({
      yearMonth: "2026-10",
      closedAccountsCount: 0,
      carriedValuationsCount: 1,
    });

    const carried =
      await container.repositories.valuations.findByVehicleAndMonth(
        USER_A,
        vehicle.id,
        "2026-10",
      );
    expect(carried).toMatchObject({
      totalValueCents: 750_000,
      infoUnits: "75",
      infoUnitPriceCents: 10_000,
    });

    // Tras CloseEmptyMonth("2026-10") sin cuentas, 2026-10 ya NO figura como mes saltado al consultar 2026-11
    const novDraft = await container.useCases.monthlyClose.getDraft.execute(
      USER_A,
      "2026-11",
    );
    expect(novDraft.skippedMonths).toEqual([]);
  });

  it("ROLLBACK REAL: si falla al arrastrar una valoración tras cerrar cuentas, revierte 100% en SQLite", async () => {
    await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Rollback Empty",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-09",
    });
    await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Rollback Empty",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2026-09",
    });

    let flowsClosed = 0;

    const failingUow = new DrizzleUnitOfWork<CloseEmptyMonthRepositories>(
      container.db,
      (tx) => {
        const flowRepo = new DrizzleMonthlyFlowRepository(tx);
        const valRepo = new DrizzleValuationRepository(tx);
        return {
          accounts: new DrizzleAccountRepository(tx),
          monthlyFlows: {
            findUpToMonth: (uid, ym) => flowRepo.findUpToMonth(uid, ym),
            upsert: async (uid, flow) => {
              await flowRepo.upsert(uid, flow);
              flowsClosed += 1;
            },
          },
          vehicles: new DrizzleVehicleRepository(tx),
          valuations: {
            findAll: (uid) => valRepo.findAll(uid),
            findLatestByVehicle: (uid, vid) =>
              valRepo.findLatestByVehicle(uid, vid),
            upsert: async () => {
              throw new Error("Fallo real al arrastrar valoración en CloseEmptyMonth");
            },
          },
          transactions: new DrizzleCapitalTransactionRepository(tx),
        };
      },
    );

    const useCase = new CloseEmptyMonthUseCase(failingUow, clock);

    await expect(
      useCase.execute(USER_A, { yearMonth: "2026-10" }),
    ).rejects.toThrow("Fallo real al arrastrar valoración en CloseEmptyMonth");

    expect(flowsClosed).toBe(1);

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
  });
});
