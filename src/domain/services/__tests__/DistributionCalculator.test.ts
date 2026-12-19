import { describe, expect, it } from "vitest";
import { DistributionCalculator } from "@/domain/services/DistributionCalculator";
import { GoalCalculator } from "@/domain/services/GoalCalculator";
import type { GoalStatus } from "@/shared/contracts/enums.contract";
import type { GoalDto } from "@/shared/contracts/goals.contract";

function makeGoalDto(
  id: string,
  status: GoalStatus,
  createdAt: string,
): GoalDto {
  return {
    id,
    year: 2026,
    name: `Objetivo ${status}`,
    type: status === "exceeded" || status === "warning" ? "spending_cap" : "annual_savings",
    scope: "global",
    scopeIds: [],
    scopeLabels: ["Global"],
    targetCents: 1_000_000,
    priorAccumulatedCents: 0,
    currentCents: 500_000,
    remainingCents: 500_000,
    progressRatio: 0.5,
    expectedPaceRatio: 0.5,
    projectedYearEndCents: 1_000_000,
    status,
    createdAt,
    updatedAt: createdAt,
  };
}

describe("DistributionCalculator (S20)", () => {
  it("combina cuentas positivas y vehículos excluyendo descubiertos y normalizando entidades con trim()", () => {
    const result = DistributionCalculator.calculateDistribution(
      [
        { institution: "ING", closingBalanceCents: 1_000_000 },
        { institution: "BBVA", closingBalanceCents: -50_000 },
      ],
      [
        {
          type: "fund",
          institution: "MyInvestor",
          currentValueCents: 2_000_000,
        },
        {
          type: "etf",
          institution: "  MyInvestor  ",
          currentValueCents: 1_000_000,
        },
      ],
    );

    expect(result.totalPositiveAssetsCents).toBe(4_000_000);

    expect(result.byAssetType).toEqual([
      {
        key: "fund",
        label: "Fondos de inversión",
        amountCents: 2_000_000,
        shareRatio: 0.5,
      },
      {
        key: "etf",
        label: "ETFs",
        amountCents: 1_000_000,
        shareRatio: 0.25,
      },
      {
        key: "liquidity",
        label: "Liquidez",
        amountCents: 1_000_000,
        shareRatio: 0.25,
      },
    ]);

    const typeRatioSum = result.byAssetType.reduce(
      (sum, slice) => sum + slice.shareRatio,
      0,
    );
    expect(typeRatioSum).toBeCloseTo(1, 10);

    expect(result.byInstitution).toEqual([
      {
        key: "MyInvestor",
        label: "MyInvestor",
        amountCents: 3_000_000,
        shareRatio: 0.75,
      },
      {
        key: "ING",
        label: "ING",
        amountCents: 1_000_000,
        shareRatio: 0.25,
      },
    ]);

    const institutionRatioSum = result.byInstitution.reduce(
      (sum, slice) => sum + slice.shareRatio,
      0,
    );
    expect(institutionRatioSum).toBeCloseTo(1, 10);
  });

  it("soporta las 5 categorías en español, agrupa múltiples cuentas/vehículos y excluye saldos 0", () => {
    const result = DistributionCalculator.calculateDistribution(
      [
        { institution: "ING", closingBalanceCents: 300_000 },
        { institution: "Revolut", closingBalanceCents: 200_000 },
        { institution: "Cuenta Cero", closingBalanceCents: 0 },
      ],
      [
        { type: "fund", institution: "MyInvestor", currentValueCents: 400_000 },
        { type: "etf", institution: "Trade Republic", currentValueCents: 300_000 },
        { type: "stock", institution: "IBKR", currentValueCents: 200_000 },
        {
          type: "pension_plan",
          institution: "Indexa",
          currentValueCents: 100_000,
        },
        { type: "stock", institution: "Cerrado", currentValueCents: 0 },
      ],
    );

    expect(result.totalPositiveAssetsCents).toBe(1_500_000);
    expect(result.byAssetType.map((s) => [s.key, s.label, s.amountCents])).toEqual(
      [
        ["liquidity", "Liquidez", 500_000],
        ["fund", "Fondos de inversión", 400_000],
        ["etf", "ETFs", 300_000],
        ["stock", "Acciones", 200_000],
        ["pension_plan", "Planes de pensiones", 100_000],
      ],
    );
    expect(result.byInstitution.find((s) => s.key === "Cuenta Cero")).toBeUndefined();
    expect(result.byInstitution.find((s) => s.key === "Cerrado")).toBeUndefined();
  });

  it("devuelve resultado vacío limpio si no existen activos estrictamente positivos", () => {
    expect(DistributionCalculator.calculateDistribution([], [])).toEqual({
      totalPositiveAssetsCents: 0,
      byAssetType: [],
      byInstitution: [],
    });

    expect(
      DistributionCalculator.calculateDistribution(
        [
          { institution: "ING", closingBalanceCents: 0 },
          { institution: "BBVA", closingBalanceCents: -10_000 },
        ],
        [{ type: "fund", institution: "MyInvestor", currentValueCents: 0 }],
      ),
    ).toEqual({
      totalPositiveAssetsCents: 0,
      byAssetType: [],
      byInstitution: [],
    });
  });
});

describe("GoalCalculator.prioritizeTopGoals (S20)", () => {
  it("prioriza urgentes (exceeded/warning/behind) sobre en ritmo (on_track/ahead) y completed, desempatando por createdAt ASC y recortando a 4", () => {
    const completed = makeGoalDto(
      "00000000-0000-4000-8000-000000000001",
      "completed",
      "2026-01-01T10:00:00.000Z",
    );
    const ahead = makeGoalDto(
      "00000000-0000-4000-8000-000000000002",
      "ahead",
      "2026-01-02T10:00:00.000Z",
    );
    const onTrack = makeGoalDto(
      "00000000-0000-4000-8000-000000000003",
      "on_track",
      "2026-01-03T10:00:00.000Z",
    );
    const behind = makeGoalDto(
      "00000000-0000-4000-8000-000000000004",
      "behind",
      "2026-01-05T10:00:00.000Z",
    );
    const exceeded = makeGoalDto(
      "00000000-0000-4000-8000-000000000005",
      "exceeded",
      "2026-01-04T10:00:00.000Z",
    );
    const warning = makeGoalDto(
      "00000000-0000-4000-8000-000000000006",
      "warning",
      "2026-01-06T10:00:00.000Z",
    );

    const top4 = GoalCalculator.prioritizeTopGoals([
      completed,
      ahead,
      onTrack,
      behind,
      exceeded,
      warning,
    ]);

    expect(top4.map((g) => g.status)).toEqual([
      "exceeded",
      "behind",
      "warning",
      "ahead",
    ]);
  });

  it("no muta el array original y devuelve todos si hay menos de 4", () => {
    const completed = makeGoalDto(
      "00000000-0000-4000-8000-000000000001",
      "completed",
      "2026-01-01T10:00:00.000Z",
    );
    const behind = makeGoalDto(
      "00000000-0000-4000-8000-000000000002",
      "behind",
      "2026-01-02T10:00:00.000Z",
    );
    const original = [completed, behind];

    const result = GoalCalculator.prioritizeTopGoals(original);

    expect(result.map((g) => g.status)).toEqual(["behind", "completed"]);
    expect(original.map((g) => g.status)).toEqual(["completed", "behind"]);
  });
});
