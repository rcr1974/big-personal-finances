import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { StressTestRunwayDto } from "@/shared/contracts/stress-test.contract";
import {
  computeAverageCents,
  computeRecoveryCoverageBps,
  computeRunwayTenths,
} from "./stress-test-math";

export const RUNWAY_MAX_CLOSED_MONTHS = 12;

export interface CalculateLiquidityRunwayParams {
  readonly safetyBucketCents: number;
  readonly totalCashAccountsCents: number;
  readonly flows: readonly MonthlyFlow[];
  readonly asOfMonth: YearMonth;
  readonly customMonthlyExpenseCents: number | null;
  readonly activeEpisodeRecoveryMonths: number;
}

interface ClosedMonthExpenseSummary {
  readonly yearMonth: string;
  readonly ym: YearMonth;
  readonly totalExpenseCents: bigint;
}

function collectClosedMonthsUpToAsOf(
  flows: readonly MonthlyFlow[],
  asOfMonth: YearMonth,
): ClosedMonthExpenseSummary[] {
  const flowsByMonth = new Map<string, MonthlyFlow[]>();

  for (const flow of flows) {
    const ym = YearMonth.parse(flow.yearMonth);
    if (ym.isAfter(asOfMonth)) {
      continue;
    }
    const bucket = flowsByMonth.get(flow.yearMonth);
    if (bucket === undefined) {
      flowsByMonth.set(flow.yearMonth, [flow]);
    } else {
      bucket.push(flow);
    }
  }

  const closedMonths: ClosedMonthExpenseSummary[] = [];
  for (const [yearMonth, monthFlows] of flowsByMonth.entries()) {
    if (monthFlows.length === 0 || !monthFlows.every((flow) => flow.isClosed)) {
      continue;
    }
    let totalExpenseCents = 0n;
    for (const flow of monthFlows) {
      totalExpenseCents += BigInt(flow.expenseCents);
    }
    closedMonths.push({
      yearMonth,
      ym: YearMonth.parse(yearMonth),
      totalExpenseCents,
    });
  }

  closedMonths.sort((a, b) => b.ym.compareTo(a.ym));
  return closedMonths.slice(0, RUNWAY_MAX_CLOSED_MONTHS);
}

export function calculateLiquidityRunway(
  params: CalculateLiquidityRunwayParams,
): StressTestRunwayDto {
  const {
    safetyBucketCents,
    totalCashAccountsCents,
    flows,
    asOfMonth,
    customMonthlyExpenseCents,
    activeEpisodeRecoveryMonths,
  } = params;

  const latestClosedMonths = collectClosedMonthsUpToAsOf(flows, asOfMonth);
  const closedMonthsSampleCount = latestClosedMonths.length;

  let sumExpenseCents = 0n;
  for (const month of latestClosedMonths) {
    sumExpenseCents += month.totalExpenseCents;
  }

  const averageClosedMonthlyExpenseCents = computeAverageCents(
    sumExpenseCents,
    closedMonthsSampleCount,
  );

  const isCustomMonthlyExpense =
    customMonthlyExpenseCents !== null && customMonthlyExpenseCents > 0;
  const effectiveMonthlyExpenseCents = isCustomMonthlyExpense
    ? customMonthlyExpenseCents
    : averageClosedMonthlyExpenseCents;

  return {
    safetyBucketCents,
    totalCashAccountsCents,
    averageClosedMonthlyExpenseCents,
    closedMonthsSampleCount,
    effectiveMonthlyExpenseCents,
    isCustomMonthlyExpense,
    runwayMonthsTenths: computeRunwayTenths(
      safetyBucketCents,
      effectiveMonthlyExpenseCents,
    ),
    recoveryCoverageBps: computeRecoveryCoverageBps(
      safetyBucketCents,
      effectiveMonthlyExpenseCents,
      activeEpisodeRecoveryMonths,
    ),
  };
}
