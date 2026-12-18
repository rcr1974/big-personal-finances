import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { valuations } from "@/infrastructure/persistence/drizzle/schema";

const USER_ID = "user-test-s08";
const OTHER_USER_ID = "user-other-s08";

describe("Transactions CRUD use cases — SQLite :memory: (S08)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-10-20T09:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  async function seedCatalog() {
    const accChecking = await container.useCases.accounts.create.execute(
      USER_ID,
      {
        name: "Cuenta Corriente",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 500_000,
        startMonth: "2026-01",
      },
    );
    const accSavings = await container.useCases.accounts.create.execute(
      USER_ID,
      {
        name: "Cuenta Remunerada",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      },
    );
    const fundWorld = await container.useCases.vehicles.create.execute(
      USER_ID,
      {
        name: "Vanguard MSCI World",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 300_000,
        startMonth: "2026-01",
      },
    );
    const fundEm = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Emerging Markets",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    return { accChecking, accSavings, fundWorld, fundEm };
  }

  describe("ListTransactionsUseCase", () => {
    it("ordena por date DESC y createdAt DESC, aísla por userId y resuelve nombres incluso en entidades archivadas", async () => {
      const { accChecking, accSavings, fundWorld, fundEm } =
        await seedCatalog();

      const otherAcc1 = await container.useCases.accounts.create.execute(
        OTHER_USER_ID,
        {
          name: "Ajena 1",
          institution: "ING",
          type: "checking",
          initialBalanceCents: 100_000,
          startMonth: "2026-01",
        },
      );
      const otherAcc2 = await container.useCases.accounts.create.execute(
        OTHER_USER_ID,
        {
          name: "Ajena 2",
          institution: "ING",
          type: "savings",
          initialBalanceCents: 0,
          startMonth: "2026-01",
        },
      );
      await container.useCases.transactions.record.execute(OTHER_USER_ID, {
        date: "2026-11-20",
        type: "transfer",
        sourceAccountId: otherAcc1.id,
        targetAccountId: otherAcc2.id,
        amountCents: 10_000,
      });

      clock.setIso("2026-10-10T08:00:00.000Z");
      const tx1 = await container.useCases.transactions.record.execute(USER_ID, {
        date: "2026-10-10",
        type: "transfer",
        sourceAccountId: accChecking.id,
        targetAccountId: accSavings.id,
        amountCents: 50_000,
        notes: "Primera",
      });

      clock.setIso("2026-11-05T08:00:00.000Z");
      const tx2EarlierSameDay =
        await container.useCases.transactions.record.execute(USER_ID, {
          date: "2026-11-05",
          type: "buy",
          sourceAccountId: accChecking.id,
          targetVehicleId: fundWorld.id,
          amountCents: 80_000,
        });

      clock.setIso("2026-11-05T14:30:00.000Z");
      const tx3LaterSameDay =
        await container.useCases.transactions.record.execute(USER_ID, {
          date: "2026-11-05",
          type: "switch",
          sourceVehicleId: fundWorld.id,
          targetVehicleId: fundEm.id,
          amountCents: 20_000,
        });

      clock.setIso("2026-11-15T10:00:00.000Z");
      const tx4FullSell = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-11-15",
          type: "sell",
          sourceVehicleId: fundWorld.id,
          targetAccountId: accSavings.id,
          amountCents: 350_000,
          isFullLiquidation: true,
        },
      );

      // fundWorld quedó archivado por la venta total; su nombre debe seguir resolviéndose
      const listed = await container.useCases.transactions.list.execute(
        USER_ID,
        {},
      );
      expect(listed.totalCount).toBe(4);
      expect(listed.transactions.map((t) => t.id)).toEqual([
        tx4FullSell.id,
        tx3LaterSameDay.id,
        tx2EarlierSameDay.id,
        tx1.id,
      ]);
      expect(listed.transactions[0]?.sourceVehicleName).toBe(
        "Vanguard MSCI World",
      );
      expect(listed.transactions[0]?.targetAccountName).toBe(
        "Cuenta Remunerada",
      );
      expect(listed.transactions[1]?.sourceVehicleName).toBe(
        "Vanguard MSCI World",
      );
      expect(listed.transactions[1]?.targetVehicleName).toBe(
        "Emerging Markets",
      );
      expect(listed.transactions[3]?.sourceAccountName).toBe(
        "Cuenta Corriente",
      );
      expect(listed.transactions[3]?.targetAccountName).toBe(
        "Cuenta Remunerada",
      );
    });

    it("aplica filtros combinables: fromDate, toDate, type, accountId (origen o destino) y vehicleId (origen o destino)", async () => {
      const { accChecking, accSavings, fundWorld, fundEm } =
        await seedCatalog();

      const txTransfer = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-05",
          type: "transfer",
          sourceAccountId: accChecking.id,
          targetAccountId: accSavings.id,
          amountCents: 50_000,
        },
      );
      const txBuy = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-20",
          type: "buy",
          sourceAccountId: accSavings.id,
          targetVehicleId: fundWorld.id,
          amountCents: 40_000,
        },
      );
      const txSwitch = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-11-01",
          type: "switch",
          sourceVehicleId: fundWorld.id,
          targetVehicleId: fundEm.id,
          amountCents: 20_000,
        },
      );
      const txSell = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-11-18",
          type: "sell",
          sourceVehicleId: fundEm.id,
          targetAccountId: accChecking.id,
          amountCents: 15_000,
        },
      );

      // Rango de fechas
      const byRange = await container.useCases.transactions.list.execute(
        USER_ID,
        {
          fromDate: "2026-10-15",
          toDate: "2026-11-10",
        },
      );
      expect(byRange.totalCount).toBe(2);
      expect(byRange.transactions.map((t) => t.id)).toEqual([
        txSwitch.id,
        txBuy.id,
      ]);

      // accountId coincide tanto en origen (txBuy) como en destino (txTransfer)
      const bySavingsAccount =
        await container.useCases.transactions.list.execute(USER_ID, {
          accountId: accSavings.id,
        });
      expect(bySavingsAccount.totalCount).toBe(2);
      expect(bySavingsAccount.transactions.map((t) => t.id)).toEqual([
        txBuy.id,
        txTransfer.id,
      ]);

      // vehicleId coincide tanto en origen (txSell) como en destino (txSwitch)
      const byFundEm = await container.useCases.transactions.list.execute(
        USER_ID,
        {
          vehicleId: fundEm.id,
        },
      );
      expect(byFundEm.totalCount).toBe(2);
      expect(byFundEm.transactions.map((t) => t.id)).toEqual([
        txSell.id,
        txSwitch.id,
      ]);

      // Combinación de type + accountId + fromDate
      const combined = await container.useCases.transactions.list.execute(
        USER_ID,
        {
          type: "sell",
          accountId: accChecking.id,
          fromDate: "2026-11-01",
        },
      );
      expect(combined.totalCount).toBe(1);
      expect(combined.transactions[0]?.id).toBe(txSell.id);
    });
  });

  describe("UpdateTransactionUseCase", () => {
    it("recalcula yearMonth al cambiar date de 2026-10-20 a 2026-11-02 y persiste el cambio", async () => {
      const { accChecking, accSavings } = await seedCatalog();

      const created = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-20",
          type: "transfer",
          sourceAccountId: accChecking.id,
          targetAccountId: accSavings.id,
          amountCents: 100_000,
          notes: "Original",
        },
      );
      expect(created.yearMonth).toBe("2026-10");

      const updated = await container.useCases.transactions.update.execute(
        USER_ID,
        created.id,
        {
          date: "2026-11-02",
          amountCents: 125_000,
          notes: "  Corregido  ",
        },
      );

      expect(updated.date).toBe("2026-11-02");
      expect(updated.yearMonth).toBe("2026-11");
      expect(updated.amountCents).toBe(125_000);
      expect(updated.notes).toBe("Corregido");
      expect(updated.sourceAccountName).toBe("Cuenta Corriente");
      expect(updated.targetAccountName).toBe("Cuenta Remunerada");

      const reloaded = await container.repositories.transactions.findById(
        USER_ID,
        created.id,
      );
      expect(reloaded?.date).toBe("2026-11-02");
      expect(reloaded?.yearMonth).toBe("2026-11");
      expect(reloaded?.amountCents).toBe(125_000);
    });

    it("permite cambiar tipo y participantes válidos y rechaza combinaciones inválidas", async () => {
      const { accChecking, accSavings, fundWorld } = await seedCatalog();

      const created = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-20",
          type: "transfer",
          sourceAccountId: accChecking.id,
          targetAccountId: accSavings.id,
          amountCents: 60_000,
        },
      );

      await expect(
        container.useCases.transactions.update.execute(USER_ID, created.id, {
          type: "buy",
          targetVehicleId: fundWorld.id,
        }),
      ).rejects.toThrow(ValidationError);

      const converted = await container.useCases.transactions.update.execute(
        USER_ID,
        created.id,
        {
          type: "buy",
          targetAccountId: null,
          targetVehicleId: fundWorld.id,
        },
      );
      expect(converted.type).toBe("buy");
      expect(converted.sourceAccountName).toBe("Cuenta Corriente");
      expect(converted.targetAccountName).toBeNull();
      expect(converted.targetVehicleName).toBe("Vanguard MSCI World");
    });

    it("permite editar importe/notas de una Venta Total ya archivada preservando isFullLiquidation y bloquea cambiar su tipo", async () => {
      const { accSavings, fundWorld } = await seedCatalog();

      const fullSell = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-20",
          type: "sell",
          sourceVehicleId: fundWorld.id,
          targetAccountId: accSavings.id,
          amountCents: 300_000,
          isFullLiquidation: true,
        },
      );

      const edited = await container.useCases.transactions.update.execute(
        USER_ID,
        fullSell.id,
        {
          amountCents: 305_000,
          notes: "Liquidación neta tras retención",
        },
      );
      expect(edited.isFullLiquidation).toBe(true);
      expect(edited.amountCents).toBe(305_000);
      expect(edited.sourceVehicleName).toBe("Vanguard MSCI World");

      await expect(
        container.useCases.transactions.update.execute(USER_ID, fullSell.id, {
          type: "buy",
          sourceVehicleId: null,
          targetAccountId: null,
          sourceAccountId: accSavings.id,
          targetVehicleId: fundWorld.id,
        }),
      ).rejects.toThrow(ValidationError);
    });

    it("lanza NotFoundError si la transacción o una entidad referenciada no existe o es de otro userId", async () => {
      const { accChecking, accSavings } = await seedCatalog();

      const otherAcc = await container.useCases.accounts.create.execute(
        OTHER_USER_ID,
        {
          name: "Cuenta Ajena",
          institution: "ING",
          type: "savings",
          initialBalanceCents: 0,
          startMonth: "2026-01",
        },
      );

      const created = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-20",
          type: "transfer",
          sourceAccountId: accChecking.id,
          targetAccountId: accSavings.id,
          amountCents: 50_000,
        },
      );

      // Transacción de otro usuario
      await expect(
        container.useCases.transactions.update.execute(
          OTHER_USER_ID,
          created.id,
          { amountCents: 75_000 },
        ),
      ).rejects.toThrow(NotFoundError);

      // Transacción inexistente
      await expect(
        container.useCases.transactions.update.execute(
          USER_ID,
          "99999999-9999-4999-8999-999999999999",
          { amountCents: 75_000 },
        ),
      ).rejects.toThrow(NotFoundError);

      // Entidad destino ajena
      await expect(
        container.useCases.transactions.update.execute(USER_ID, created.id, {
          targetAccountId: otherAcc.id,
        }),
      ).rejects.toThrow(NotFoundError);
    });

    it("lanza ConflictError al reasignar un participante a una cuenta o vehículo archivado distinto al original", async () => {
      const { accChecking, accSavings, fundWorld } = await seedCatalog();

      const archivedAccount = await container.useCases.accounts.create.execute(
        USER_ID,
        {
          name: "Cuenta Cerrada",
          institution: "ING",
          type: "savings",
          initialBalanceCents: 0,
          startMonth: "2026-01",
        },
      );
      await container.useCases.accounts.archive.execute(
        USER_ID,
        archivedAccount.id,
      );

      const archivedVehicle = await container.useCases.vehicles.create.execute(
        USER_ID,
        {
          name: "Fondo Archivado",
          type: "etf",
          institution: "MyInvestor",
          initialValueCents: 0,
          startMonth: "2026-01",
        },
      );
      await container.useCases.vehicles.archive.execute(
        USER_ID,
        archivedVehicle.id,
      );

      const transferTx = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-20",
          type: "transfer",
          sourceAccountId: accChecking.id,
          targetAccountId: accSavings.id,
          amountCents: 50_000,
        },
      );

      await expect(
        container.useCases.transactions.update.execute(USER_ID, transferTx.id, {
          targetAccountId: archivedAccount.id,
        }),
      ).rejects.toThrow(ConflictError);

      await expect(
        container.useCases.transactions.update.execute(USER_ID, transferTx.id, {
          sourceAccountId: archivedAccount.id,
        }),
      ).rejects.toThrow(ConflictError);

      await expect(
        container.useCases.transactions.update.execute(USER_ID, transferTx.id, {
          type: "buy",
          targetAccountId: null,
          targetVehicleId: archivedVehicle.id,
        }),
      ).rejects.toThrow(ConflictError);

      await expect(
        container.useCases.transactions.update.execute(USER_ID, transferTx.id, {
          type: "sell",
          sourceAccountId: null,
          sourceVehicleId: archivedVehicle.id,
          targetAccountId: accSavings.id,
        }),
      ).rejects.toThrow(ConflictError);

      // Comprobar que el movimiento original permanece intacto y permite editar con entidad activa
      const validUpdate = await container.useCases.transactions.update.execute(
        USER_ID,
        transferTx.id,
        {
          type: "buy",
          targetAccountId: null,
          targetVehicleId: fundWorld.id,
        },
      );
      expect(validUpdate.targetVehicleId).toBe(fundWorld.id);
    });
  });

  describe("DeleteTransactionUseCase", () => {
    it("elimina físicamente la transacción sin desarchivar vehículos ni eliminar valoraciones", async () => {
      const { accSavings, fundWorld } = await seedCatalog();

      const fullSell = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-20",
          type: "sell",
          sourceVehicleId: fundWorld.id,
          targetAccountId: accSavings.id,
          amountCents: 300_000,
          isFullLiquidation: true,
        },
      );

      await container.useCases.transactions.remove.execute(
        USER_ID,
        fullSell.id,
      );

      const deleted = await container.repositories.transactions.findById(
        USER_ID,
        fullSell.id,
      );
      expect(deleted).toBeNull();

      // El vehículo sigue archivado y la valoración a 0 permanece intacta
      const vehicleAfter = await container.repositories.vehicles.findById(
        USER_ID,
        fundWorld.id,
      );
      expect(vehicleAfter?.archivedAt).not.toBeNull();
      const valRows = await container.db.select().from(valuations);
      expect(valRows).toHaveLength(1);
    });

    it("lanza NotFoundError si la transacción ya no existe o pertenece a otro userId", async () => {
      const { accChecking, accSavings } = await seedCatalog();

      const created = await container.useCases.transactions.record.execute(
        USER_ID,
        {
          date: "2026-10-20",
          type: "transfer",
          sourceAccountId: accChecking.id,
          targetAccountId: accSavings.id,
          amountCents: 25_000,
        },
      );

      await expect(
        container.useCases.transactions.remove.execute(
          OTHER_USER_ID,
          created.id,
        ),
      ).rejects.toThrow(NotFoundError);

      await container.useCases.transactions.remove.execute(USER_ID, created.id);

      await expect(
        container.useCases.transactions.remove.execute(USER_ID, created.id),
      ).rejects.toThrow(NotFoundError);
    });
  });
});
