import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  UpsertMonthlyFlowUseCase,
  type UpsertMonthlyFlowRepositories,
} from "@/application/use-cases/accounts";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { monthlyFlows } from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-a";
const USER_B = "user-b";

describe("Casos de uso de Flujos Mensuales (SQLite :memory: con migraciones reales)", () => {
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

  it("UpsertMonthlyFlow crea fila nueva (isClosed=false), preserva isClosed=true e id al actualizar, y valida startMonth y aislamiento por userId", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Nómina",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-09",
    });

    const otherUserAccount = await container.useCases.accounts.create.execute(
      USER_B,
      {
        name: "Cuenta Ajena",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 50_000,
        startMonth: "2026-09",
      },
    );

    // Alta nueva -> isClosed = false
    const created = await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      account.id,
      "2026-09",
      {
        incomeCents: 250_000,
        expenseCents: 120_000,
        adjustmentCents: -500,
      },
    );

    expect(created.warnings).toEqual([]);
    expect(created.row.isClosed).toBe(false);
    expect(created.row.openingBalanceCents).toBe(100_000);
    expect(created.row.closingBalanceCents).toBe(229_500);

    const [insertedRow] = await container.db
      .select()
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, USER_A),
          eq(monthlyFlows.accountId, account.id),
          eq(monthlyFlows.yearMonth, "2026-09"),
        ),
      );
    expect(insertedRow).toBeDefined();
    expect(insertedRow?.isClosed).toBe(false);

    // Marcamos el mes como cerrado en BD (como hará Spec 07) y actualizamos desde /accounts
    await container.db
      .update(monthlyFlows)
      .set({ isClosed: true })
      .where(eq(monthlyFlows.id, insertedRow!.id));

    clock.setIso("2026-11-20T12:00:00.000Z");
    const updated = await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      account.id,
      "2026-09",
      {
        incomeCents: 260_000,
        expenseCents: 110_000,
        adjustmentCents: 0,
      },
    );

    expect(updated.row.isClosed).toBe(true);
    expect(updated.row.closingBalanceCents).toBe(250_000);

    const [afterUpdateRow] = await container.db
      .select()
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, USER_A),
          eq(monthlyFlows.accountId, account.id),
          eq(monthlyFlows.yearMonth, "2026-09"),
        ),
      );
    expect(afterUpdateRow?.id).toBe(insertedRow?.id);
    expect(afterUpdateRow?.isClosed).toBe(true);
    expect(afterUpdateRow?.updatedAt).toBe("2026-11-20T12:00:00.000Z");

    // Bloqueo anterior a startMonth -> ValidationError
    await expect(
      container.useCases.monthlyFlows.upsert.execute(
        USER_A,
        account.id,
        "2026-08",
        {
          incomeCents: 100_000,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ),
    ).rejects.toThrow(ValidationError);

    // Cuenta de otro usuario -> NotFoundError
    await expect(
      container.useCases.monthlyFlows.upsert.execute(
        USER_A,
        otherUserAccount.id,
        "2026-09",
        {
          incomeCents: 100_000,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ),
    ).rejects.toThrow(NotFoundError);

    // Cuenta inexistente -> NotFoundError
    await expect(
      container.useCases.monthlyFlows.upsert.execute(
        USER_A,
        "99999999-9999-4999-8999-999999999999",
        "2026-09",
        {
          incomeCents: 100_000,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ),
    ).rejects.toThrow(NotFoundError);
  });

  it("edición retroactiva emite warnings LATER_ADJUSTMENTS_AFFECTED, recalcula la cascada y coincide con ListAccounts.currentBalanceCents", async () => {
    const mainAcc = await container.useCases.accounts.create.execute(USER_A, {
      name: "Corriente",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-09",
    });
    const savingsAcc = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Ahorro",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 20_000,
        startMonth: "2026-09",
      },
    );
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "MSCI World",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-09",
    });

    // Guardamos 2026-11 con ajuste +500 y 2026-12 con ajuste -200 (y 2027-01 sin ajuste)
    await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      mainAcc.id,
      "2026-11",
      {
        incomeCents: 200_000,
        expenseCents: 100_000,
        adjustmentCents: 500,
      },
    );
    await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      mainAcc.id,
      "2026-12",
      {
        incomeCents: 200_000,
        expenseCents: 150_000,
        adjustmentCents: -200,
      },
    );
    await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      mainAcc.id,
      "2027-01",
      {
        incomeCents: 100_000,
        expenseCents: 100_000,
        adjustmentCents: 0,
      },
    );

    // Registramos una transferencia en 2026-10 (-30_000 en mainAcc, +30_000 en savingsAcc) y compra a vehículo en 2026-11 (-25_000 en mainAcc)
    await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-10-15",
      type: "transfer",
      sourceAccountId: mainAcc.id,
      targetAccountId: savingsAcc.id,
      amountCents: 30_000,
    });
    await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-11-10",
      type: "buy",
      sourceAccountId: mainAcc.id,
      targetVehicleId: vehicle.id,
      amountCents: 25_000,
    });

    // Editamos 2026-10 retroactivamente -> debe avisar de 2026-11 y 2026-12 (no de 2027-01)
    const octUpsert = await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      mainAcc.id,
      "2026-10",
      {
        incomeCents: 250_000,
        expenseCents: 120_000,
        adjustmentCents: 0,
      },
    );

    expect(octUpsert.warnings).toHaveLength(2);
    expect(octUpsert.warnings.map((w) => w.code)).toEqual([
      "LATER_ADJUSTMENTS_AFFECTED",
      "LATER_ADJUSTMENTS_AFFECTED",
    ]);
    expect(octUpsert.warnings.map((w) => w.yearMonth)).toEqual([
      "2026-11",
      "2026-12",
    ]);

    // 2026-10 mainAcc: 100_000 + 250_000 - 120_000 - 30_000 = 200_000
    expect(octUpsert.row.openingBalanceCents).toBe(100_000);
    expect(octUpsert.row.netCapitalMovementsCents).toBe(-30_000);
    expect(octUpsert.row.closingBalanceCents).toBe(200_000);

    // 2026-11 debe arrancar con openingBalanceCents = 200_000 en cascada
    const novFlows = await container.useCases.monthlyFlows.getByMonth.execute(
      USER_A,
      "2026-11",
    );
    const mainNov = novFlows.rows.find((r) => r.accountId === mainAcc.id);
    const savingsNov = novFlows.rows.find((r) => r.accountId === savingsAcc.id);

    // 2026-11 mainAcc: 200_000 + 200_000 - 100_000 - 25_000 + 500 = 275_500
    expect(mainNov?.openingBalanceCents).toBe(200_000);
    expect(mainNov?.netCapitalMovementsCents).toBe(-25_000);
    expect(mainNov?.closingBalanceCents).toBe(275_500);

    // 2026-11 savingsAcc: 20_000 + 30_000 (transfer oct) = 50_000
    expect(savingsNov?.openingBalanceCents).toBe(50_000);
    expect(savingsNov?.closingBalanceCents).toBe(50_000);

    // Consistencia total con AccountRepository.getCurrentBalanceCents en el último mes (2027-01)
    const jan27Flows = await container.useCases.monthlyFlows.getByMonth.execute(
      USER_A,
      "2027-01",
    );
    const accountsList = await container.useCases.accounts.list.execute(USER_A);

    for (const acc of accountsList.accounts) {
      const flowRow = jan27Flows.rows.find((r) => r.accountId === acc.id);
      expect(flowRow?.closingBalanceCents).toBe(acc.currentBalanceCents);
    }
  });

  it("revierte la transacción completa en SQLite :memory: si ocurre un fallo dentro de UnitOfWork tras upsert", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Rollback",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-09",
    });

    const failingUow = new DrizzleUnitOfWork<UpsertMonthlyFlowRepositories>(
      container.db,
      (tx) => {
        const realFlows = new DrizzleMonthlyFlowRepository(tx);
        return {
          accounts: new DrizzleAccountRepository(tx),
          transactions: new DrizzleCapitalTransactionRepository(tx),
          monthlyFlows: {
            findByAccountAndMonth: (uid, accId, ym) =>
              realFlows.findByAccountAndMonth(uid, accId, ym),
            findByAccountUpToMonth: (uid, accId, ym) =>
              realFlows.findByAccountUpToMonth(uid, accId, ym),
            upsert: (uid, flow) => realFlows.upsert(uid, flow),
            findLaterAdjustedMonths: async () => {
              throw new Error("FALLO_SIMULADO_POST_UPSERT");
            },
          },
        };
      },
    );

    const failingUseCase = new UpsertMonthlyFlowUseCase(failingUow, clock);

    await expect(
      failingUseCase.execute(USER_A, account.id, "2026-10", {
        incomeCents: 100_000,
        expenseCents: 20_000,
        adjustmentCents: 0,
      }),
    ).rejects.toThrow("FALLO_SIMULADO_POST_UPSERT");

    // Verificar rollback real en SQLite: 0 filas persistidas
    const rowsInDb = await container.db
      .select()
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, USER_A),
          eq(monthlyFlows.accountId, account.id),
        ),
      );
    expect(rowsInDb).toHaveLength(0);
  });

  it("GetMonthlyFlows aplica visibilidad de archivadas y aísla completamente por userId", async () => {
    const activeAcc = await container.useCases.accounts.create.execute(USER_A, {
      name: "Activa",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 50_000,
      startMonth: "2026-09",
    });
    const archivedAcc = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Archivada Octubre",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 0,
        startMonth: "2026-09",
      },
    );
    clock.setIso("2026-10-15T10:00:00.000Z");
    await container.useCases.accounts.archive.execute(USER_A, archivedAcc.id);

    const otherAcc = await container.useCases.accounts.create.execute(USER_B, {
      name: "Cuenta B",
      institution: "Santander",
      type: "checking",
      initialBalanceCents: 999_000,
      startMonth: "2026-09",
    });
    await container.useCases.monthlyFlows.upsert.execute(
      USER_B,
      otherAcc.id,
      "2026-10",
      {
        incomeCents: 500_000,
        expenseCents: 100_000,
        adjustmentCents: 0,
      },
    );

    const octA = await container.useCases.monthlyFlows.getByMonth.execute(
      USER_A,
      "2026-10",
    );
    expect(octA.rows.map((r) => r.accountId)).toEqual([
      activeAcc.id,
      archivedAcc.id,
    ]);
    expect(octA.totals.incomeCents).toBe(0);

    const novA = await container.useCases.monthlyFlows.getByMonth.execute(
      USER_A,
      "2026-11",
    );
    expect(novA.rows.map((r) => r.accountId)).toEqual([activeAcc.id]);
  });

  it("GetMonthlyFlowsHistory agrega múltiples cuentas, excluye transferencias internas de netSavingsCents, gestiona BD vacía y aísla por userId", async () => {
    // BD vacía -> points: []
    const emptyHistory =
      await container.useCases.monthlyFlows.getHistory.execute(USER_A);
    expect(emptyHistory).toEqual({
      range: "1y",
      points: [],
    });

    const acc1 = await container.useCases.accounts.create.execute(USER_A, {
      name: "Nómina",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });
    const acc2 = await container.useCases.accounts.create.execute(USER_A, {
      name: "Remunerada",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 50_000,
      startMonth: "2026-01",
    });
    const otherAcc = await container.useCases.accounts.create.execute(USER_B, {
      name: "Ajena",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });

    // Transferencia interna en 2026-10 (NO debe afectar netSavingsCents)
    await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-10-10",
      type: "transfer",
      sourceAccountId: acc1.id,
      targetAccountId: acc2.id,
      amountCents: 60_000,
    });

    // Flujos en 2026-10 para acc1 y acc2 + flujo de USER_B
    await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      acc1.id,
      "2026-10",
      {
        incomeCents: 200_000,
        expenseCents: 110_000,
        adjustmentCents: -1_000,
      },
    );
    await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      acc2.id,
      "2026-10",
      {
        incomeCents: 50_000,
        expenseCents: 15_000,
        adjustmentCents: 500,
      },
    );
    await container.useCases.monthlyFlows.upsert.execute(
      USER_B,
      otherAcc.id,
      "2026-10",
      {
        incomeCents: 999_000,
        expenseCents: 0,
        adjustmentCents: 0,
      },
    );

    const history = await container.useCases.monthlyFlows.getHistory.execute(
      USER_A,
      "6m",
    );
    expect(history).toEqual({
      range: "6m",
      points: [
        {
          yearMonth: "2026-10",
          incomeCents: 250_000,
          expenseCents: 125_000,
          netSavingsCents: 125_000,
          savingsRateRatio: 0.5,
          isClosed: false,
        },
      ],
    });
  });
});
