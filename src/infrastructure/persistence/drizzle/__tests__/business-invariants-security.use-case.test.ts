import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConflictError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  capitalTransactions,
  monthlyFlows,
} from "@/infrastructure/persistence/drizzle/schema";

const USER_A = "user-a";

describe("Invariantes de negocio — Zero-Balance Gate, fechas y transacciones (SEC-11, SEC-13)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("UpsertMonthlyFlow rechaza mutar flujos mensuales sobre una cuenta archivada (ConflictError)", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Cerrada",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });

    await container.useCases.accounts.archive.execute(USER_A, account.id);

    await expect(
      container.useCases.monthlyFlows.upsert.execute(
        USER_A,
        account.id,
        "2026-02",
        {
          incomeCents: 100_000,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("UpdateAccount rechaza cambiar initialBalanceCents o startMonth en una cuenta archivada pero permite renombrarla", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Vieja",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });

    await container.useCases.accounts.archive.execute(USER_A, account.id);

    await expect(
      container.useCases.accounts.update.execute(USER_A, account.id, {
        initialBalanceCents: 50_000,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      container.useCases.accounts.update.execute(USER_A, account.id, {
        startMonth: "2026-02",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const renamed = await container.useCases.accounts.update.execute(
      USER_A,
      account.id,
      { name: "Cuenta Vieja (Histórica)" },
    );
    expect(renamed.name).toBe("Cuenta Vieja (Histórica)");
  });

  it("UpdateAccount rechaza adelantar startMonth por encima de flujos o transacciones existentes", async () => {
    const accountA = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Con Flujo",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });
    const accountB = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Con Tx",
      institution: "Banco",
      type: "savings",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });

    await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      accountA.id,
      "2026-02",
      { incomeCents: 10_000, expenseCents: 0, adjustmentCents: 0 },
    );

    await expect(
      container.useCases.accounts.update.execute(USER_A, accountA.id, {
        startMonth: "2026-03",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-02-15",
      type: "transfer",
      sourceAccountId: accountA.id,
      targetAccountId: accountB.id,
      amountCents: 20_000,
    });

    await expect(
      container.useCases.accounts.update.execute(USER_A, accountB.id, {
        startMonth: "2026-03",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Mantener o retrasar startMonth sigue permitido
    const shiftedBack = await container.useCases.accounts.update.execute(
      USER_A,
      accountB.id,
      { startMonth: "2025-12" },
    );
    expect(shiftedBack.startMonth).toBe("2025-12");
  });

  it("UpdateVehicle rechaza cambiar initialValueCents o startMonth en un vehículo archivado y rechaza adelantar startMonth sobre historial", async () => {
    const archivedVeh = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Fondo Archivado",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
      },
    );
    await container.useCases.vehicles.archive.execute(USER_A, archivedVeh.id);

    await expect(
      container.useCases.vehicles.update.execute(USER_A, archivedVeh.id, {
        initialValueCents: 100_000,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      container.useCases.vehicles.update.execute(USER_A, archivedVeh.id, {
        startMonth: "2026-02",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const renamed = await container.useCases.vehicles.update.execute(
      USER_A,
      archivedVeh.id,
      { name: "Fondo Archivado Renombrado" },
    );
    expect(renamed.name).toBe("Fondo Archivado Renombrado");

    const activeVeh = await container.useCases.vehicles.create.execute(USER_A, {
      name: "ETF Activo",
      type: "etf",
      institution: "IBKR",
      initialValueCents: 100_000,
      startMonth: "2026-01",
    });

    await container.useCases.valuations.upsert.execute(
      USER_A,
      activeVeh.id,
      "2026-02",
      { totalValueCents: 110_000 },
    );

    await expect(
      container.useCases.vehicles.update.execute(USER_A, activeVeh.id, {
        startMonth: "2026-03",
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("RecordTransaction rechaza fechas anteriores al startMonth de cualquier participante y venta total anterior a una valoración posterior", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 200_000,
      startMonth: "2026-03",
    });
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Global",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 100_000,
      startMonth: "2026-02",
    });

    // Anterior al startMonth de la cuenta (2026-03)
    await expect(
      container.useCases.transactions.record.execute(USER_A, {
        date: "2026-02-20",
        type: "buy",
        sourceAccountId: account.id,
        targetVehicleId: vehicle.id,
        amountCents: 50_000,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Valoración posterior en 2026-05
    await container.useCases.valuations.upsert.execute(
      USER_A,
      vehicle.id,
      "2026-05",
      { totalValueCents: 120_000 },
    );

    // Venta total en 2026-04 teniendo valoración posterior en 2026-05 -> ConflictError
    await expect(
      container.useCases.transactions.record.execute(USER_A, {
        date: "2026-04-15",
        type: "sell",
        sourceVehicleId: vehicle.id,
        targetAccountId: account.id,
        amountCents: 100_000,
        isFullLiquidation: true,
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("UpdateTransaction y DeleteTransaction rechazan modificar o eliminar movimientos si algún participante está archivado", async () => {
    const accA = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta A",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 50_000,
      startMonth: "2026-01",
    });
    const accB = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta B",
      institution: "Banco",
      type: "savings",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });

    const tx = await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-02-10",
      type: "transfer",
      sourceAccountId: accA.id,
      targetAccountId: accB.id,
      amountCents: 50_000,
    });

    // accA tiene saldo 0 -> se puede archivar
    await container.useCases.accounts.archive.execute(USER_A, accA.id);

    // Editar importe de tx donde accA está archivada -> ConflictError
    await expect(
      container.useCases.transactions.update.execute(USER_A, tx.id, {
        amountCents: 10_000,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Borrar tx donde accA está archivada -> ConflictError
    await expect(
      container.useCases.transactions.remove.execute(USER_A, tx.id),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("UpdateTransaction rechaza mover la fecha de una transacción antes del startMonth de un participante", async () => {
    const accA = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta A",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 50_000,
      startMonth: "2026-02",
    });
    const accB = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta B",
      institution: "Banco",
      type: "savings",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });

    const tx = await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-02-10",
      type: "transfer",
      sourceAccountId: accA.id,
      targetAccountId: accB.id,
      amountCents: 10_000,
    });

    await expect(
      container.useCases.transactions.update.execute(USER_A, tx.id, {
        date: "2026-01-15",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("DrizzleAccountRepository ignora flujos y transacciones anteriores a startMonth al calcular saldos actuales", async () => {
    const accA = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta A",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-03",
    });
    const accB = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta B",
      institution: "Banco",
      type: "savings",
      initialBalanceCents: 50_000,
      startMonth: "2026-01",
    });

    // Inserción legada directa en BD anterior a startMonth de accA (2026-02 < 2026-03)
    const nowIso = clock.nowIso();
    await container.db.insert(monthlyFlows).values({
      id: crypto.randomUUID(),
      userId: USER_A,
      accountId: accA.id,
      yearMonth: "2026-02",
      incomeCents: 99_900,
      expenseCents: 0,
      adjustmentCents: 0,
      isClosed: true,
      updatedAt: nowIso,
    });

    await container.db.insert(capitalTransactions).values({
      id: crypto.randomUUID(),
      userId: USER_A,
      date: "2026-02-15",
      yearMonth: "2026-02",
      type: "transfer",
      sourceAccountId: accA.id,
      targetAccountId: accB.id,
      sourceVehicleId: null,
      targetVehicleId: null,
      amountCents: 40_000,
      isFullLiquidation: false,
      notes: null,
      createdAt: nowIso,
    });

    // Flujo válido dentro de startMonth para accA
    await container.useCases.monthlyFlows.upsert.execute(
      USER_A,
      accA.id,
      "2026-03",
      { incomeCents: 20_000, expenseCents: 5_000, adjustmentCents: 0 },
    );

    const balanceA =
      await container.repositories.accounts.getCurrentBalanceCents(
        USER_A,
        accA.id,
      );
    const balancesMap =
      await container.repositories.accounts.getCurrentBalancesByAccount(USER_A);

    // accA: 100_000 + (20_000 - 5_000) = 115_000 (ignora flujo y tx de 2026-02)
    expect(balanceA).toBe(115_000);
    expect(balancesMap.get(accA.id)).toBe(115_000);
    // accB (startMonth 2026-01): 50_000 + 40_000 (tx de 2026-02 >= 2026-01) = 90_000
    expect(balancesMap.get(accB.id)).toBe(90_000);
  });

  it("UpdateWatchlistInstrument rechaza ciclos indirectos de benchmark (A -> B -> A) preservando export/import de backup", async () => {
    const indexA = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Índice A",
      type: "index",
    });
    const indexB = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Índice B",
      type: "index",
      benchmarkInstrumentId: indexA.id,
    });

    await expect(
      container.useCases.watchlist.update.execute(USER_A, indexA.id, {
        benchmarkInstrumentId: indexB.id,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Export -> Import round-trip sigue siendo válido
    const exported =
      await container.useCases.backup.exportJson.execute(USER_A);
    const imported = await container.useCases.backup.importJson.execute(
      USER_A,
      exported,
    );
    expect(imported.imported).toBe(true);
  });

  it("DeleteAccount y DeleteVehicle rechazan borrar entidades referenciadas en annual_goals.scopeIds (ConflictError)", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Objetivo",
      institution: "Banco",
      type: "savings",
      initialBalanceCents: 0,
      startMonth: "2026-01",
    });
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Objetivo",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    const accGoal = await container.useCases.goals.create.execute(USER_A, {
      year: 2026,
      name: "Ahorro en cuenta",
      type: "annual_savings",
      scope: "accounts",
      scopeIds: [account.id],
      targetCents: 500_000,
    });
    const vehGoal = await container.useCases.goals.create.execute(USER_A, {
      year: 2026,
      name: "Aportación a fondo",
      type: "annual_savings",
      scope: "vehicles",
      scopeIds: [vehicle.id],
      targetCents: 500_000,
    });

    await expect(
      container.useCases.accounts.remove.execute(USER_A, account.id),
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      container.useCases.vehicles.remove.execute(USER_A, vehicle.id),
    ).rejects.toBeInstanceOf(ConflictError);

    // Tras eliminar los objetivos, el borrado físico vuelve a estar permitido
    await container.useCases.goals.remove.execute(USER_A, accGoal.id);
    await container.useCases.goals.remove.execute(USER_A, vehGoal.id);
    await container.useCases.accounts.remove.execute(USER_A, account.id);
    await container.useCases.vehicles.remove.execute(USER_A, vehicle.id);
  });
});
