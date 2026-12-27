import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  RecordTransactionUseCase,
  type RecordTransactionRepositories,
} from "@/application/use-cases/transactions/RecordTransaction";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import {
  capitalTransactions,
  valuations,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_ID = "user-liquidation-s07";

describe("RecordTransactionUseCase — Venta Total atómica y Rollback real (SQLite :memory:)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T12:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("ejecuta la Venta Total atómica: registra venta, valora a 0,00 €, archiva vehículo limpiando info y abona en cuenta destino", async () => {
    const targetAccount = await container.useCases.accounts.create.execute(
      USER_ID,
      {
        name: "Cuenta Liquidez",
        institution: "MyInvestor",
        type: "broker_cash",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      },
    );

    const vehicle = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HCZ61",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2026-01",
      infoUnits: "100",
      infoUnitPriceCents: 10_000,
    });

    clock.setIso("2026-11-15T18:45:00.000Z");

    const dto = await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-11-15",
      type: "sell",
      sourceVehicleId: vehicle.id,
      targetAccountId: targetAccount.id,
      amountCents: 1_000_000,
      isFullLiquidation: true,
      notes: "Reembolso total del fondo",
    });

    expect(dto.type).toBe("sell");
    expect(dto.yearMonth).toBe("2026-11");
    expect(dto.isFullLiquidation).toBe(true);
    expect(dto.sourceVehicleName).toBe("Vanguard Global Stock");
    expect(dto.targetAccountName).toBe("Cuenta Liquidez");

    // 1. Existe la fila en capital_transactions
    const txRows = await container.db.select().from(capitalTransactions);
    expect(txRows).toHaveLength(1);
    expect(txRows[0]?.id).toBe(dto.id);
    expect(txRows[0]?.isFullLiquidation).toBe(true);
    expect(txRows[0]?.yearMonth).toBe("2026-11");

    // 2. Existe valoración en valuations para "2026-11" con 0,00 € e info nula
    const valRows = await container.db.select().from(valuations);
    expect(valRows).toHaveLength(1);
    expect(valRows[0]).toMatchObject({
      userId: USER_ID,
      vehicleId: vehicle.id,
      yearMonth: "2026-11",
      totalValueCents: 0,
      infoUnits: null,
      infoUnitPriceCents: null,
      updatedAt: "2026-11-15T18:45:00.000Z",
    });

    // 3. El vehículo queda archivado, sin info informativa y con valor actual 0
    const persistedVehicle = await container.repositories.vehicles.findById(
      USER_ID,
      vehicle.id,
    );
    expect(persistedVehicle).not.toBeNull();
    expect(persistedVehicle?.archivedAt).toBe("2026-11-15T18:45:00.000Z");
    expect(persistedVehicle?.infoUnits).toBeNull();
    expect(persistedVehicle?.infoUnitPriceCents).toBeNull();
    expect(persistedVehicle?.infoUpdatedAt).toBeNull();
    expect(persistedVehicle?.updatedAt).toBe("2026-11-15T18:45:00.000Z");
    expect(
      await container.repositories.vehicles.getCurrentValueCents(
        USER_ID,
        vehicle.id,
      ),
    ).toBe(0);

    // 4. La cuenta destino refleja el abono automáticamente
    expect(
      await container.repositories.accounts.getCurrentBalanceCents(
        USER_ID,
        targetAccount.id,
      ),
    ).toBe(1_100_000);
  });

  it("hace upsert sobre una valoración previa existente en el mismo mes dejándola a 0,00 €", async () => {
    const targetAccount = await container.useCases.accounts.create.execute(
      USER_ID,
      {
        name: "Cuenta Corriente",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 50_000,
        startMonth: "2026-01",
      },
    );
    const vehicle = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "ETF S&P 500",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 800_000,
      startMonth: "2026-01",
      infoUnits: "20",
      infoUnitPriceCents: 40_000,
    });

    await container.db.insert(valuations).values({
      id: "existing-val-2026-11",
      userId: USER_ID,
      vehicleId: vehicle.id,
      yearMonth: "2026-11",
      totalValueCents: 1_050_000,
      infoUnits: "20",
      infoUnitPriceCents: 52_500,
      updatedAt: "2026-11-01T09:00:00.000Z",
    });

    clock.setIso("2026-11-20T16:00:00.000Z");

    await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-11-20",
      type: "sell",
      sourceVehicleId: vehicle.id,
      targetAccountId: targetAccount.id,
      amountCents: 1_050_000,
      isFullLiquidation: true,
    });

    const valRows = await container.db.select().from(valuations);
    expect(valRows).toHaveLength(1);
    expect(valRows[0]).toMatchObject({
      id: "existing-val-2026-11",
      totalValueCents: 0,
      infoUnits: null,
      infoUnitPriceCents: null,
      updatedAt: "2026-11-20T16:00:00.000Z",
    });
    expect(
      await container.repositories.vehicles.getCurrentValueCents(
        USER_ID,
        vehicle.id,
      ),
    ).toBe(0);
  });

  it("ROLLBACK REAL: si falla el archivado del vehículo tras insertar transacción y valoración, revierte 100% en SQLite", async () => {
    const targetAccount = await container.useCases.accounts.create.execute(
      USER_ID,
      {
        name: "Cuenta Destino Rollback",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      },
    );
    const vehicle = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Fondo Rollback",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2026-01",
      infoUnits: "100",
      infoUnitPriceCents: 10_000,
    });

    let saveCalled = false;
    let upsertCalled = false;

    const failingUnitOfWork =
      new DrizzleUnitOfWork<RecordTransactionRepositories>(
        container.db,
        (tx) => {
          const txRepo = new DrizzleCapitalTransactionRepository(tx);
          const valRepo = new DrizzleValuationRepository(tx);
          const vehRepo = new DrizzleVehicleRepository(tx);

          return {
            accounts: new DrizzleAccountRepository(tx),
            transactions: {
              findById: (uid, id) => txRepo.findById(uid, id),
              save: async (uid, capitalTx) => {
                await txRepo.save(uid, capitalTx);
                saveCalled = true;
              },
            },
            valuations: {
              findLatestByVehicle: (uid, vid) =>
                valRepo.findLatestByVehicle(uid, vid),
              upsert: async (uid, valuation) => {
                await valRepo.upsert(uid, valuation);
                upsertCalled = true;
              },
            },
            vehicles: {
              findById: (uid, id) => vehRepo.findById(uid, id),
              update: async () => {
                throw new Error(
                  "Fallo controlado al archivar vehículo en paso 3",
                );
              },
            },
          };
        },
      );

    const useCase = new RecordTransactionUseCase(failingUnitOfWork, clock);

    await expect(
      useCase.execute(USER_ID, {
        date: "2026-11-15",
        type: "sell",
        sourceVehicleId: vehicle.id,
        targetAccountId: targetAccount.id,
        amountCents: 1_000_000,
        isFullLiquidation: true,
      }),
    ).rejects.toThrow("Fallo controlado al archivar vehículo en paso 3");

    // Confirmar que los pasos 1 y 2 realmente escribieron en SQLite antes del fallo
    expect(saveCalled).toBe(true);
    expect(upsertCalled).toBe(true);

    // Comprobar rollback total en SQLite
    const txRows = await container.db.select().from(capitalTransactions);
    expect(txRows).toHaveLength(0);

    const valRows = await container.db.select().from(valuations);
    expect(valRows).toHaveLength(0);

    const vehicleAfter = await container.repositories.vehicles.findById(
      USER_ID,
      vehicle.id,
    );
    expect(vehicleAfter?.archivedAt).toBeNull();
    expect(vehicleAfter?.infoUnits).toBe("100");
    expect(vehicleAfter?.infoUnitPriceCents).toBe(10_000);
    expect(vehicleAfter?.infoUpdatedAt).not.toBeNull();
    expect(
      await container.repositories.vehicles.getCurrentValueCents(
        USER_ID,
        vehicle.id,
      ),
    ).toBe(1_000_000);

    expect(
      await container.repositories.accounts.getCurrentBalanceCents(
        USER_ID,
        targetAccount.id,
      ),
    ).toBe(100_000);
  });

  it("ROLLBACK REAL: si ya existía una valoración del mismo mes y falla el archivado, conserva intacta la valoración previa", async () => {
    const targetAccount = await container.useCases.accounts.create.execute(
      USER_ID,
      {
        name: "Cuenta Destino",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 200_000,
        startMonth: "2026-01",
      },
    );
    const vehicle = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "ETF Con Valoración Previa",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2026-01",
      infoUnits: "50",
      infoUnitPriceCents: 10_000,
    });

    await container.db.insert(valuations).values({
      id: "val-prev-2026-11",
      userId: USER_ID,
      vehicleId: vehicle.id,
      yearMonth: "2026-11",
      totalValueCents: 620_000,
      infoUnits: "50",
      infoUnitPriceCents: 12_400,
      updatedAt: "2026-11-05T10:00:00.000Z",
    });

    const failingUnitOfWork =
      new DrizzleUnitOfWork<RecordTransactionRepositories>(
        container.db,
        (tx) => {
          const vehRepo = new DrizzleVehicleRepository(tx);
          return {
            accounts: new DrizzleAccountRepository(tx),
            transactions: new DrizzleCapitalTransactionRepository(tx),
            valuations: new DrizzleValuationRepository(tx),
            vehicles: {
              findById: (uid, id) => vehRepo.findById(uid, id),
              update: async () => {
                throw new Error("Fallo al archivar");
              },
            },
          };
        },
      );

    const useCase = new RecordTransactionUseCase(failingUnitOfWork, clock);

    await expect(
      useCase.execute(USER_ID, {
        date: "2026-11-18",
        type: "sell",
        sourceVehicleId: vehicle.id,
        targetAccountId: targetAccount.id,
        amountCents: 620_000,
        isFullLiquidation: true,
      }),
    ).rejects.toThrow("Fallo al archivar");

    const txRows = await container.db.select().from(capitalTransactions);
    expect(txRows).toHaveLength(0);

    const valRows = await container.db.select().from(valuations);
    expect(valRows).toHaveLength(1);
    expect(valRows[0]).toMatchObject({
      id: "val-prev-2026-11",
      totalValueCents: 620_000,
      infoUnits: "50",
      infoUnitPriceCents: 12_400,
      updatedAt: "2026-11-05T10:00:00.000Z",
    });

    const vehicleAfter = await container.repositories.vehicles.findById(
      USER_ID,
      vehicle.id,
    );
    expect(vehicleAfter?.archivedAt).toBeNull();
  });
});
