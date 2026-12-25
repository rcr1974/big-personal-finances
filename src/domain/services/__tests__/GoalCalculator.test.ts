import { describe, expect, it } from "vitest";
import {
  createAnnualGoal,
  updateAnnualGoal,
} from "@/domain/entities/AnnualGoal";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  GoalCalculator,
  type GoalCalculationContext,
} from "@/domain/services/GoalCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  USER_ID,
  ACC_1_ID,
  ACC_2_ID,
  VEH_FUND_1,
  VEH_FUND_2,
  VEH_ETF_1,
  makeAccount,
  makeVehicle,
  makeFlow,
  makeTx,
  makeGoal,
  emptyContext,
} from "./fixtures/goal-calculator.fixtures";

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
});
