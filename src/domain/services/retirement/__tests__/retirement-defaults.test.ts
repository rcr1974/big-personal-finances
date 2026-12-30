import { describe, expect, it } from "vitest";
import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { GetRetirementDefaultsResponseSchema } from "@/shared/contracts/retirement.contract";
import {
  buildRetirementPatrimonialSnapshot,
  calculateRetirementDefaults,
} from "../retirement-defaults";

const USER_ID = "user-test";
const NOW_ISO = "2026-04-15T10:00:00.000Z";

function makeAccount(
  overrides: Partial<Account> & Pick<Account, "id" | "name">,
): Account {
  return {
    userId: USER_ID,
    institution: "Banco Test",
    type: "checking",
    initialBalanceCents: 0,
    startMonth: "2025-01",
    bucketKey: "safety_liquidity",
    kidRiskLevel: 1,
    archivedAt: null,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
    ...overrides,
  };
}

function makeVehicle(
  overrides: Partial<Vehicle> & Pick<Vehicle, "id" | "name">,
): Vehicle {
  return {
    userId: USER_ID,
    isinOrTicker: null,
    yahooTicker: null,
    type: "etf",
    institution: "Broker Test",
    initialValueCents: 0,
    startMonth: "2025-01",
    infoUnits: null,
    infoUnitPriceCents: null,
    infoUpdatedAt: null,
    bucketKey: "liquid_growth",
    kidRiskLevel: 4,
    archivedAt: null,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
    ...overrides,
  };
}

function makeValuation(
  vehicleId: string,
  yearMonth: string,
  totalValueCents: number,
): Valuation {
  return {
    id: `val-${vehicleId}-${yearMonth}`,
    userId: USER_ID,
    vehicleId,
    yearMonth,
    totalValueCents,
    infoUnits: null,
    infoUnitPriceCents: null,
    updatedAt: NOW_ISO,
  };
}

function makeFlow(
  accountId: string,
  yearMonth: string,
  incomeCents: number,
  expenseCents: number,
  isClosed: boolean,
): MonthlyFlow {
  return {
    id: `flow-${accountId}-${yearMonth}`,
    userId: USER_ID,
    accountId,
    yearMonth,
    incomeCents,
    expenseCents,
    adjustmentCents: 0,
    isClosed,
    updatedAt: NOW_ISO,
  };
}

function makeBuyTx(
  id: string,
  sourceAccountId: string,
  targetVehicleId: string,
  date: string,
  amountCents: number,
): CapitalTransaction {
  return {
    id,
    userId: USER_ID,
    date,
    yearMonth: date.slice(0, 7),
    type: "buy",
    sourceAccountId,
    targetAccountId: null,
    sourceVehicleId: null,
    targetVehicleId,
    amountCents,
    isFullLiquidation: false,
    notes: null,
    createdAt: NOW_ISO,
  };
}

function makeSellTx(
  id: string,
  sourceVehicleId: string,
  targetAccountId: string,
  date: string,
  amountCents: number,
): CapitalTransaction {
  return {
    id,
    userId: USER_ID,
    date,
    yearMonth: date.slice(0, 7),
    type: "sell",
    sourceAccountId: null,
    targetAccountId,
    sourceVehicleId,
    targetVehicleId: null,
    amountCents,
    isFullLiquidation: false,
    notes: null,
    createdAt: NOW_ISO,
  };
}

describe("retirement-defaults", () => {
  it("precarga patrimonio líquido, Cubo 1, Cubo 4, planes de pensiones y coste base acotado", () => {
    const asOfMonth = YearMonth.parse("2026-03");
    const accounts: Account[] = [
      makeAccount({
        id: "acc-c1",
        name: "Cuenta Emergencia",
        initialBalanceCents: 3_000_000, // 30.000 €
        bucketKey: "safety_liquidity",
      }),
      makeAccount({
        id: "acc-unassigned",
        name: "Cuenta Sin Cubo",
        initialBalanceCents: 500_000, // 5.000 €
        bucketKey: null,
      }),
      makeAccount({
        id: "acc-negative",
        name: "Cuenta Descubierto",
        initialBalanceCents: -200_000, // ignorada
        bucketKey: "safety_liquidity",
      }),
      makeAccount({
        id: "acc-archived",
        name: "Cuenta Archivada",
        initialBalanceCents: 1_000_000,
        archivedAt: NOW_ISO,
      }),
    ];

    const vehicles: Vehicle[] = [
      // Vehículo con plusvalía: valor 100.000 €, aportado 70.000 € -> coste base 70.000 €
      makeVehicle({
        id: "veh-growth",
        name: "MSCI World",
        initialValueCents: 5_000_000,
        bucketKey: "liquid_growth",
      }),
      // Plan de pensiones en pérdidas: valor 20.000 €, aportado 25.000 € -> coste base acotado a 20.000 €
      makeVehicle({
        id: "veh-pension",
        name: "Plan Pensiones",
        type: "pension_plan",
        initialValueCents: 2_500_000,
        bucketKey: "defensive_income",
      }),
      // Vehículo ilíquido Cubo 4 con reembolso neto negativo -> coste base acotado a 0 €
      makeVehicle({
        id: "veh-illiquid",
        name: "Inmueble / Alternativo",
        initialValueCents: 1_000_000,
        bucketKey: "alternatives_illiquid",
      }),
      // Archivado -> ignorado
      makeVehicle({
        id: "veh-archived",
        name: "Archivado",
        initialValueCents: 500_000,
        archivedAt: NOW_ISO,
      }),
    ];

    const valuations: Valuation[] = [
      makeValuation("veh-growth", "2026-03", 10_000_000),
      makeValuation("veh-pension", "2026-03", 2_000_000),
      makeValuation("veh-illiquid", "2026-03", 4_000_000),
    ];

    const transactions: CapitalTransaction[] = [
      makeBuyTx("tx-1", "acc-c1", "veh-growth", "2025-06-10", 2_000_000),
      makeSellTx("tx-2", "veh-illiquid", "acc-c1", "2025-09-10", 1_500_000),
    ];

    const snapshot = buildRetirementPatrimonialSnapshot({
      accounts,
      flows: [],
      vehicles,
      valuations,
      transactions,
      asOfMonth,
    });

    // Cuenta c1: 30.000 - 20.000 (buy) + 15.000 (sell) = 25.000 €
    // Cuenta sin asignar: 5.000 €
    // Total cuentas cash positivas: 30.000 € (3_000_000 cents)
    expect(snapshot.safetyBucketCents).toBe(2_500_000);
    expect(snapshot.totalCashAccountsCents).toBe(3_000_000);
    // Líquido: 25.000 (c1) + 5.000 (unassigned) + 100.000 (growth) + 20.000 (pension) = 150.000 €
    expect(snapshot.initialLiquidCapitalCents).toBe(15_000_000);
    // Coste base líquido: 25.000 + 5.000 + 70.000 + 20.000 (clamped) = 120.000 €
    expect(snapshot.initialLiquidCostBasisCents).toBe(12_000_000);
    // Ilíquido Cubo 4: 40.000 €, netContributed = 10.000 - 15.000 = -5.000 -> clamped 0
    expect(snapshot.illiquidAssetsCents).toBe(4_000_000);
    expect(snapshot.initialIlliquidCostBasisCents).toBe(0);
    // Planes de pensiones en cubos líquidos
    expect(snapshot.pensionPlansInLiquidCents).toBe(2_000_000);
  });

  it("calcula medias de los últimos <= 12 meses cerrados ignorando meses abiertos y futuros", () => {
    const asOfMonth = YearMonth.parse("2026-03");
    const acc1 = makeAccount({
      id: "acc-1",
      name: "Principal",
      initialBalanceCents: 1_000_000,
    });
    const acc2 = makeAccount({
      id: "acc-2",
      name: "Secundaria",
      initialBalanceCents: 500_000,
    });

    const flows: MonthlyFlow[] = [];
    // 14 meses cerrados anteriores: 2025-01..2026-02 (solo los últimos 12 deben entrar: 2025-03..2026-02)
    const months = [
      "2025-01",
      "2025-02",
      "2025-03",
      "2025-04",
      "2025-05",
      "2025-06",
      "2025-07",
      "2025-08",
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ];
    for (const ym of months) {
      const isOldExcluded = ym === "2025-01" || ym === "2025-02";
      const income = isOldExcluded ? 9_999_999 : 300_000;
      const expense = isOldExcluded ? 100 : 180_000;
      flows.push(makeFlow("acc-1", ym, income, expense, true));
      flows.push(makeFlow("acc-2", ym, 50_000, 20_000, true));
    }
    // 2026-03 parcialmente abierto (una cuenta cerrada, otra abierta -> debe excluirse)
    flows.push(makeFlow("acc-1", "2026-03", 800_000, 100_000, true));
    flows.push(makeFlow("acc-2", "2026-03", 100_000, 100_000, false));
    // Mes futuro cerrado -> debe excluirse
    flows.push(makeFlow("acc-1", "2026-04", 900_000, 50_000, true));

    const defaults = calculateRetirementDefaults({
      accounts: [acc1, acc2],
      flows,
      vehicles: [],
      valuations: [],
      transactions: [],
      asOfMonth,
    });

    expect(defaults.closedMonthsSampleCount).toBe(12);
    expect(defaults.averageClosedMonthlyIncomeCents).toBe(350_000);
    expect(defaults.averageClosedMonthlyExpenseCents).toBe(200_000);
    expect(defaults.averageClosedMonthlySavingsCents).toBe(150_000);
    expect(defaults.suggestedMonthlyContributionCents).toBe(150_000);
    expect(defaults.suggestedScenario.monthlyContributionCents).toBe(150_000);
    expect(defaults.suggestedScenario.monthlyRetirementExpenseCents).toBe(
      200_000,
    );
    expect(() =>
      GetRetirementDefaultsResponseSchema.parse(defaults),
    ).not.toThrow();
  });

  it("con ahorro medio negativo fija suggestedMonthlyContributionCents en 0 y preserva el signo en savings", () => {
    const asOfMonth = YearMonth.parse("2026-03");
    const acc = makeAccount({ id: "acc-1", name: "Principal" });
    const defaults = calculateRetirementDefaults({
      accounts: [acc],
      flows: [makeFlow("acc-1", "2026-02", 180_000, 230_000, true)],
      vehicles: [],
      valuations: [],
      transactions: [],
      asOfMonth,
    });

    expect(defaults.closedMonthsSampleCount).toBe(1);
    expect(defaults.averageClosedMonthlySavingsCents).toBe(-50_000);
    expect(defaults.suggestedMonthlyContributionCents).toBe(0);
    expect(defaults.suggestedScenario.monthlyContributionCents).toBe(0);
  });

  it("con base vacía devuelve presets por defecto y un suggestedScenario válido", () => {
    const defaults = calculateRetirementDefaults({
      accounts: [],
      flows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      asOfMonth: YearMonth.parse("2026-03"),
    });

    expect(defaults.initialLiquidCapitalCents).toBe(0);
    expect(defaults.closedMonthsSampleCount).toBe(0);
    expect(defaults.returnSource).toBe("default_preset");
    expect(defaults.presets.base.realReturnBps).toBe(350);
    expect(defaults.suggestedScenario.monthlyRetirementExpenseCents).toBe(
      200_000,
    );
    expect(() =>
      GetRetirementDefaultsResponseSchema.parse(defaults),
    ).not.toThrow();
  });
});
