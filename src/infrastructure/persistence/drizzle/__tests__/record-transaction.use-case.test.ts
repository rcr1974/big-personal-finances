import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { valuations } from "@/infrastructure/persistence/drizzle/schema";

const USER_ID = "user-test-s07";
const OTHER_USER_ID = "user-other";

describe("RecordTransactionUseCase — operaciones estándar (SQLite :memory:)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T10:30:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("registra los 4 tipos (transfer, buy, sell, switch), deriva yearMonth y persiste en SQLite", async () => {
    const checking = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Corriente",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 500_000,
      startMonth: "2026-01",
    });
    const savings = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Remunerada",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });
    const fundA = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "MSCI World",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 200_000,
      startMonth: "2026-01",
    });
    const fundB = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Emerging Markets",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    const transfer = await container.useCases.transactions.record.execute(
      USER_ID,
      {
        date: "2026-11-05",
        type: "transfer",
        sourceAccountId: checking.id,
        targetAccountId: savings.id,
        amountCents: 150_000,
        notes: "  Reserva de liquidez  ",
      },
    );
    expect(transfer.yearMonth).toBe("2026-11");
    expect(transfer.sourceAccountName).toBe("Cuenta Corriente");
    expect(transfer.targetAccountName).toBe("Cuenta Remunerada");
    expect(transfer.sourceVehicleName).toBeNull();
    expect(transfer.targetVehicleName).toBeNull();
    expect(transfer.notes).toBe("Reserva de liquidez");
    expect(transfer.isFullLiquidation).toBe(false);
    expect(transfer.createdAt).toBe("2026-11-15T10:30:00.000Z");

    const persistedTransfer = await container.repositories.transactions.findById(
      USER_ID,
      transfer.id,
    );
    expect(persistedTransfer).not.toBeNull();
    expect(persistedTransfer?.amountCents).toBe(150_000);
    expect(persistedTransfer?.yearMonth).toBe("2026-11");

    const buy = await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-11-10",
      type: "buy",
      sourceAccountId: checking.id,
      targetVehicleId: fundA.id,
      amountCents: 100_000,
    });
    expect(buy.yearMonth).toBe("2026-11");
    expect(buy.sourceAccountName).toBe("Cuenta Corriente");
    expect(buy.targetVehicleName).toBe("MSCI World");

    const sell = await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-11-12",
      type: "sell",
      sourceVehicleId: fundA.id,
      targetAccountId: savings.id,
      amountCents: 40_000,
      isFullLiquidation: false,
    });
    expect(sell.yearMonth).toBe("2026-11");
    expect(sell.sourceVehicleName).toBe("MSCI World");
    expect(sell.targetAccountName).toBe("Cuenta Remunerada");
    expect(sell.isFullLiquidation).toBe(false);

    // Una venta parcial NO archiva el vehículo ni crea valoración a 0
    const fundAAfterSell = await container.repositories.vehicles.findById(
      USER_ID,
      fundA.id,
    );
    expect(fundAAfterSell?.archivedAt).toBeNull();
    const allValuations = await container.db.select().from(valuations);
    expect(allValuations).toHaveLength(0);

    const switchTx = await container.useCases.transactions.record.execute(
      USER_ID,
      {
        date: "2026-11-14",
        type: "switch",
        sourceVehicleId: fundA.id,
        targetVehicleId: fundB.id,
        amountCents: 25_000,
      },
    );
    expect(switchTx.yearMonth).toBe("2026-11");
    expect(switchTx.sourceVehicleName).toBe("MSCI World");
    expect(switchTx.targetVehicleName).toBe("Emerging Markets");
  });

  it("actualiza inmediatamente currentBalanceCents y hasHistory en AccountRepository tras una transfer", async () => {
    const origin = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Origen",
      institution: "Banco A",
      type: "checking",
      initialBalanceCents: 300_000,
      startMonth: "2026-01",
    });
    const dest = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Destino",
      institution: "Banco B",
      type: "savings",
      initialBalanceCents: 50_000,
      startMonth: "2026-01",
    });

    expect(
      await container.repositories.accounts.hasHistory(USER_ID, origin.id),
    ).toBe(false);
    expect(
      await container.repositories.accounts.hasHistory(USER_ID, dest.id),
    ).toBe(false);

    await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-11-15",
      type: "transfer",
      sourceAccountId: origin.id,
      targetAccountId: dest.id,
      amountCents: 120_000,
    });

    expect(
      await container.repositories.accounts.getCurrentBalanceCents(
        USER_ID,
        origin.id,
      ),
    ).toBe(180_000);
    expect(
      await container.repositories.accounts.getCurrentBalanceCents(
        USER_ID,
        dest.id,
      ),
    ).toBe(170_000);
    expect(
      await container.repositories.accounts.hasHistory(USER_ID, origin.id),
    ).toBe(true);
    expect(
      await container.repositories.accounts.hasHistory(USER_ID, dest.id),
    ).toBe(true);
  });

  it("lanza NotFoundError si alguna cuenta o vehículo no existe o pertenece a otro userId", async () => {
    const myAccount = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Mi Cuenta",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });
    const otherAccount = await container.useCases.accounts.create.execute(
      OTHER_USER_ID,
      {
        name: "Cuenta Ajena",
        institution: "Santander",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      },
    );
    const otherVehicle = await container.useCases.vehicles.create.execute(
      OTHER_USER_ID,
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 50_000,
        startMonth: "2026-01",
      },
    );

    await expect(
      container.useCases.transactions.record.execute(USER_ID, {
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: myAccount.id,
        targetAccountId: otherAccount.id,
        amountCents: 10_000,
      }),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.transactions.record.execute(USER_ID, {
        date: "2026-11-15",
        type: "buy",
        sourceAccountId: myAccount.id,
        targetVehicleId: otherVehicle.id,
        amountCents: 10_000,
      }),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.transactions.record.execute(USER_ID, {
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: "99999999-9999-4999-8999-999999999999",
        targetAccountId: myAccount.id,
        amountCents: 10_000,
      }),
    ).rejects.toThrow(NotFoundError);
  });

  it("lanza ConflictError si alguna cuenta o vehículo implicado está archivado", async () => {
    const activeAcc = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Activa",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });
    const archivedAcc = await container.useCases.accounts.create.execute(
      USER_ID,
      {
        name: "Archivada",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      },
    );
    await container.useCases.accounts.archive.execute(USER_ID, archivedAcc.id);

    const archivedVeh = await container.useCases.vehicles.create.execute(
      USER_ID,
      {
        name: "Vehículo Archivado",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
      },
    );
    await container.useCases.vehicles.archive.execute(USER_ID, archivedVeh.id);

    await expect(
      container.useCases.transactions.record.execute(USER_ID, {
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: activeAcc.id,
        targetAccountId: archivedAcc.id,
        amountCents: 10_000,
      }),
    ).rejects.toThrow(ConflictError);

    await expect(
      container.useCases.transactions.record.execute(USER_ID, {
        date: "2026-11-15",
        type: "buy",
        sourceAccountId: activeAcc.id,
        targetVehicleId: archivedVeh.id,
        amountCents: 10_000,
      }),
    ).rejects.toThrow(ConflictError);

    await expect(
      container.useCases.transactions.record.execute(USER_ID, {
        date: "2026-11-15",
        type: "sell",
        sourceVehicleId: archivedVeh.id,
        targetAccountId: activeAcc.id,
        amountCents: 10_000,
      }),
    ).rejects.toThrow(ConflictError);
  });
});
