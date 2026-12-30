import { describe, expect, it } from "vitest";
import {
  CreateGoalInputSchema,
  GetAnnualGoalsQuerySchema,
  GetAnnualGoalsResponseSchema,
  GoalDtoSchema,
  GoalTargetCentsSchema,
  GoalYearSchema,
  UpdateGoalInputSchema,
} from "@/shared/contracts/goals.contract";

const ACCOUNT_ID_1 = "11111111-1111-4111-8111-111111111111";
const VEHICLE_ID_1 = "22222222-2222-4222-8222-222222222222";
const GOAL_ID_1 = "33333333-3333-4333-8333-333333333333";

describe("goals.contract (S18)", () => {
  describe("GoalYearSchema y GoalTargetCentsSchema", () => {
    it("acepta años enteros entre 2000 y 2100 (incluyendo coerción desde query string)", () => {
      expect(GoalYearSchema.parse(2026)).toBe(2026);
      expect(GoalYearSchema.parse("2026")).toBe(2026);
      expect(GoalYearSchema.parse(2000)).toBe(2000);
      expect(GoalYearSchema.parse(2100)).toBe(2100);
    });

    it("rechaza años fuera de rango o no enteros", () => {
      expect(GoalYearSchema.safeParse(1999).success).toBe(false);
      expect(GoalYearSchema.safeParse(2101).success).toBe(false);
      expect(GoalYearSchema.safeParse(2026.5).success).toBe(false);
      expect(GoalYearSchema.safeParse("abc").success).toBe(false);
      expect(GoalYearSchema.safeParse("").success).toBe(false);
    });

    it("exige targetCents entero estrictamente mayor que 0", () => {
      expect(GoalTargetCentsSchema.parse(1)).toBe(1);
      expect(GoalTargetCentsSchema.safeParse(0).success).toBe(false);
      expect(GoalTargetCentsSchema.safeParse(-100).success).toBe(false);
      expect(GoalTargetCentsSchema.safeParse(100.5).success).toBe(false);
    });
  });

  describe("CreateGoalInputSchema — matriz de compatibilidad", () => {
    it("acepta annual_savings en ámbito global con defaults", () => {
      const parsed = CreateGoalInputSchema.parse({
        year: 2026,
        name: "  Ahorro anual 2026  ",
        type: "annual_savings",
        scope: "global",
        targetCents: 1_200_000,
      });

      expect(parsed).toEqual({
        year: 2026,
        name: "Ahorro anual 2026",
        type: "annual_savings",
        scope: "global",
        scopeIds: [],
        targetCents: 1_200_000,
        priorAccumulatedCents: 0,
      });
    });

    it("acepta annual_savings en accounts, vehicles y vehicle_types con priorAccumulatedCents", () => {
      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Ahorro cuentas",
          type: "annual_savings",
          scope: "accounts",
          scopeIds: [ACCOUNT_ID_1],
          targetCents: 500_000,
          priorAccumulatedCents: 100_000,
        }).success,
      ).toBe(true);

      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Aportaciones fondo",
          type: "annual_savings",
          scope: "vehicles",
          scopeIds: [VEHICLE_ID_1],
          targetCents: 600_000,
          priorAccumulatedCents: 50_000,
        }).success,
      ).toBe(true);

      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Aportaciones ETFs y Fondos",
          type: "annual_savings",
          scope: "vehicle_types",
          scopeIds: ["fund", "etf"],
          targetCents: 600_000,
        }).success,
      ).toBe(true);
    });

    it("rechaza spending_cap con scope vehicles o vehicle_types", () => {
      const withVehicles = CreateGoalInputSchema.safeParse({
        year: 2026,
        name: "Techo inválido",
        type: "spending_cap",
        scope: "vehicles",
        scopeIds: [VEHICLE_ID_1],
        targetCents: 2_000_000,
      });
      expect(withVehicles.success).toBe(false);

      const withVehicleTypes = CreateGoalInputSchema.safeParse({
        year: 2026,
        name: "Techo inválido tipos",
        type: "spending_cap",
        scope: "vehicle_types",
        scopeIds: ["fund"],
        targetCents: 2_000_000,
      });
      expect(withVehicleTypes.success).toBe(false);
    });

    it("acepta spending_cap con scope global y accounts", () => {
      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Techo gasto global",
          type: "spending_cap",
          scope: "global",
          targetCents: 2_400_000,
          priorAccumulatedCents: 200_000,
        }).success,
      ).toBe(true);

      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Techo gasto cuenta diaria",
          type: "spending_cap",
          scope: "accounts",
          scopeIds: [ACCOUNT_ID_1],
          targetCents: 1_500_000,
        }).success,
      ).toBe(true);
    });

    it("rechaza net_worth_target con priorAccumulatedCents > 0", () => {
      const result = CreateGoalInputSchema.safeParse({
        year: 2026,
        name: "Meta patrimonio",
        type: "net_worth_target",
        scope: "global",
        targetCents: 5_000_000,
        priorAccumulatedCents: 100,
      });
      expect(result.success).toBe(false);
    });

    it("rechaza scope global con scopeIds no vacío y scopes específicos con scopeIds vacío", () => {
      const globalWithIds = CreateGoalInputSchema.safeParse({
        year: 2026,
        name: "Global con IDs",
        type: "annual_savings",
        scope: "global",
        scopeIds: [ACCOUNT_ID_1],
        targetCents: 1_000_000,
      });
      expect(globalWithIds.success).toBe(false);

      const accountsEmpty = CreateGoalInputSchema.safeParse({
        year: 2026,
        name: "Cuentas vacías",
        type: "annual_savings",
        scope: "accounts",
        scopeIds: [],
        targetCents: 1_000_000,
      });
      expect(accountsEmpty.success).toBe(false);

      const vehiclesEmpty = CreateGoalInputSchema.safeParse({
        year: 2026,
        name: "Vehículos vacíos",
        type: "net_worth_target",
        scope: "vehicles",
        scopeIds: [],
        targetCents: 1_000_000,
      });
      expect(vehiclesEmpty.success).toBe(false);
    });

    it("rechaza scopeIds con UUIDs inválidos en accounts/vehicles y valores inválidos en vehicle_types", () => {
      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Cuenta no UUID",
          type: "annual_savings",
          scope: "accounts",
          scopeIds: ["not-a-uuid"],
          targetCents: 500_000,
        }).success,
      ).toBe(false);

      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Vehículo no UUID",
          type: "net_worth_target",
          scope: "vehicles",
          scopeIds: ["not-a-uuid"],
          targetCents: 500_000,
        }).success,
      ).toBe(false);

      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Tipo vehículo inválido",
          type: "annual_savings",
          scope: "vehicle_types",
          scopeIds: ["index"],
          targetCents: 500_000,
        }).success,
      ).toBe(false);

      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Tipo vehículo mal formado",
          type: "annual_savings",
          scope: "vehicle_types",
          scopeIds: ["Invalid-Key!"],
          targetCents: 500_000,
        }).success,
      ).toBe(false);
    });

    it("rechaza nombre vacío o solo espacios y priorAccumulatedCents negativo", () => {
      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "   ",
          type: "annual_savings",
          scope: "global",
          targetCents: 500_000,
        }).success,
      ).toBe(false);

      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Ahorro negativo previo",
          type: "annual_savings",
          scope: "global",
          targetCents: 500_000,
          priorAccumulatedCents: -1,
        }).success,
      ).toBe(false);
    });

    it("rechaza scopeIds con más de 100 elementos en creación y actualización", () => {
      const tooManyIds = Array.from({ length: 101 }, () => ACCOUNT_ID_1);

      expect(
        CreateGoalInputSchema.safeParse({
          year: 2026,
          name: "Demasiadas cuentas",
          type: "annual_savings",
          scope: "accounts",
          scopeIds: tooManyIds,
          targetCents: 500_000,
        }).success,
      ).toBe(false);

      expect(
        UpdateGoalInputSchema.safeParse({
          scopeIds: tooManyIds,
        }).success,
      ).toBe(false);
    });
  });

  describe("UpdateGoalInputSchema, Query y Response DTOs", () => {
    it("rechaza UpdateGoalInputSchema vacío o con todos los campos undefined", () => {
      expect(UpdateGoalInputSchema.safeParse({}).success).toBe(false);
      expect(
        UpdateGoalInputSchema.safeParse({ name: undefined }).success,
      ).toBe(false);
    });

    it("acepta actualización parcial válida en UpdateGoalInputSchema", () => {
      const parsed = UpdateGoalInputSchema.parse({
        name: "  Meta actualizada  ",
        targetCents: 2_000_000,
      });
      expect(parsed).toEqual({
        name: "Meta actualizada",
        targetCents: 2_000_000,
      });
    });

    it("valida GetAnnualGoalsQuerySchema y GetAnnualGoalsResponseSchema", () => {
      expect(GetAnnualGoalsQuerySchema.parse({})).toEqual({ year: undefined });
      expect(GetAnnualGoalsQuerySchema.parse({ year: "2026" })).toEqual({
        year: 2026,
      });

      const dto = GoalDtoSchema.parse({
        id: GOAL_ID_1,
        year: 2026,
        name: "Ahorro anual",
        type: "annual_savings",
        scope: "global",
        scopeIds: [],
        scopeLabels: ["Global"],
        targetCents: 1_200_000,
        priorAccumulatedCents: 200_000,
        currentCents: 700_000,
        remainingCents: 500_000,
        progressRatio: 700_000 / 1_200_000,
        expectedPaceRatio: 0.5,
        projectedYearEndCents: 1_400_000,
        status: "ahead",
        createdAt: "2026-01-10T10:00:00.000Z",
        updatedAt: "2026-01-10T10:00:00.000Z",
      });

      const response = GetAnnualGoalsResponseSchema.parse({
        year: 2026,
        monthsElapsed: 6,
        expectedPaceRatio: 0.5,
        goals: [dto],
        summary: {
          totalCount: 1,
          onTrackOrCompletedCount: 1,
          attentionNeededCount: 0,
        },
      });
      expect(response.summary.totalCount).toBe(1);
    });
  });
});
