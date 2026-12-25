import type { Account } from "@/domain/entities/Account";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  DashboardAccountSummaryDto,
  GetDashboardSnapshotResponseDto,
  NetWorthHistoryPointDto,
} from "@/shared/contracts/dashboard.contract";
import type {
  ChartRange,
  GetMonthlyFlowsResponseDto,
} from "@/shared/contracts/monthly-flows.contract";
import type { PortfolioHistoryPointDto } from "@/shared/contracts/portfolio.contract";

export interface SavingsKpiSnapshot {
  readonly monthlySavingsCents: number;
  readonly savingsRateRatio: number | null;
  readonly savingsReferenceMonth: string | null;
  readonly isSavingsMonthClosed: boolean;
}

export interface MoMAndPendingCloseResult {
  readonly netWorthMoMDeltaCents: number | null;
  readonly netWorthMoMDeltaRatio: number | null;
  readonly pendingCloseMonth: string | null;
}

function subtractMonthsClamped(
  end: YearMonth,
  monthsBack: number,
  floor: YearMonth,
): YearMonth {
  let current = end;
  for (let i = 0; i < monthsBack; i += 1) {
    if (!current.isAfter(floor)) {
      return floor;
    }
    current = current.previous();
  }
  return current.isBefore(floor) ? floor : current;
}

export function computeHistoryWindowStart(
  asOfMonth: YearMonth,
  range: ChartRange,
  firstStartMonth: YearMonth,
): YearMonth {
  switch (range) {
    case "6m":
      return subtractMonthsClamped(asOfMonth, 5, firstStartMonth);
    case "1y":
      return subtractMonthsClamped(asOfMonth, 11, firstStartMonth);
    case "all":
      return firstStartMonth;
  }
}

export function findEarliestStartMonth(
  accounts: readonly Account[],
  vehicles: readonly Vehicle[],
): YearMonth | null {
  let earliest: YearMonth | null = null;

  for (const account of accounts) {
    const start = YearMonth.parse(account.startMonth);
    if (earliest === null || start.isBefore(earliest)) {
      earliest = start;
    }
  }

  for (const vehicle of vehicles) {
    const start = YearMonth.parse(vehicle.startMonth);
    if (earliest === null || start.isBefore(earliest)) {
      earliest = start;
    }
  }

  return earliest;
}

function hasActiveVehiclesInMonth(
  vehicles: readonly Vehicle[],
  targetMonth: YearMonth,
): boolean {
  for (const vehicle of vehicles) {
    const start = YearMonth.parse(vehicle.startMonth);
    if (targetMonth.isBefore(start)) {
      continue;
    }
    if (vehicle.archivedAt === null) {
      return true;
    }
    const archivedMonth = YearMonth.fromIsoDate(vehicle.archivedAt.slice(0, 10));
    if (!archivedMonth.isBefore(targetMonth)) {
      return true;
    }
  }
  return false;
}

export function buildEmptyDashboardSnapshot(
  asOfMonthStr: string,
  range: ChartRange,
  goalsPulse: GetDashboardSnapshotResponseDto["goalsPulse"],
): GetDashboardSnapshotResponseDto {
  return {
    asOfMonth: asOfMonthStr,
    range,
    hasData: false,
    pendingCloseMonth: null,
    kpis: {
      netWorthCents: 0,
      netWorthMoMDeltaCents: null,
      netWorthMoMDeltaRatio: null,
      hasEstimatedValues: false,
      liquidityCents: 0,
      liquidityShareRatio: null,
      portfolioCents: 0,
      portfolioGainLossCents: 0,
      portfolioGainLossRatio: null,
      monthlySavingsCents: 0,
      savingsRateRatio: null,
      savingsReferenceMonth: null,
      isSavingsMonthClosed: false,
    },
    netWorthHistory: [],
    distribution: {
      totalPositiveAssetsCents: 0,
      byAssetType: [],
      byInstitution: [],
    },
    goalsPulse,
    accountsSummary: [],
  };
}

export function resolveMoMAndPendingClose(params: {
  readonly asOfMonth: YearMonth;
  readonly firstStartMonth: YearMonth | null;
  readonly netWorthMoney: Money;
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly portfolioHistoryByMonth: ReadonlyMap<
    string,
    PortfolioHistoryPointDto
  >;
  readonly getBalancesForMonth: (
    month: YearMonth,
  ) => GetMonthlyFlowsResponseDto;
}): MoMAndPendingCloseResult {
  const {
    asOfMonth,
    firstStartMonth,
    netWorthMoney,
    vehicles,
    valuations,
    portfolioHistoryByMonth,
    getBalancesForMonth,
  } = params;
  const prevMonth = asOfMonth.previous();
  const prevMonthStr = prevMonth.toString();

  if (firstStartMonth === null || prevMonth.isBefore(firstStartMonth)) {
    return {
      netWorthMoMDeltaCents: null,
      netWorthMoMDeltaRatio: null,
      pendingCloseMonth: null,
    };
  }

  const prevBalances = getBalancesForMonth(prevMonth);
  const prevPortfolioPoint = portfolioHistoryByMonth.get(prevMonthStr);
  const prevPortfolioCents =
    prevPortfolioPoint !== undefined
      ? prevPortfolioPoint.totalValueCents
      : PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
          vehicles,
          valuations,
          prevMonth,
        );
  const prevNetWorthMoney = Money.fromCents(
    prevBalances.totals.closingBalanceCents,
  ).add(Money.fromCents(prevPortfolioCents));

  const momDelta = netWorthMoney.subtract(prevNetWorthMoney);
  let pendingCloseMonth: string | null = null;
  if (prevBalances.rows.length > 0) {
    pendingCloseMonth = prevBalances.isMonthClosed ? null : prevMonthStr;
  } else if (hasActiveVehiclesInMonth(vehicles, prevMonth)) {
    const prevPortfolioEstimated = prevPortfolioPoint?.isEstimated ?? false;
    pendingCloseMonth = prevPortfolioEstimated ? prevMonthStr : null;
  }

  return {
    netWorthMoMDeltaCents: momDelta.cents,
    netWorthMoMDeltaRatio: prevNetWorthMoney.isPositive()
      ? momDelta.ratioTo(prevNetWorthMoney)
      : null,
    pendingCloseMonth,
  };
}

export function resolveSavingsKpi(
  flows: readonly MonthlyFlow[],
  asOfMonth: YearMonth,
  asOfBalances: GetMonthlyFlowsResponseDto,
  getBalancesForMonth: (month: YearMonth) => GetMonthlyFlowsResponseDto,
): SavingsKpiSnapshot {
  const asOfMonthStr = asOfMonth.toString();
  if (flows.some((flow) => flow.yearMonth === asOfMonthStr)) {
    return {
      monthlySavingsCents: asOfBalances.totals.netSavingsCents,
      savingsRateRatio: asOfBalances.totals.savingsRateRatio,
      savingsReferenceMonth: asOfMonthStr,
      isSavingsMonthClosed: asOfBalances.isMonthClosed,
    };
  }

  const candidateClosedMonths = new Set<string>();
  for (const flow of flows) {
    if (flow.isClosed && flow.yearMonth <= asOfMonthStr) {
      candidateClosedMonths.add(flow.yearMonth);
    }
  }

  const sortedCandidatesDesc = Array.from(candidateClosedMonths).sort((a, b) =>
    b.localeCompare(a),
  );

  for (const ymStr of sortedCandidatesDesc) {
    const monthResult = getBalancesForMonth(YearMonth.parse(ymStr));
    if (monthResult.isMonthClosed) {
      return {
        monthlySavingsCents: monthResult.totals.netSavingsCents,
        savingsRateRatio: monthResult.totals.savingsRateRatio,
        savingsReferenceMonth: ymStr,
        isSavingsMonthClosed: true,
      };
    }
  }

  return {
    monthlySavingsCents: 0,
    savingsRateRatio: null,
    savingsReferenceMonth: null,
    isSavingsMonthClosed: false,
  };
}

export function buildNetWorthHistory(params: {
  readonly asOfMonth: YearMonth;
  readonly range: ChartRange;
  readonly firstStartMonth: YearMonth | null;
  readonly portfolioHistoryByMonth: ReadonlyMap<
    string,
    PortfolioHistoryPointDto
  >;
  readonly getBalancesForMonth: (
    month: YearMonth,
  ) => GetMonthlyFlowsResponseDto;
}): NetWorthHistoryPointDto[] {
  const {
    asOfMonth,
    range,
    firstStartMonth,
    portfolioHistoryByMonth,
    getBalancesForMonth,
  } = params;

  if (firstStartMonth === null || asOfMonth.isBefore(firstStartMonth)) {
    return [];
  }

  const windowStart = computeHistoryWindowStart(
    asOfMonth,
    range,
    firstStartMonth,
  );
  const netWorthHistory: NetWorthHistoryPointDto[] = [];

  for (const month of windowStart.rangeTo(asOfMonth)) {
    const ymStr = month.toString();
    const monthBalances = getBalancesForMonth(month);
    const monthPortfolio = portfolioHistoryByMonth.get(ymStr);

    const monthLiquidity = Money.fromCents(
      monthBalances.totals.closingBalanceCents,
    );
    const monthPortfolioMoney = Money.fromCents(
      monthPortfolio?.totalValueCents ?? 0,
    );
    const monthNetWorth = monthLiquidity.add(monthPortfolioMoney);

    const monthHasOpenAccounts =
      monthBalances.rows.length > 0 && !monthBalances.isMonthClosed;
    const monthPortfolioEstimated = monthPortfolio?.isEstimated ?? false;

    netWorthHistory.push({
      yearMonth: ymStr,
      liquidityCents: monthLiquidity.cents,
      portfolioCents: monthPortfolioMoney.cents,
      netWorthCents: monthNetWorth.cents,
      isEstimated: monthHasOpenAccounts || monthPortfolioEstimated,
    });
  }

  return netWorthHistory;
}

export function buildAccountsSummary(
  asOfBalances: GetMonthlyFlowsResponseDto,
): DashboardAccountSummaryDto[] {
  return asOfBalances.rows
    .filter((row) => !row.isArchived)
    .sort((a, b) => {
      if (a.closingBalanceCents !== b.closingBalanceCents) {
        return b.closingBalanceCents - a.closingBalanceCents;
      }
      const nameCmp = a.accountName.localeCompare(b.accountName, "es-ES");
      if (nameCmp !== 0) {
        return nameCmp;
      }
      return a.accountId.localeCompare(b.accountId);
    })
    .map((row) => ({
      accountId: row.accountId,
      name: row.accountName,
      institution: row.institution,
      type: row.accountType,
      closingBalanceCents: row.closingBalanceCents,
      isClosed: row.isClosed,
    }));
}
