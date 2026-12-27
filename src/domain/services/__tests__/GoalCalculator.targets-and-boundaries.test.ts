import { describe, expect, it } from "vitest";
import {
  GoalCalculator,
  type GoalCalculationContext,
} from "@/domain/services/GoalCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ACC_1_ID,
  ACC_2_ID,
  ACC_LATE_ID,
  VEH_FUND_1,
  VEH_ETF_1,
  makeAccount,
  makeVehicle,
  makeFlow,
  makeValuation,
  makeGoal,
  emptyContext,
} from "./fixtures/goal-calculator.fixtures";

describe("GoalCalculator (objetivos de patrimonio, gasto y fronteras ±5%)", () => {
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

    it("calcula projectedYearEndCents con BigInt exacto sin pérdida de precisión en importes grandes", () => {
      // 900_719_925_474_099 * 12 supera Number.MAX_SAFE_INTEGER en IEEE-754
      const hugeCurrentCents = 900_719_925_474_099;
      const goal = makeGoal({
        year: 2026,
        type: "annual_savings",
        scope: "global",
        targetCents: 1_000_000_000_000_000,
        priorAccumulatedCents: hugeCurrentCents,
      });

      const progress = GoalCalculator.calculateGoalProgress(
        goal,
        emptyContext(YearMonth.of(2026, 7)),
      );

      // Exact BigInt round((900_719_925_474_099 * 12) / 7) = 1_544_091_300_812_741
      // (en IEEE-754 float: Math.round((900719925474099 * 12) / 7) pierde precisión)
      expect(progress.projectedYearEndCents).toBe(1_544_091_300_812_741);
    });
  });
});
