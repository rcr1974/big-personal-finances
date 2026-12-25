import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";

const USER_A = "user-s16-a";
const USER_B = "user-s16-b";

describe("ExecuteMonthlyCloseUseCase (cierre atómico y validaciones)", () => {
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

  it("cierra atómicamente 2 cuentas y 2 vehículos en 2026-11, sincroniza info en vehicles solo para el mes más reciente y devuelve resumen exacto", async () => {
    const checking = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Cuenta Nómina",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 500_000,
        startMonth: "2026-09",
      },
    );
    const savings = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Remunerada",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 200_000,
      startMonth: "2026-09",
    });

    const fund = await container.useCases.vehicles.create.execute(USER_A, {
      name: "MSCI World",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2026-09",
      infoUnits: "100",
      infoUnitPriceCents: 10_000,
    });
    const etf = await container.useCases.vehicles.create.execute(USER_A, {
      name: "VWCE",
      isinOrTicker: "IE00BK5BQT80",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 500_000,
      startMonth: "2026-09",
    });

    clock.setIso("2026-11-30T20:00:00.000Z");

    const result = await container.useCases.monthlyClose.execute.execute(
      USER_A,
      {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: checking.id,
            incomeCents: 250_000,
            expenseCents: 150_000,
            adjustmentCents: 0,
          },
          {
            accountId: savings.id,
            incomeCents: 5_000,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: fund.id,
            totalValueCents: 1_100_000,
            infoUnits: "100",
            infoUnitPriceCents: 11_000,
          },
          {
            vehicleId: etf.id,
            totalValueCents: 550_000,
            infoUnits: "50",
            infoUnitPriceCents: 11_000,
          },
        ],
      },
    );

    expect(result.yearMonth).toBe("2026-11");
    expect(result.closedAccountsCount).toBe(2);
    expect(result.savedValuationsCount).toBe(2);

    // Before (2026-10): liquidez 700_000, cartera 1_500_000, patrimonio 2_200_000
    expect(result.summary.before).toEqual({
      liquidityCents: 700_000,
      portfolioCents: 1_500_000,
      netWorthCents: 2_200_000,
    });
    // After (2026-11): liquidez 805_000, cartera 1_650_000, patrimonio 2_455_000
    expect(result.summary.after).toEqual({
      liquidityCents: 805_000,
      portfolioCents: 1_650_000,
      netWorthCents: 2_455_000,
    });
    expect(result.summary.netWorthDeltaCents).toBe(255_000);
    expect(result.summary.monthlySavingsCents).toBe(105_000);
    expect(result.summary.anomalies).toEqual([]);

    // Todas las filas de monthly_flows en 2026-11 quedan con is_closed = true
    const persistedFlows =
      await container.repositories.monthlyFlows.findByMonth(
        USER_A,
        "2026-11",
      );
    expect(persistedFlows).toHaveLength(2);
    expect(persistedFlows.every((f) => f.isClosed)).toBe(true);

    // Todas las valoraciones se guardan y vehicles se sincroniza porque 2026-11 es el mes más reciente
    const persistedValuations =
      await container.repositories.valuations.findAll(USER_A);
    expect(persistedValuations).toHaveLength(2);

    const syncedFund = await container.repositories.vehicles.findById(
      USER_A,
      fund.id,
    );
    expect(syncedFund?.infoUnits).toBe("100");
    expect(syncedFund?.infoUnitPriceCents).toBe(11_000);
    expect(syncedFund?.infoUpdatedAt).toBe("2026-11-30T20:00:00.000Z");

    const syncedEtf = await container.repositories.vehicles.findById(
      USER_A,
      etf.id,
    );
    expect(syncedEtf?.infoUnits).toBe("50");
    expect(syncedEtf?.infoUnitPriceCents).toBe(11_000);
    expect(syncedEtf?.infoUpdatedAt).toBe("2026-11-30T20:00:00.000Z");

    // Cierre retroactivo de 2026-10 NO debe sobrescribir infoUnits/infoUnitPriceCents de 2026-11 en vehicles
    clock.setIso("2026-12-01T09:00:00.000Z");
    await container.useCases.monthlyClose.execute.execute(USER_A, {
      yearMonth: "2026-10",
      flows: [
        {
          accountId: checking.id,
          incomeCents: 200_000,
          expenseCents: 100_000,
          adjustmentCents: 0,
        },
        {
          accountId: savings.id,
          incomeCents: 0,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ],
      valuations: [
        {
          vehicleId: fund.id,
          totalValueCents: 1_020_000,
          infoUnits: "98",
          infoUnitPriceCents: 10_408,
        },
      ],
    });

    const fundAfterRetro = await container.repositories.vehicles.findById(
      USER_A,
      fund.id,
    );
    expect(fundAfterRetro?.infoUnits).toBe("100");
    expect(fundAfterRetro?.infoUnitPriceCents).toBe(11_000);
    expect(fundAfterRetro?.infoUpdatedAt).toBe("2026-11-30T20:00:00.000Z");
  });

  it("cierra también cuentas visibles del mes omitidas del payload y permite cerrar aunque existan anomalías ±25%", async () => {
    const mainAcc = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta Principal",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 400_000,
      startMonth: "2026-10",
    });
    const quietAcc = await container.useCases.accounts.create.execute(
      USER_A,
      {
        name: "Colchón",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 100_000,
        startMonth: "2026-10",
      },
    );
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "ETF Global",
      isinOrTicker: "VWCE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 1_000_000,
      startMonth: "2026-10",
    });

    // Cuenta principal cae -37,5% (400k -> 250k) y vehículo sube +30% (1.000k -> 1.300k):
    // ambas anomalías NO bloquean el cierre; quietAcc no viene en flows pero es visible y se cierra en 0/0/0.
    const result = await container.useCases.monthlyClose.execute.execute(
      USER_A,
      {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: mainAcc.id,
            incomeCents: 0,
            expenseCents: 150_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: vehicle.id,
            totalValueCents: 1_300_000,
          },
        ],
      },
    );

    expect(result.closedAccountsCount).toBe(2);
    expect(result.savedValuationsCount).toBe(1);
    expect(result.summary.anomalies).toHaveLength(2);
    expect(result.summary.anomalies.map((a) => a.code)).toEqual([
      "ACCOUNT_BALANCE_ANOMALY",
      "VEHICLE_VALUATION_ANOMALY",
    ]);

    const quietFlow =
      await container.repositories.monthlyFlows.findByAccountAndMonth(
        USER_A,
        quietAcc.id,
        "2026-11",
      );
    expect(quietFlow).not.toBeNull();
    expect(quietFlow?.isClosed).toBe(true);
    expect(quietFlow?.incomeCents).toBe(0);
    expect(quietFlow?.expenseCents).toBe(0);

    const draft = await container.useCases.monthlyClose.getDraft.execute(
      USER_A,
      "2026-11",
    );
    expect(draft.isMonthClosed).toBe(true);
  });

  it("lanza NotFoundError ante entidades ajenas y ValidationError ante yearMonth < startMonth o duplicados sin escribir nada", async () => {
    const ownAcc = await container.useCases.accounts.create.execute(USER_A, {
      name: "Propia",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-11",
    });
    const foreignAcc = await container.useCases.accounts.create.execute(
      USER_B,
      {
        name: "Ajena",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-10",
      },
    );
    const foreignVeh = await container.useCases.vehicles.create.execute(
      USER_B,
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-10",
      },
    );

    await expect(
      container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: foreignAcc.id,
            incomeCents: 0,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: ownAcc.id,
            incomeCents: 100_000,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: foreignVeh.id,
            totalValueCents: 500_000,
          },
        ],
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-10",
        flows: [
          {
            accountId: ownAcc.id,
            incomeCents: 0,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-11",
        flows: [
          {
            accountId: ownAcc.id,
            incomeCents: 10_000,
            expenseCents: 0,
            adjustmentCents: 0,
          },
          {
            accountId: ownAcc.id,
            incomeCents: 20_000,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(
      await container.repositories.monthlyFlows.findAll(USER_A),
    ).toHaveLength(0);
    expect(
      await container.repositories.valuations.findAll(USER_A),
    ).toHaveLength(0);
  });
});
