import { describe, expect, it } from "vitest";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { calculateLiquidityRunway } from "../stress-test-runway";

function makeFlow(overrides: Partial<MonthlyFlow> & { yearMonth: string }): MonthlyFlow {
  return {
    id: `flow-${overrides.accountId ?? "acc-1"}-${overrides.yearMonth}`,
    userId: "user-1",
    accountId: "acc-1",
    incomeCents: 300_000,
    expenseCents: 200_000,
    adjustmentCents: 0,
    isClosed: true,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("stress-test-runway", () => {
  it("averages only the last 12 closed months up to asOfMonth across multiple accounts", () => {
    const flows: MonthlyFlow[] = [];
    // 15 closed months: 2024-10..2025-12
    // First 3 months (2024-10..2024-12) have high expense 500_000 (must be excluded by 12-month window)
    // Last 12 months (2025-01..2025-12) have acc-1: 120_000 + acc-2: 80_000 = 200_000/month
    let ym = YearMonth.parse("2024-10");
    for (let i = 0; i < 15; i += 1) {
      const ymStr = ym.toString();
      if (i < 3) {
        flows.push(makeFlow({ accountId: "acc-1", yearMonth: ymStr, expenseCents: 500_000, isClosed: true }));
      } else {
        flows.push(makeFlow({ accountId: "acc-1", yearMonth: ymStr, expenseCents: 120_000, isClosed: true }));
        flows.push(makeFlow({ accountId: "acc-2", yearMonth: ymStr, expenseCents: 80_000, isClosed: true }));
      }
      ym = ym.next();
    }

    // Add an open month (2026-01) and a partially-closed month (2026-02) and a future closed month (2026-03)
    flows.push(makeFlow({ accountId: "acc-1", yearMonth: "2026-01", expenseCents: 999_999, isClosed: false }));
    flows.push(makeFlow({ accountId: "acc-1", yearMonth: "2026-02", expenseCents: 100_000, isClosed: true }));
    flows.push(makeFlow({ accountId: "acc-2", yearMonth: "2026-02", expenseCents: 100_000, isClosed: false }));
    flows.push(makeFlow({ accountId: "acc-1", yearMonth: "2026-03", expenseCents: 888_888, isClosed: true }));

    const runway = calculateLiquidityRunway({
      safetyBucketCents: 2_260_000,
      totalCashAccountsCents: 3_000_000,
      flows,
      asOfMonth: YearMonth.parse("2026-02"),
      customMonthlyExpenseCents: null,
      activeEpisodeRecoveryMonths: 18,
    });

    expect(runway).toEqual({
      safetyBucketCents: 2_260_000,
      totalCashAccountsCents: 3_000_000,
      averageClosedMonthlyExpenseCents: 200_000,
      closedMonthsSampleCount: 12,
      effectiveMonthlyExpenseCents: 200_000,
      isCustomMonthlyExpense: false,
      runwayMonthsTenths: 113,
      recoveryCoverageBps: 6278,
    });
  });

  it("handles fewer than 12 closed months with exact BigInt half-away rounding", () => {
    const flows: MonthlyFlow[] = [
      makeFlow({ yearMonth: "2025-10", expenseCents: 100_001, isClosed: true }),
      makeFlow({ yearMonth: "2025-11", expenseCents: 100_001, isClosed: true }),
      makeFlow({ yearMonth: "2025-12", expenseCents: 100_000, isClosed: true }),
    ]; // sum = 300_002 / 3 = 100_000.666... -> 100_001

    const runway = calculateLiquidityRunway({
      safetyBucketCents: 600_006,
      totalCashAccountsCents: 600_006,
      flows,
      asOfMonth: YearMonth.parse("2025-12"),
      customMonthlyExpenseCents: null,
      activeEpisodeRecoveryMonths: 4,
    });

    expect(runway.closedMonthsSampleCount).toBe(3);
    expect(runway.averageClosedMonthlyExpenseCents).toBe(100_001);
    expect(runway.runwayMonthsTenths).toBe(60);
    expect(runway.recoveryCoverageBps).toBe(15000);
  });

  it("returns null runway and recovery coverage when there are no closed months and no custom override", () => {
    const flows: MonthlyFlow[] = [
      makeFlow({ yearMonth: "2026-01", expenseCents: 150_000, isClosed: false }),
    ];

    const runway = calculateLiquidityRunway({
      safetyBucketCents: 1_000_000,
      totalCashAccountsCents: 1_000_000,
      flows,
      asOfMonth: YearMonth.parse("2026-01"),
      customMonthlyExpenseCents: null,
      activeEpisodeRecoveryMonths: 10,
    });

    expect(runway).toEqual({
      safetyBucketCents: 1_000_000,
      totalCashAccountsCents: 1_000_000,
      averageClosedMonthlyExpenseCents: 0,
      closedMonthsSampleCount: 0,
      effectiveMonthlyExpenseCents: 0,
      isCustomMonthlyExpense: false,
      runwayMonthsTenths: null,
      recoveryCoverageBps: null,
    });
  });

  it("applies customMonthlyExpenseCents override while preserving real closed-month statistics", () => {
    const flows: MonthlyFlow[] = [
      makeFlow({ yearMonth: "2025-11", expenseCents: 180_000, isClosed: true }),
      makeFlow({ yearMonth: "2025-12", expenseCents: 220_000, isClosed: true }),
    ];

    const runway = calculateLiquidityRunway({
      safetyBucketCents: 2_500_000,
      totalCashAccountsCents: 2_500_000,
      flows,
      asOfMonth: YearMonth.parse("2026-01"),
      customMonthlyExpenseCents: 250_000,
      activeEpisodeRecoveryMonths: 10,
    });

    expect(runway).toEqual({
      safetyBucketCents: 2_500_000,
      totalCashAccountsCents: 2_500_000,
      averageClosedMonthlyExpenseCents: 200_000,
      closedMonthsSampleCount: 2,
      effectiveMonthlyExpenseCents: 250_000,
      isCustomMonthlyExpense: true,
      runwayMonthsTenths: 100,
      recoveryCoverageBps: 10000,
    });
  });

  it("returns 0 (not null) when safety bucket is 0 EUR but expense is positive", () => {
    const runway = calculateLiquidityRunway({
      safetyBucketCents: 0,
      totalCashAccountsCents: 500_000,
      flows: [],
      asOfMonth: YearMonth.parse("2026-01"),
      customMonthlyExpenseCents: 150_000,
      activeEpisodeRecoveryMonths: 12,
    });

    expect(runway.runwayMonthsTenths).toBe(0);
    expect(runway.recoveryCoverageBps).toBe(0);
    expect(runway.isCustomMonthlyExpense).toBe(true);
  });
});
