import { describe, expect, it } from "vitest";
import {
  DashboardAccountSummarySchema,
  DistributionSliceSchema,
  GetDashboardQuerySchema,
  GetDashboardSnapshotResponseSchema,
  NetWorthHistoryPointSchema,
} from "@/shared/contracts/dashboard.contract";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";

describe("Contratos Zod de Dashboard (S20)", () => {
  it("aplica default range='1y' y rechaza rangos inválidos en GetDashboardQuerySchema", () => {
    expect(GetDashboardQuerySchema.parse({})).toEqual({ range: "1y" });
    expect(GetDashboardQuerySchema.parse({ range: "6m" })).toEqual({
      range: "6m",
    });
    expect(GetDashboardQuerySchema.parse({ range: "all" })).toEqual({
      range: "all",
    });

    expect(
      GetDashboardQuerySchema.safeParse({ range: "invalido" }).success,
    ).toBe(false);
  });

  it("valida NetWorthHistoryPointSchema, DistributionSliceSchema y DashboardAccountSummarySchema", () => {
    expect(
      NetWorthHistoryPointSchema.safeParse({
        yearMonth: "2026-06",
        liquidityCents: -50_000,
        portfolioCents: 200_000,
        netWorthCents: 150_000,
        isEstimated: true,
      }).success,
    ).toBe(true);

    expect(
      NetWorthHistoryPointSchema.safeParse({
        yearMonth: "2026-06",
        liquidityCents: 100_000,
        portfolioCents: -1,
        netWorthCents: 99_999,
        isEstimated: false,
      }).success,
    ).toBe(false);

    expect(
      DistributionSliceSchema.safeParse({
        key: "fund",
        label: "Fondos de inversión",
        amountCents: 1_000_000,
        shareRatio: 0.5,
      }).success,
    ).toBe(true);

    expect(
      DistributionSliceSchema.safeParse({
        key: "fund",
        label: "Fondos de inversión",
        amountCents: 1_000_000,
        shareRatio: 1.2,
      }).success,
    ).toBe(false);

    expect(
      DashboardAccountSummarySchema.safeParse({
        accountId: VALID_UUID,
        name: "Cuenta Nómina",
        institution: "ING",
        type: "checking",
        closingBalanceCents: 500_000,
        isClosed: true,
      }).success,
    ).toBe(true);
  });

  it("valida GetDashboardSnapshotResponseSchema completo y limita topGoals a máximo 4", () => {
    const sampleGoal = {
      id: VALID_UUID,
      year: 2026,
      name: "Ahorro 2026",
      type: "annual_savings" as const,
      scope: "global" as const,
      scopeIds: [],
      scopeLabels: ["Global"],
      targetCents: 1_000_000,
      priorAccumulatedCents: 0,
      currentCents: 500_000,
      remainingCents: 500_000,
      progressRatio: 0.5,
      expectedPaceRatio: 0.5,
      projectedYearEndCents: 1_000_000,
      status: "on_track" as const,
      createdAt: "2026-01-01T10:00:00.000Z",
      updatedAt: "2026-01-01T10:00:00.000Z",
    };

    const validPayload = {
      asOfMonth: "2026-06",
      range: "1y",
      hasData: true,
      pendingCloseMonth: "2026-05",
      kpis: {
        netWorthCents: 4_000_000,
        netWorthMoMDeltaCents: 200_000,
        netWorthMoMDeltaRatio: 0.0526,
        hasEstimatedValues: true,
        liquidityCents: 1_000_000,
        liquidityShareRatio: 0.25,
        portfolioCents: 3_000_000,
        portfolioGainLossCents: 500_000,
        portfolioGainLossRatio: 0.2,
        monthlySavingsCents: 150_000,
        savingsRateRatio: 0.3,
        savingsReferenceMonth: "2026-05",
        isSavingsMonthClosed: true,
      },
      netWorthHistory: [
        {
          yearMonth: "2026-05",
          liquidityCents: 900_000,
          portfolioCents: 2_900_000,
          netWorthCents: 3_800_000,
          isEstimated: false,
        },
      ],
      distribution: {
        totalPositiveAssetsCents: 4_000_000,
        byAssetType: [
          {
            key: "fund",
            label: "Fondos de inversión",
            amountCents: 3_000_000,
            shareRatio: 0.75,
          },
          {
            key: "liquidity",
            label: "Liquidez",
            amountCents: 1_000_000,
            shareRatio: 0.25,
          },
        ],
        byInstitution: [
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
        ],
      },
      goalsPulse: {
        year: 2026,
        totalGoalsCount: 5,
        topGoals: [sampleGoal, sampleGoal, sampleGoal, sampleGoal],
      },
      accountsSummary: [
        {
          accountId: VALID_UUID,
          name: "Cuenta Nómina",
          institution: "ING",
          type: "checking",
          closingBalanceCents: 1_000_000,
          isClosed: false,
        },
      ],
    };

    expect(GetDashboardSnapshotResponseSchema.safeParse(validPayload).success).toBe(
      true,
    );

    const tooManyGoals = {
      ...validPayload,
      goalsPulse: {
        ...validPayload.goalsPulse,
        topGoals: [
          sampleGoal,
          sampleGoal,
          sampleGoal,
          sampleGoal,
          sampleGoal,
        ],
      },
    };
    expect(
      GetDashboardSnapshotResponseSchema.safeParse(tooManyGoals).success,
    ).toBe(false);
  });
});
