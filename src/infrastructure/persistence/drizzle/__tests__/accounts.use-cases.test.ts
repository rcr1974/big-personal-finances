import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  HistoryExistsError,
  NotFoundError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import { createContainer, type AppContainer } from "@/infrastructure/di/container";
import {
  accounts,
  capitalTransactions,
  monthlyFlows,
} from "@/infrastructure/persistence/drizzle/schema";

const USER_A = "user-a";
const USER_B = "user-b";

describe("Casos de uso de Cuentas (SQLite :memory: con migraciones reales)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("CreateAccount y ListAccounts: persiste, ordena activas→archivadas por institución/nombre, suma solo activas y aísla por userId", async () => {
    const zeta = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Ahorro",
      institution: "Zeta Bank",
      type: "savings",
      initialBalanceCents: 200_000,
      startMonth: "2026-01",
    });

    const alfaB = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Principal",
      institution: "Alfa Bank",
      type: "checking",
      initialBalanceCents: 150_000,
      startMonth: "2026-01",
    });

    const alfaA = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Efectivo",
      institution: "alfa bank",
      type: "cash",
      initialBalanceCents: 0,
      startMonth: "2026-02",
    });

    // Cuenta de otro usuario que nunca debe filtrarse en USER_A
    await container.useCases.accounts.create.execute(USER_B, {
      name: "Cuenta Ajena",
      institution: "Alfa Bank",
      type: "checking",
      initialBalanceCents: 999_900,
      startMonth: "2026-01",
    });

    expect(zeta.createdAt).toBe("2026-03-01T10:00:00.000Z");
    expect(zeta.updatedAt).toBe("2026-03-01T10:00:00.000Z");
    expect(zeta.currentBalanceCents).toBe(200_000);
    expect(zeta.hasHistory).toBe(false);

    // Archivamos alfaA (saldo 0)
    clock.setIso("2026-03-02T12:00:00.000Z");
    await container.useCases.accounts.archive.execute(USER_A, alfaA.id);

    // Listado por defecto (solo activas)
    const activeOnly = await container.useCases.accounts.list.execute(USER_A);
    expect(activeOnly.accounts.map((a) => a.id)).toEqual([alfaB.id, zeta.id]);
    expect(activeOnly.totalActiveBalanceCents).toBe(350_000);

    // Listado con archivadas: activas primero, archivadas al final
    const withArchived = await container.useCases.accounts.list.execute(USER_A, {
      includeArchived: true,
    });
    expect(withArchived.accounts.map((a) => a.id)).toEqual([
      alfaB.id,
      zeta.id,
      alfaA.id,
    ]);
    expect(withArchived.totalActiveBalanceCents).toBe(350_000);
  });

  it("ListAccounts calcula currentBalanceCents y hasHistory combinando monthly_flows y capital_transactions del usuario", async () => {
    const accMain = await container.useCases.accounts.create.execute(USER_A, {
      name: "Nómina",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });
    const accSavings = await container.useCases.accounts.create.execute(USER_A, {
      name: "Remunerada",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 50_000,
      startMonth: "2026-01",
    });

    // Flujo mensual en accMain: +2500.00 - 1200.00 + 50.00 = +1350.00 (+135_000)
    await container.db.insert(monthlyFlows).values({
      id: "flow-1",
      userId: USER_A,
      accountId: accMain.id,
      yearMonth: "2026-01",
      incomeCents: 250_000,
      expenseCents: 120_000,
      adjustmentCents: 5_000,
      isClosed: true,
      updatedAt: "2026-01-31T20:00:00.000Z",
    });

    // Transferencia de accMain -> accSavings por 300.00 (30_000)
    await container.db.insert(capitalTransactions).values({
      id: "tx-1",
      userId: USER_A,
      date: "2026-02-05",
      yearMonth: "2026-02",
      type: "transfer",
      sourceAccountId: accMain.id,
      targetAccountId: accSavings.id,
      sourceVehicleId: null,
      targetVehicleId: null,
      amountCents: 30_000,
      isFullLiquidation: false,
      notes: "Ahorro mensual",
      createdAt: "2026-02-05T10:00:00.000Z",
    });

    const list = await container.useCases.accounts.list.execute(USER_A);
    const mainDto = list.accounts.find((a) => a.id === accMain.id);
    const savingsDto = list.accounts.find((a) => a.id === accSavings.id);

    // accMain = 100_000 + 135_000 - 30_000 = 205_000
    expect(mainDto?.currentBalanceCents).toBe(205_000);
    expect(mainDto?.hasHistory).toBe(true);

    // accSavings = 50_000 + 30_000 = 80_000
    expect(savingsDto?.currentBalanceCents).toBe(80_000);
    expect(savingsDto?.hasHistory).toBe(true);

    expect(list.totalActiveBalanceCents).toBe(285_000);
  });

  it("UpdateAccount modifica campos, actualiza updatedAt y lanza NotFoundError si el ID no pertenece al usuario", async () => {
    const created = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Vieja",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 10_000,
      startMonth: "2026-01",
    });

    clock.setIso("2026-03-10T15:45:00.000Z");
    const updated = await container.useCases.accounts.update.execute(
      USER_A,
      created.id,
      {
        name: "Cuenta Actualizada",
        initialBalanceCents: 45_000,
        type: "savings",
      },
    );

    expect(updated.name).toBe("Cuenta Actualizada");
    expect(updated.institution).toBe("BBVA");
    expect(updated.type).toBe("savings");
    expect(updated.initialBalanceCents).toBe(45_000);
    expect(updated.currentBalanceCents).toBe(45_000);
    expect(updated.createdAt).toBe("2026-03-01T10:00:00.000Z");
    expect(updated.updatedAt).toBe("2026-03-10T15:45:00.000Z");

    await expect(
      container.useCases.accounts.update.execute(USER_B, created.id, {
        name: "Intrusión",
      }),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.accounts.update.execute(
        USER_A,
        "00000000-0000-4000-8000-000000000000",
        { name: "No existe" },
      ),
    ).rejects.toThrow(NotFoundError);
  });

  it("ArchiveAccount aplica Zero-Balance Gate (saldo inicial, monthly_flows y capital_transactions) y es idempotente", async () => {
    const withInitial = await container.useCases.accounts.create.execute(USER_A, {
      name: "Con saldo",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 100,
      startMonth: "2026-01",
    });

    await expect(
      container.useCases.accounts.archive.execute(USER_A, withInitial.id),
    ).rejects.toThrow(ZeroBalanceRequiredError);

    // Cuenta con saldo inicial 0 pero flujo mensual positivo (+25_000)
    const withFlow = await container.useCases.accounts.create.execute(USER_A, {
      name: "Con flujo",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });
    await container.db.insert(monthlyFlows).values({
      id: "flow-zb",
      userId: USER_A,
      accountId: withFlow.id,
      yearMonth: "2026-01",
      incomeCents: 50_000,
      expenseCents: 25_000,
      adjustmentCents: 0,
      isClosed: true,
      updatedAt: "2026-01-31T10:00:00.000Z",
    });

    try {
      await container.useCases.accounts.archive.execute(USER_A, withFlow.id);
      expect.unreachable("Debe rechazar por Zero-Balance Gate");
    } catch (error) {
      expect(error).toBeInstanceOf(ZeroBalanceRequiredError);
      expect((error as ZeroBalanceRequiredError).details).toEqual({
        currentBalanceCents: 25_000,
      });
    }

    // Transferimos 25_000 hacia fuera -> saldo queda exactamente en 0
    await container.db.insert(capitalTransactions).values({
      id: "tx-zb-out",
      userId: USER_A,
      date: "2026-02-01",
      yearMonth: "2026-02",
      type: "transfer",
      sourceAccountId: withFlow.id,
      targetAccountId: withInitial.id,
      sourceVehicleId: null,
      targetVehicleId: null,
      amountCents: 25_000,
      isFullLiquidation: false,
      notes: "Vaciado previo a archivo",
      createdAt: "2026-02-01T10:00:00.000Z",
    });

    clock.setIso("2026-03-05T09:00:00.000Z");
    const archived = await container.useCases.accounts.archive.execute(
      USER_A,
      withFlow.id,
    );
    expect(archived.archivedAt).toBe("2026-03-05T09:00:00.000Z");
    expect(archived.currentBalanceCents).toBe(0);

    // Idempotencia: archivar de nuevo no altera archivedAt
    clock.setIso("2026-03-09T09:00:00.000Z");
    const archivedAgain = await container.useCases.accounts.archive.execute(
      USER_A,
      withFlow.id,
    );
    expect(archivedAgain.archivedAt).toBe("2026-03-05T09:00:00.000Z");
  });

  it("UnarchiveAccount limpia archivedAt y devuelve la cuenta al listado activo", async () => {
    const created = await container.useCases.accounts.create.execute(USER_A, {
      name: "Temporal",
      institution: "Revolut",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });

    clock.setIso("2026-03-04T08:00:00.000Z");
    await container.useCases.accounts.archive.execute(USER_A, created.id);
    expect(
      (await container.useCases.accounts.list.execute(USER_A)).accounts,
    ).toHaveLength(0);

    clock.setIso("2026-03-06T08:00:00.000Z");
    const unarchived = await container.useCases.accounts.unarchive.execute(
      USER_A,
      created.id,
    );
    expect(unarchived.archivedAt).toBeNull();
    expect(unarchived.updatedAt).toBe("2026-03-06T08:00:00.000Z");
    expect(
      (await container.useCases.accounts.list.execute(USER_A)).accounts,
    ).toHaveLength(1);
  });

  it("DeleteAccount elimina físicamente sin historial y bloquea con HistoryExistsError si hay monthly_flows o capital_transactions", async () => {
    const cleanAcc = await container.useCases.accounts.create.execute(USER_A, {
      name: "Sin historial",
      institution: "N26",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });

    await container.useCases.accounts.remove.execute(USER_A, cleanAcc.id);
    const rows = await container.db
      .select()
      .from(accounts)
      .where(eq(accounts.id, cleanAcc.id));
    expect(rows).toHaveLength(0);

    // Con historial en monthly_flows
    const flowAcc = await container.useCases.accounts.create.execute(USER_A, {
      name: "Con flujos",
      institution: "N26",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });
    await container.db.insert(monthlyFlows).values({
      id: "flow-del",
      userId: USER_A,
      accountId: flowAcc.id,
      yearMonth: "2026-01",
      incomeCents: 0,
      expenseCents: 0,
      adjustmentCents: 0,
      isClosed: false,
      updatedAt: "2026-01-31T00:00:00.000Z",
    });
    await expect(
      container.useCases.accounts.remove.execute(USER_A, flowAcc.id),
    ).rejects.toThrow(HistoryExistsError);

    // Con historial en capital_transactions (como source y como target)
    const txSourceAcc = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Origen Tx",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      },
    );
    const txTargetAcc = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Destino Tx",
        institution: "MyInvestor",
        type: "broker_cash",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      },
    );
    await container.db.insert(capitalTransactions).values({
      id: "tx-del",
      userId: USER_A,
      date: "2026-02-10",
      yearMonth: "2026-02",
      type: "transfer",
      sourceAccountId: txSourceAcc.id,
      targetAccountId: txTargetAcc.id,
      sourceVehicleId: null,
      targetVehicleId: null,
      amountCents: 10_000,
      isFullLiquidation: false,
      notes: null,
      createdAt: "2026-02-10T10:00:00.000Z",
    });

    await expect(
      container.useCases.accounts.remove.execute(USER_A, txSourceAcc.id),
    ).rejects.toThrow(HistoryExistsError);
    await expect(
      container.useCases.accounts.remove.execute(USER_A, txTargetAcc.id),
    ).rejects.toThrow(HistoryExistsError);

    // Aislamiento de usuario
    await expect(
      container.useCases.accounts.remove.execute(USER_B, txSourceAcc.id),
    ).rejects.toThrow(NotFoundError);
  });

  it("CreateAccount, UpdateAccount y ListAccounts persisten y limpian bucketKey y kidRiskLevel", async () => {
    const created = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Remunerada",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 150_000,
      startMonth: "2026-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
    });

    expect(created.bucketKey).toBe("safety_liquidity");
    expect(created.kidRiskLevel).toBe(0);

    const updated = await container.useCases.accounts.update.execute(
      USER_A,
      created.id,
      { bucketKey: "defensive_income", kidRiskLevel: 2 },
    );
    expect(updated.bucketKey).toBe("defensive_income");
    expect(updated.kidRiskLevel).toBe(2);

    const cleared = await container.useCases.accounts.update.execute(
      USER_A,
      created.id,
      { bucketKey: null, kidRiskLevel: null },
    );
    expect(cleared.bucketKey).toBeNull();
    expect(cleared.kidRiskLevel).toBeNull();

    const listed = await container.useCases.accounts.list.execute(USER_A);
    expect(listed.accounts[0]?.bucketKey).toBeNull();
    expect(listed.accounts[0]?.kidRiskLevel).toBeNull();
  });
});
