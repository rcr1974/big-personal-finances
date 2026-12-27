import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";

const USER_A = "user-a";
const USER_B = "user-b";

describe("GetMonthlyCloseDraftUseCase sobre SQLite :memory:", () => {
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

  it("sugiere L.next() cuando hay mes cerrado y detecta skippedMonths al pedir un mes posterior", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Nómina",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 300_000,
      startMonth: "2026-09",
    });

    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "MSCI World",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "IWDA.AS",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2026-09",
      infoUnits: "100",
      infoUnitPriceCents: 10_000,
    });

    // Cerramos 2026-09 directamente en monthly_flows y guardamos valoración de 2026-09
    await container.repositories.monthlyFlows.upsert(
      USER_A,
      createMonthlyFlow({
        id: crypto.randomUUID(),
        userId: USER_A,
        accountId: account.id,
        yearMonth: "2026-09",
        incomeCents: 250_000,
        expenseCents: 150_000,
        adjustmentCents: 0,
        isClosed: true,
        nowIso: clock.nowIso(),
      }),
    );
    await container.useCases.valuations.upsert.execute(
      USER_A,
      vehicle.id,
      "2026-09",
      {
        totalValueCents: 1_050_000,
        infoUnits: "100",
        infoUnitPriceCents: 10_500,
      },
    );

    // Compra en 2026-11 para comprobar transactions y netVehicleFlowsInMonthCents
    await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-11-05",
      type: "buy",
      sourceAccountId: account.id,
      targetVehicleId: vehicle.id,
      amountCents: 100_000,
      notes: "Aportación mensual",
    });

    // Datos de otro usuario no deben contaminar el borrador
    await container.useCases.accounts.create.execute(USER_B, {
      name: "Cuenta Ajena",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 999_999,
      startMonth: "2026-01",
    });

    // Sin ?yearMonth: L = 2026-09, clock = 2026-11 -> sugiere 2026-10
    const suggestedDraft =
      await container.useCases.monthlyClose.getDraft.execute(USER_A);
    expect(suggestedDraft.yearMonth).toBe("2026-10");
    expect(suggestedDraft.isMonthClosed).toBe(false);
    expect(suggestedDraft.skippedMonths).toEqual([]);
    expect(suggestedDraft.transactions).toEqual([]);
    expect(suggestedDraft.accountFlows).toHaveLength(1);
    expect(suggestedDraft.accountFlows[0]?.openingBalanceCents).toBe(400_000);
    expect(suggestedDraft.vehicleValuations).toHaveLength(1);
    expect(suggestedDraft.vehicleValuations[0]).toMatchObject({
      vehicleId: vehicle.id,
      yahooTicker: "IWDA.AS",
      previousValueCents: 1_050_000,
      netVehicleFlowsInMonthCents: 0,
      totalValueCents: 1_050_000,
      hasExplicitValuation: false,
      infoUnits: "100",
      infoUnitPriceCents: 10_500,
    });

    // Con ?yearMonth=2026-11: detecta 2026-10 como mes saltado e incluye compra de noviembre
    const novDraft = await container.useCases.monthlyClose.getDraft.execute(
      USER_A,
      "2026-11",
    );
    expect(novDraft.yearMonth).toBe("2026-11");
    expect(novDraft.skippedMonths).toEqual(["2026-10"]);
    expect(novDraft.transactions).toHaveLength(1);
    expect(novDraft.transactions[0]?.sourceAccountName).toBe("Cuenta Nómina");
    expect(novDraft.transactions[0]?.targetVehicleName).toBe("MSCI World");
    expect(novDraft.vehicleValuations[0]).toMatchObject({
      previousValueCents: 1_050_000,
      netVehicleFlowsInMonthCents: 100_000,
      totalValueCents: 1_050_000,
      hasExplicitValuation: false,
    });
  });

  it("acota el mes sugerido a clock.currentYearMonth() si el mes actual ya está cerrado y usa startMonth si no hay meses cerrados", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Principal",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-09",
    });

    // Sin ningún mes cerrado -> sugiere clock (2026-11) y skippedMonths = [2026-09, 2026-10]
    const initialDraft =
      await container.useCases.monthlyClose.getDraft.execute(USER_A);
    expect(initialDraft.yearMonth).toBe("2026-11");
    expect(initialDraft.skippedMonths).toEqual(["2026-09", "2026-10"]);

    // Cerramos 2026-11 -> L.next() sería 2026-12 > clock (2026-11), se acota a 2026-11
    await container.repositories.monthlyFlows.upsert(
      USER_A,
      createMonthlyFlow({
        id: crypto.randomUUID(),
        userId: USER_A,
        accountId: account.id,
        yearMonth: "2026-11",
        incomeCents: 200_000,
        expenseCents: 100_000,
        adjustmentCents: 0,
        isClosed: true,
        nowIso: clock.nowIso(),
      }),
    );

    const clampedDraft =
      await container.useCases.monthlyClose.getDraft.execute(USER_A);
    expect(clampedDraft.yearMonth).toBe("2026-11");
    expect(clampedDraft.isMonthClosed).toBe(true);
    expect(clampedDraft.skippedMonths).toEqual([]);
  });

  it("detecta meses saltados con cuentas parcialmente cerradas, expone isArchived en vehículos liquidados y despeja skippedMonths en meses solo con vehículos", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Histórico",
      isinOrTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2026-09",
    });

    const accLate1 = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Nueva 1",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-10",
      },
    );
    await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Nueva 2",
      institution: "ING",
      type: "savings",
      initialBalanceCents: 200_000,
      startMonth: "2026-10",
    });

    // Solo una de las dos cuentas está cerrada en 2026-10 -> 2026-10 sigue pendiente
    await container.repositories.monthlyFlows.upsert(
      USER_A,
      createMonthlyFlow({
        id: crypto.randomUUID(),
        userId: USER_A,
        accountId: accLate1.id,
        yearMonth: "2026-10",
        incomeCents: 50_000,
        expenseCents: 10_000,
        adjustmentCents: 0,
        isClosed: true,
        nowIso: clock.nowIso(),
      }),
    );

    // 2026-09 tiene el vehículo sin valoración y 2026-10 solo tiene 1 de las 2 cuentas cerradas
    const draftBeforeEmpty =
      await container.useCases.monthlyClose.getDraft.execute(
        USER_A,
        "2026-11",
      );
    expect(draftBeforeEmpty.skippedMonths).toEqual(["2026-09", "2026-10"]);

    // Sin cuentas cerradas previas (solo 2026-09 con vehículo, cuenta en 2026-11):
    const vehicleOnlyUser = "user-vehicle-only";
    const soloVehicle = await container.useCases.vehicles.create.execute(
      vehicleOnlyUser,
      {
        name: "Plan Pensiones",
        isinOrTicker: null,
        type: "pension_plan",
        institution: "Indexa",
        initialValueCents: 400_000,
        startMonth: "2026-09",
      },
    );
    await container.useCases.accounts.create.execute(vehicleOnlyUser, {
      name: "Cuenta Noviembre",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-11",
    });

    const beforeCloseEmpty =
      await container.useCases.monthlyClose.getDraft.execute(
        vehicleOnlyUser,
        "2026-11",
      );
    expect(beforeCloseEmpty.skippedMonths).toEqual(["2026-09", "2026-10"]);

    await container.useCases.monthlyClose.closeEmpty.execute(
      vehicleOnlyUser,
      { yearMonth: "2026-09" },
    );

    const afterCloseSep =
      await container.useCases.monthlyClose.getDraft.execute(
        vehicleOnlyUser,
        "2026-11",
      );
    expect(afterCloseSep.skippedMonths).toEqual(["2026-10"]);

    const sepDraft = await container.useCases.monthlyClose.getDraft.execute(
      vehicleOnlyUser,
      "2026-09",
    );
    expect(sepDraft.isMonthClosed).toBe(true);
    expect(sepDraft.vehicleValuations[0]?.isArchived).toBe(false);

    // Venta total en 2026-11 deja el vehículo archivado con isArchived=true y valoración 0 €
    await container.useCases.transactions.record.execute(USER_A, {
      date: "2026-11-10",
      type: "sell",
      sourceVehicleId: vehicle.id,
      targetAccountId: accLate1.id,
      amountCents: 520_000,
      isFullLiquidation: true,
    });

    const novDraftWithArchived =
      await container.useCases.monthlyClose.getDraft.execute(
        USER_A,
        "2026-11",
      );
    const archivedRow = novDraftWithArchived.vehicleValuations.find(
      (v) => v.vehicleId === vehicle.id,
    );
    expect(archivedRow?.isArchived).toBe(true);
    expect(archivedRow?.totalValueCents).toBe(0);
    expect(soloVehicle.id).toBeTruthy();
  });
});
