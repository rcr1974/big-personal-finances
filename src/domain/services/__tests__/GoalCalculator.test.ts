import { describe, expect, it } from "vitest";
import type { Account } from "@/domain/entities/Account";
import {
  createAnnualGoal,
  updateAnnualGoal,
  type AnnualGoal,
} from "@/domain/entities/AnnualGoal";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  GoalCalculator,
  type GoalCalculationContext,
} from "@/domain/services/GoalCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";

const USER_ID = "user-1";
const ACC_1_ID = "11111111-1111-4111-8111-111111111111";
const ACC_2_ID = "11111111-1111-4111-8111-111111111112";
const ACC_LATE_ID = "11111111-1111-4111-8111-111111111113";
const VEH_FUND_1 = "22222222-2222-4222-8222-222222222221";
const VEH_FUND_2 = "22222222-2222-4222-8222-222222222222";
const VEH_ETF_1 = "22222222-2222-4222-8222-222222222223";

function makeAccount(overrides: Partial<Account> & { id: string }): Account {
  return {
    userId: USER_ID,
    name: "Cuenta Principal",
    institution: "ING",
    type: "checking",
    initialBalanceCents: 0,
    startMonth: "2026-01",
    bucketKey: null,
    kidRiskLevel: null,
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeVehicle(overrides: Partial<Vehicle> & { id: string }): Vehicle {
  return {
    userId: USER_ID,
    name: "Vanguard Global Stock",
    isinOrTicker: null,
    yahooTicker: null,
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 0,
    startMonth: "2026-01",
    infoUnits: null,
    infoUnitPriceCents: null,
    infoUpdatedAt: null,
    bucketKey: null,
    kidRiskLevel: null,
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeFlow(
  overrides: Partial<MonthlyFlow> & { accountId: string; yearMonth: string },
): MonthlyFlow {
  return {
    id: `flow-${overrides.accountId}-${overrides.yearMonth}`,
    userId: USER_ID,
    incomeCents: 0,
    expenseCents: 0,
    adjustmentCents: 0,
    isClosed: true,
    updatedAt: "2026-06-30T10:00:00.000Z",
    ...overrides,
  };
}

function makeValuation(
  overrides: Partial<Valuation> & {
    vehicleId: string;
    yearMonth: string;
    totalValueCents: number;
  },
): Valuation {
  return {
    id: `val-${overrides.vehicleId}-${overrides.yearMonth}`,
    userId: USER_ID,
    infoUnits: null,
    infoUnitPriceCents: null,
    updatedAt: "2026-06-30T10:00:00.000Z",
    ...overrides,
  };
}

function makeTx(
  overrides: Partial<CapitalTransaction> & {
    id: string;
    yearMonth: string;
    type: CapitalTransaction["type"];
    amountCents: number;
  },
): CapitalTransaction {
  return {
    userId: USER_ID,
    date: `${overrides.yearMonth}-15`,
    sourceAccountId: null,
    targetAccountId: null,
    sourceVehicleId: null,
    targetVehicleId: null,
    isFullLiquidation: false,
    notes: null,
    createdAt: "2026-06-15T10:00:00.000Z",
    ...overrides,
  };
}

function makeGoal(overrides: Partial<AnnualGoal> = {}): AnnualGoal {
  return createAnnualGoal({
    id: overrides.id ?? "33333333-3333-4333-8333-333333333331",
    userId: overrides.userId ?? USER_ID,
    year: overrides.year ?? 2026,
    name: overrides.name ?? "Objetivo Test",
    type: overrides.type ?? "annual_savings",
    scope: overrides.scope ?? "global",
    scopeIds: overrides.scopeIds ?? [],
    targetCents: overrides.targetCents ?? 1_200_000,
    priorAccumulatedCents: overrides.priorAccumulatedCents ?? 0,
    nowIso: overrides.createdAt ?? "2026-01-05T10:00:00.000Z",
  });
}

function emptyContext(
  currentYearMonth = YearMonth.of(2026, 6),
): GoalCalculationContext {
  return {
    accounts: [],
    flows: [],
    vehicles: [],
    valuations: [],
    transactions: [],
    currentYearMonth,
  };
}

describe("AnnualGoal (invariantes de dominio)", () => {
  it("crea y actualiza objetivos aplicando trim, deduplicación de scopeIds y matriz de compatibilidad", () => {
    const goal = createAnnualGoal({
      id: "33333333-3333-4333-8333-333333333331",
      userId: USER_ID,
      year: 2026,
      name: "  Ahorro cuentas  ",
      type: "annual_savings",
      scope: "accounts",
      scopeIds: [ACC_1_ID, ACC_1_ID, ACC_2_ID],
      targetCents: 1_000_000,
      priorAccumulatedCents: 50_000,
      nowIso: "2026-01-01T10:00:00.000Z",
    });

    expect(goal.name).toBe("Ahorro cuentas");
    expect(goal.scopeIds).toEqual([ACC_1_ID, ACC_2_ID]);

    const updated = updateAnnualGoal(
      goal,
      { targetCents: 1_500_000 },
      "2026-02-01T10:00:00.000Z",
    );
    expect(updated.targetCents).toBe(1_500_000);
    expect(updated.updatedAt).toBe("2026-02-01T10:00:00.000Z");
  });

  it("rechaza combinaciones inválidas en createAnnualGoal y updateAnnualGoal", () => {
    expect(() =>
      createAnnualGoal({
        id: "33333333-3333-4333-8333-333333333331",
        userId: USER_ID,
        year: 2026,
        name: "Techo en fondos",
        type: "spending_cap",
        scope: "vehicles",
        scopeIds: [VEH_FUND_1],
        targetCents: 500_000,
        priorAccumulatedCents: 0,
        nowIso: "2026-01-01T10:00:00.000Z",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createAnnualGoal({
        id: "33333333-3333-4333-8333-333333333331",
        userId: USER_ID,
        year: 2026,
        name: "Patrimonio con previo",
        type: "net_worth_target",
        scope: "global",
        scopeIds: [],
        targetCents: 5_000_000,
        priorAccumulatedCents: 100,
        nowIso: "2026-01-01T10:00:00.000Z",
      }),
    ).toThrow(ValidationError);

    const savingsGoal = makeGoal({
      type: "annual_savings",
      scope: "global",
      priorAccumulatedCents: 100_000,
    });
    expect(() =>
      updateAnnualGoal(
        savingsGoal,
        { type: "net_worth_target" },
        "2026-02-01T10:00:00.000Z",
      ),
    ).toThrow(ValidationError);

    expect(() =>
      updateAnnualGoal(savingsGoal, {}, "2026-02-01T10:00:00.000Z"),
    ).toThrow(ValidationError);

    const tooManyUniqueIds = Array.from(
      { length: 101 },
      (_, idx) =>
        `11111111-1111-4111-8111-${String(idx).padStart(12, "0")}`,
    );
    expect(() =>
      createAnnualGoal({
        id: "33333333-3333-4333-8333-333333333331",
        userId: USER_ID,
        year: 2026,
        name: "Exceso de scopeIds",
        type: "annual_savings",
        scope: "accounts",
        scopeIds: tooManyUniqueIds,
        targetCents: 500_000,
        priorAccumulatedCents: 0,
        nowIso: "2026-01-01T10:00:00.000Z",
      }),
    ).toThrow(ValidationError);
  });
});

describe("GoalCalculator (S18)", () => {
  describe("annual_savings", () => {
    it("calcula progreso global en junio con priorAccumulatedCents, proyección lineal y status ahead", () => {
      const goal = makeGoal({
        year: 2026,
        type: "annual_savings",
        scope: "global",
        targetCents: 1_200_000, // 12.000 €
        priorAccumulatedCents: 200_000, // 2.000 €
      });

      const context: GoalCalculationContext = {
        ...emptyContext(YearMonth.of(2026, 6)),
        accounts: [makeAccount({ id: ACC_1_ID }), makeAccount({ id: ACC_2_ID })],
        flows: [
          // Año anterior -> debe ignorarse
          makeFlow({
            accountId: ACC_1_ID,
            yearMonth: "2025-12",
            incomeCents: 900_000,
            expenseCents: 100_000,
          }),
          // En 2026-01..2026-06 -> suma ahorro neto = 500_000 (5.000 €)
          makeFlow({
            accountId: ACC_1_ID,
            yearMonth: "2026-02",
            incomeCents: 400_000,
            expenseCents: 100_000,
          }),
          makeFlow({
            accountId: ACC_2_ID,
            yearMonth: "2026-06",
            incomeCents: 300_000,
            expenseCents: 100_000,
          }),
          // Mes posterior a cutoffMonth (2026-07) -> debe ignorarse
          makeFlow({
            accountId: ACC_1_ID,
            yearMonth: "2026-07",
            incomeCents: 500_000,
            expenseCents: 0,
          }),
        ],
      };

      const progress = GoalCalculator.calculateGoalProgress(goal, context);

      expect(progress.currentCents).toBe(700_000);
      expect(progress.remainingCents).toBe(500_000);
      expect(progress.progressRatio).toBeCloseTo(700_000 / 1_200_000, 10);
      expect(progress.expectedPaceRatio).toBe(0.5);
      expect(progress.projectedYearEndCents).toBe(1_400_000);
      expect(progress.status).toBe("ahead");
      expect(progress.scopeLabels).toEqual(["Global"]);
    });

    it("calcula annual_savings filtrado por accounts y resuelve scopeLabels", () => {
      const goal = makeGoal({
        year: 2026,
        type: "annual_savings",
        scope: "accounts",
        scopeIds: [ACC_1_ID],
        targetCents: 600_000,
      });

      const context: GoalCalculationContext = {
        ...emptyContext(YearMonth.of(2026, 6)),
        accounts: [
          makeAccount({ id: ACC_1_ID, name: "Cuenta Nómina" }),
          makeAccount({ id: ACC_2_ID, name: "Cuenta Ahorro" }),
        ],
        flows: [
          makeFlow({
            accountId: ACC_1_ID,
            yearMonth: "2026-03",
            incomeCents: 400_000,
            expenseCents: 100_000,
          }),
          makeFlow({
            accountId: ACC_2_ID,
            yearMonth: "2026-03",
            incomeCents: 900_000,
            expenseCents: 0,
          }),
        ],
      };

      const progress = GoalCalculator.calculateGoalProgress(goal, context);

      expect(progress.currentCents).toBe(300_000);
      expect(progress.progressRatio).toBe(0.5);
      expect(progress.status).toBe("on_track");
      expect(progress.projectedYearEndCents).toBe(600_000);
      expect(progress.scopeLabels).toEqual(["Cuenta Nómina"]);
    });

    it("calcula aportaciones netas en vehicles y vehicle_types anulando traspasos internos al ámbito", () => {
      const fund1 = makeVehicle({
        id: VEH_FUND_1,
        name: "Fondo MSCI World",
        type: "fund",
      });
      const fund2 = makeVehicle({
        id: VEH_FUND_2,
        name: "Fondo Emergentes",
        type: "fund",
      });
      const etf1 = makeVehicle({
        id: VEH_ETF_1,
        name: "ETF S&P 500",
        type: "etf",
      });

      const transactions: CapitalTransaction[] = [
        // Año anterior -> ignorado
        makeTx({
          id: "tx-0",
          yearMonth: "2025-12",
          type: "buy",
          sourceAccountId: ACC_1_ID,
          targetVehicleId: VEH_FUND_1,
          amountCents: 999_999,
        }),
        // Buy a fund1: +400k
        makeTx({
          id: "tx-1",
          yearMonth: "2026-02",
          type: "buy",
          sourceAccountId: ACC_1_ID,
          targetVehicleId: VEH_FUND_1,
          amountCents: 400_000,
        }),
        // Switch interno fund1 -> fund2: -100k +100k = 0 en vehicle_types:["fund"], -100k en vehicles:[fund1]
        makeTx({
          id: "tx-2",
          yearMonth: "2026-03",
          type: "switch",
          sourceVehicleId: VEH_FUND_1,
          targetVehicleId: VEH_FUND_2,
          amountCents: 100_000,
        }),
        // Switch externo etf1 -> fund1: +150k para ambos ámbitos
        makeTx({
          id: "tx-3",
          yearMonth: "2026-04",
          type: "switch",
          sourceVehicleId: VEH_ETF_1,
          targetVehicleId: VEH_FUND_1,
          amountCents: 150_000,
        }),
        // Sell desde fund2: -50k
        makeTx({
          id: "tx-4",
          yearMonth: "2026-05",
          type: "sell",
          sourceVehicleId: VEH_FUND_2,
          targetAccountId: ACC_1_ID,
          amountCents: 50_000,
        }),
      ];

      const context: GoalCalculationContext = {
        ...emptyContext(YearMonth.of(2026, 6)),
        vehicles: [fund1, fund2, etf1],
        transactions,
      };

      // Scope: vehicle_types = ["fund"] -> +400k + (100k-100k) + 150k - 50k + prior(100k) = 600k
      const byTypeGoal = makeGoal({
        type: "annual_savings",
        scope: "vehicle_types",
        scopeIds: ["fund"],
        targetCents: 1_000_000,
        priorAccumulatedCents: 100_000,
      });
      const byTypeProgress = GoalCalculator.calculateGoalProgress(
        byTypeGoal,
        context,
      );
      expect(byTypeProgress.currentCents).toBe(600_000);
      expect(byTypeProgress.status).toBe("ahead");
      expect(byTypeProgress.scopeLabels).toEqual(["Fondo de inversión"]);

      // Scope: vehicles = [VEH_FUND_1] -> +400k - 100k + 150k = 450k (45% en junio -> 0.50 - 0.05 = on_track)
      const byVehicleGoal = makeGoal({
        type: "annual_savings",
        scope: "vehicles",
        scopeIds: [VEH_FUND_1],
        targetCents: 1_000_000,
      });
      const byVehicleProgress = GoalCalculator.calculateGoalProgress(
        byVehicleGoal,
        context,
      );
      expect(byVehicleProgress.currentCents).toBe(450_000);
      expect(byVehicleProgress.status).toBe("on_track");
      expect(byVehicleProgress.scopeLabels).toEqual(["Fondo MSCI World"]);
    });

    it("maneja ahorro negativo y redondeo entero en projectedYearEndCents", () => {
      const goal = makeGoal({
        year: 2026,
        type: "annual_savings",
        scope: "global",
        targetCents: 1_000_000,
      });

      const negativeContext: GoalCalculationContext = {
        ...emptyContext(YearMonth.of(2026, 7)),
        accounts: [makeAccount({ id: ACC_1_ID })],
        flows: [
          makeFlow({
            accountId: ACC_1_ID,
            yearMonth: "2026-01",
            incomeCents: 100_000,
            expenseCents: 200_000,
          }),
        ],
      };

      const neg = GoalCalculator.calculateGoalProgress(goal, negativeContext);
      expect(neg.currentCents).toBe(-100_000);
      expect(neg.remainingCents).toBe(1_100_000);
      expect(neg.progressRatio).toBe(-0.1);
      expect(neg.projectedYearEndCents).toBe(Math.round((-100_000 * 12) / 7));
      expect(neg.status).toBe("behind");

      // Ritmo cero (0 € acumulado en mes 7) -> projectedYearEndCents === 0 (nunca -0)
      const zeroProgress = GoalCalculator.calculateGoalProgress(
        goal,
        emptyContext(YearMonth.of(2026, 7)),
      );
      expect(zeroProgress.currentCents).toBe(0);
      expect(Object.is(zeroProgress.projectedYearEndCents, 0)).toBe(true);
      expect(zeroProgress.status).toBe("behind");
    });
  });

  describe("net_worth_target", () => {
    it("calcula patrimonio global (liquidez + cartera) y marca completed con remainingCents=0 y projected=null", () => {
      const goal = makeGoal({
        year: 2026,
        type: "net_worth_target",
        scope: "global",
        targetCents: 5_000_000, // 50.000 €
      });

      const context: GoalCalculationContext = {
        ...emptyContext(YearMonth.of(2026, 6)),
        accounts: [
          makeAccount({
            id: ACC_1_ID,
            initialBalanceCents: 1_000_000,
            startMonth: "2026-01",
          }),
        ],
        flows: [
          makeFlow({
            accountId: ACC_1_ID,
            yearMonth: "2026-03",
            incomeCents: 600_000,
            expenseCents: 100_000,
          }), // liquidez = 1.500.000 (15.000 €)
        ],
        vehicles: [
          makeVehicle({
            id: VEH_FUND_1,
            initialValueCents: 3_000_000,
            startMonth: "2026-01",
          }),
        ],
        valuations: [
          // Valoración abril -> carry-forward hasta junio = 3.600.000 (36.000 €)
          makeValuation({
            vehicleId: VEH_FUND_1,
            yearMonth: "2026-04",
            totalValueCents: 3_600_000,
          }),
          // Valoración julio -> posterior a cutoffMonth, ignorada
          makeValuation({
            vehicleId: VEH_FUND_1,
            yearMonth: "2026-07",
            totalValueCents: 9_999_999,
          }),
        ],
      };

      const progress = GoalCalculator.calculateGoalProgress(goal, context);

      expect(progress.currentCents).toBe(5_100_000);
      expect(progress.remainingCents).toBe(0);
      expect(progress.progressRatio).toBeCloseTo(1.02, 10);
      expect(progress.projectedYearEndCents).toBeNull();
      expect(progress.status).toBe("completed");
    });

    it("calcula net_worth_target en accounts (ignorando cuentas con startMonth > cutoffMonth) y en vehicles/vehicle_types", () => {
      const context: GoalCalculationContext = {
        ...emptyContext(YearMonth.of(2026, 6)),
        accounts: [
          makeAccount({
            id: ACC_1_ID,
            name: "Cuenta Colchón",
            initialBalanceCents: 800_000,
            startMonth: "2026-01",
          }),
          makeAccount({
            id: ACC_LATE_ID,
            name: "Cuenta Futura",
            initialBalanceCents: 500_000,
            startMonth: "2026-08",
          }),
        ],
        vehicles: [
          makeVehicle({
            id: VEH_FUND_1,
            name: "Fondo Indexado",
            type: "fund",
            initialValueCents: 1_000_000,
            startMonth: "2026-01",
          }),
          makeVehicle({
            id: VEH_ETF_1,
            name: "ETF Oro",
            type: "etf",
            initialValueCents: 400_000,
            startMonth: "2026-01",
          }),
        ],
        valuations: [
          makeValuation({
            vehicleId: VEH_FUND_1,
            yearMonth: "2026-05",
            totalValueCents: 1_200_000,
          }),
        ],
      };

      const accGoal = makeGoal({
        type: "net_worth_target",
        scope: "accounts",
        scopeIds: [ACC_1_ID, ACC_LATE_ID],
        targetCents: 2_000_000,
      });
      const accProgress = GoalCalculator.calculateGoalProgress(accGoal, context);
      expect(accProgress.currentCents).toBe(800_000);
      expect(accProgress.remainingCents).toBe(1_200_000);
      expect(accProgress.projectedYearEndCents).toBeNull();
      expect(accProgress.status).toBe("behind"); // 40% vs 50% en junio
      expect(accProgress.scopeLabels).toEqual([
        "Cuenta Colchón",
        "Cuenta Futura",
      ]);

      const vehTypesGoal = makeGoal({
        type: "net_worth_target",
        scope: "vehicle_types",
        scopeIds: ["fund", "etf"],
        targetCents: 2_000_000,
      });
      const vehProgress = GoalCalculator.calculateGoalProgress(
        vehTypesGoal,
        context,
      );
      // 1.200.000 (carry-forward mayo) + 400.000 (initialValue carry-forward) = 1.600.000 (80%)
      expect(vehProgress.currentCents).toBe(1_600_000);
      expect(vehProgress.status).toBe("ahead");
      expect(vehProgress.scopeLabels).toEqual(["Fondo de inversión", "ETF"]);
    });
  });

  describe("spending_cap (lógica inversa)", () => {
    const baseCapGoal = makeGoal({
      year: 2026,
      type: "spending_cap",
      scope: "global",
      targetCents: 2_400_000, // 24.000 €
    });

    function spendingContext(expenseCents: number, month = 6): GoalCalculationContext {
      return {
        ...emptyContext(YearMonth.of(2026, month)),
        accounts: [makeAccount({ id: ACC_1_ID })],
        flows: [
          makeFlow({
            accountId: ACC_1_ID,
            yearMonth: "2026-01",
            expenseCents,
          }),
        ],
      };
    }

    it("evalúa ahead (37,5%), on_track (50%), warning (62,5%) y exceeded (104,2%) en junio", () => {
      const ahead = GoalCalculator.calculateGoalProgress(
        baseCapGoal,
        spendingContext(900_000),
      );
      expect(ahead.status).toBe("ahead");
      expect(ahead.remainingCents).toBe(1_500_000);
      expect(ahead.projectedYearEndCents).toBe(1_800_000);

      const onTrack = GoalCalculator.calculateGoalProgress(
        baseCapGoal,
        spendingContext(1_200_000),
      );
      expect(onTrack.status).toBe("on_track");

      const warning = GoalCalculator.calculateGoalProgress(
        baseCapGoal,
        spendingContext(1_500_000),
      );
      expect(warning.status).toBe("warning");
      expect(warning.remainingCents).toBe(900_000);

      const exceeded = GoalCalculator.calculateGoalProgress(
        baseCapGoal,
        spendingContext(2_500_000),
      );
      expect(exceeded.status).toBe("exceeded");
      expect(exceeded.remainingCents).toBe(0);
    });

    it("activa warning al alcanzar >= 90% incluso en diciembre y respeta 100% exacto como warning (solo >100% es exceeded)", () => {
      const at90 = GoalCalculator.calculateGoalProgress(
        baseCapGoal,
        spendingContext(2_160_000, 12), // 90% exacto
      );
      expect(at90.status).toBe("warning");
      expect(at90.projectedYearEndCents).toBe(2_160_000);

      const at100 = GoalCalculator.calculateGoalProgress(
        baseCapGoal,
        spendingContext(2_400_000, 12), // 100% exacto
      );
      expect(at100.status).toBe("warning");
      expect(at100.remainingCents).toBe(0);

      const at85 = GoalCalculator.calculateGoalProgress(
        baseCapGoal,
        spendingContext(2_040_000, 12), // 85% <= 1.0 - 0.05
      );
      expect(at85.status).toBe("ahead");
    });

    it("soporta spending_cap por accounts y suma priorAccumulatedCents", () => {
      const goal = makeGoal({
        year: 2026,
        type: "spending_cap",
        scope: "accounts",
        scopeIds: [ACC_1_ID],
        targetCents: 1_000_000,
        priorAccumulatedCents: 150_000,
      });

      const context: GoalCalculationContext = {
        ...emptyContext(YearMonth.of(2026, 6)),
        accounts: [
          makeAccount({ id: ACC_1_ID, name: "Tarjeta Diaria" }),
          makeAccount({ id: ACC_2_ID, name: "Cuenta Excluida" }),
        ],
        flows: [
          makeFlow({
            accountId: ACC_1_ID,
            yearMonth: "2026-02",
            expenseCents: 200_000,
          }),
          makeFlow({
            accountId: ACC_2_ID,
            yearMonth: "2026-02",
            expenseCents: 900_000,
          }),
        ],
      };

      const progress = GoalCalculator.calculateGoalProgress(goal, context);
      expect(progress.currentCents).toBe(350_000);
      expect(progress.status).toBe("ahead");
      expect(progress.scopeLabels).toEqual(["Tarjeta Diaria"]);
    });
  });

  describe("fronteras exactas ±5%, años pasados/futuros y evaluateAnnualGoals", () => {
    it("evita deriva IEEE-754 en fronteras exactas (marzo: 0.25 + 0.05 = 0.30 exacto)", () => {
      // En JS: 0.25 + 0.05 === 0.30000000000000004; 300/1000 === 0.3 debe ser >= 0.25 + 0.05
      const savings = makeGoal({
        year: 2026,
        type: "annual_savings",
        scope: "global",
        targetCents: 1_000,
        priorAccumulatedCents: 300,
      });
      const savingsProgress = GoalCalculator.calculateGoalProgress(
        savings,
        emptyContext(YearMonth.of(2026, 3)),
      );
      expect(savingsProgress.status).toBe("ahead");

      const cap = makeGoal({
        year: 2026,
        type: "spending_cap",
        scope: "global",
        targetCents: 1_000,
        priorAccumulatedCents: 300,
      });
      const capProgress = GoalCalculator.calculateGoalProgress(
        cap,
        emptyContext(YearMonth.of(2026, 3)),
      );
      expect(capProgress.status).toBe("warning");
    });

    it("trata correctamente años pasados (monthsElapsed=12) y años futuros (monthsElapsed=0, projected=null)", () => {
      const pastGoal = makeGoal({
        year: 2025,
        type: "annual_savings",
        scope: "global",
        targetCents: 1_000_000,
        priorAccumulatedCents: 800_000,
      });
      const past = GoalCalculator.calculateGoalProgress(
        pastGoal,
        emptyContext(YearMonth.of(2026, 6)),
      );
      expect(past.expectedPaceRatio).toBe(1);
      expect(past.projectedYearEndCents).toBe(800_000);
      expect(past.status).toBe("behind");

      const futureGoal = makeGoal({
        year: 2027,
        type: "annual_savings",
        scope: "global",
        targetCents: 1_000_000,
      });
      const future = GoalCalculator.calculateGoalProgress(
        futureGoal,
        emptyContext(YearMonth.of(2026, 6)),
      );
      expect(future.expectedPaceRatio).toBe(0);
      expect(future.projectedYearEndCents).toBeNull();
      expect(future.status).toBe("on_track");
    });

    it("evaluateAnnualGoals ordena por createdAt ASC y calcula summary exacto", () => {
      const gLate = makeGoal({
        id: "33333333-3333-4333-8333-333333333332",
        name: "Segundo",
        type: "spending_cap",
        targetCents: 100_000,
        priorAccumulatedCents: 120_000, // exceeded -> attentionNeeded
        createdAt: "2026-01-10T10:00:00.000Z",
      });
      const gEarly = makeGoal({
        id: "33333333-3333-4333-8333-333333333331",
        name: "Primero",
        type: "annual_savings",
        targetCents: 100_000,
        priorAccumulatedCents: 100_000, // completed -> onTrackOrCompleted
        createdAt: "2026-01-01T10:00:00.000Z",
      });
      const gMid = makeGoal({
        id: "33333333-3333-4333-8333-333333333333",
        name: "Intermedio",
        type: "annual_savings",
        targetCents: 100_000,
        priorAccumulatedCents: 50_000, // on_track en junio -> onTrackOrCompleted
        createdAt: "2026-01-05T10:00:00.000Z",
      });

      const response = GoalCalculator.evaluateAnnualGoals(
        [gLate, gEarly, gMid],
        2026,
        emptyContext(YearMonth.of(2026, 6)),
      );

      expect(response.year).toBe(2026);
      expect(response.monthsElapsed).toBe(6);
      expect(response.expectedPaceRatio).toBe(0.5);
      expect(response.goals.map((g) => g.name)).toEqual([
        "Primero",
        "Intermedio",
        "Segundo",
      ]);
      expect(response.summary).toEqual({
        totalCount: 3,
        onTrackOrCompletedCount: 2,
        attentionNeededCount: 1,
      });
    });

    it("usa etiquetas legibles en scopeLabels cuando una cuenta o vehículo ya fue eliminado", () => {
      const deletedAccountGoal = makeGoal({
        type: "annual_savings",
        scope: "accounts",
        scopeIds: [ACC_1_ID],
      });
      const deletedVehicleGoal = makeGoal({
        type: "net_worth_target",
        scope: "vehicles",
        scopeIds: [VEH_FUND_1],
      });

      const accProgress = GoalCalculator.calculateGoalProgress(
        deletedAccountGoal,
        emptyContext(YearMonth.of(2026, 6)),
      );
      expect(accProgress.scopeLabels).toEqual(["Cuenta eliminada"]);

      const vehProgress = GoalCalculator.calculateGoalProgress(
        deletedVehicleGoal,
        emptyContext(YearMonth.of(2026, 6)),
      );
      expect(vehProgress.scopeLabels).toEqual(["Vehículo eliminado"]);
    });
  });
});
