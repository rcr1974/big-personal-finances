import type { Account } from "@/domain/entities/Account";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnnualGoalRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { DistributionCalculator } from "@/domain/services/DistributionCalculator";
import {
  GoalCalculator,
  type GoalCalculationContext,
} from "@/domain/services/GoalCalculator";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  GetDashboardQuerySchema,
  type DashboardAccountSummaryDto,
  type GetDashboardSnapshotResponseDto,
  type NetWorthHistoryPointDto,
} from "@/shared/contracts/dashboard.contract";
import type {
  ChartRange,
  GetMonthlyFlowsResponseDto,
} from "@/shared/contracts/monthly-flows.contract";
import type { PortfolioHistoryPointDto } from "@/shared/contracts/portfolio.contract";

export interface GetDashboardSnapshotOptions {
  readonly range?: ChartRange | undefined;
}

interface SavingsKpiSnapshot {
  readonly monthlySavingsCents: number;
  readonly savingsRateRatio: number | null;
  readonly savingsReferenceMonth: string | null;
  readonly isSavingsMonthClosed: boolean;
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

function computeHistoryWindowStart(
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

function findEarliestStartMonth(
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

function resolveSavingsKpi(
  flows: readonly MonthlyFlow[],
  asOfMonth: YearMonth,
  asOfBalances: GetMonthlyFlowsResponseDto,
  getBalancesForMonth: (month: YearMonth) => GetMonthlyFlowsResponseDto,
): SavingsKpiSnapshot {
  const asOfMonthStr = asOfMonth.toString();
  const hasAsOfFlows = flows.some((flow) => flow.yearMonth === asOfMonthStr);

  if (hasAsOfFlows) {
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
    const ym = YearMonth.parse(ymStr);
    const monthResult = getBalancesForMonth(ym);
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

function buildAccountsSummary(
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

export class GetDashboardSnapshotUseCase {
  private readonly accountRepository: Pick<AccountRepository, "findAll">;
  private readonly monthlyFlowRepository: Pick<
    MonthlyFlowRepository,
    "findUpToMonth"
  >;
  private readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  private readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  private readonly goalRepository: Pick<AnnualGoalRepository, "findByYear">;
  private readonly clock: Clock;

  constructor(
    accountRepository: Pick<AccountRepository, "findAll">,
    monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">,
    vehicleRepository: Pick<VehicleRepository, "findAll">,
    valuationRepository: Pick<ValuationRepository, "findAll">,
    transactionRepository: Pick<CapitalTransactionRepository, "findUpToMonth">,
    goalRepository: Pick<AnnualGoalRepository, "findByYear">,
    clock: Clock,
  ) {
    this.accountRepository = accountRepository;
    this.monthlyFlowRepository = monthlyFlowRepository;
    this.vehicleRepository = vehicleRepository;
    this.valuationRepository = valuationRepository;
    this.transactionRepository = transactionRepository;
    this.goalRepository = goalRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    options: GetDashboardSnapshotOptions = {},
  ): Promise<GetDashboardSnapshotResponseDto> {
    const { range } = GetDashboardQuerySchema.parse({ range: options.range });
    const asOfMonth = this.clock.currentYearMonth();
    const asOfMonthStr = asOfMonth.toString();

    const [accounts, flows, vehicles, valuations, transactions, goals] =
      await Promise.all([
        this.accountRepository.findAll(userId, { includeArchived: true }),
        this.monthlyFlowRepository.findUpToMonth(userId, asOfMonthStr),
        this.vehicleRepository.findAll(userId, { includeArchived: true }),
        this.valuationRepository.findAll(userId),
        this.transactionRepository.findUpToMonth(userId, asOfMonthStr),
        this.goalRepository.findByYear(userId, asOfMonth.year),
      ]);

    const goalContext: GoalCalculationContext = {
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      currentYearMonth: asOfMonth,
    };
    const evaluatedGoals = GoalCalculator.evaluateAnnualGoals(
      goals,
      asOfMonth.year,
      goalContext,
    );
    const goalsPulse = {
      year: asOfMonth.year,
      totalGoalsCount: evaluatedGoals.summary.totalCount,
      topGoals: GoalCalculator.prioritizeTopGoals(evaluatedGoals.goals, 4),
    };

    if (accounts.length === 0 && vehicles.length === 0) {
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

    const balancesCache = new Map<string, GetMonthlyFlowsResponseDto>();
    const getBalancesForMonth = (
      month: YearMonth,
    ): GetMonthlyFlowsResponseDto => {
      const ymStr = month.toString();
      const cached = balancesCache.get(ymStr);
      if (cached !== undefined) {
        return cached;
      }
      const computed = BalanceCalculator.calculateAllAccountsForMonth(
        accounts,
        flows,
        transactions,
        month,
      );
      balancesCache.set(ymStr, computed);
      return computed;
    };

    const asOfBalances = getBalancesForMonth(asOfMonth);
    const portfolioOverview = PortfolioCalculator.calculatePortfolioOverview({
      vehicles,
      valuations,
      transactions,
      asOfMonth,
      range,
      includeArchived: true,
    });

    const portfolioHistoryByMonth = new Map<string, PortfolioHistoryPointDto>();
    for (const point of portfolioOverview.portfolioHistory) {
      portfolioHistoryByMonth.set(point.yearMonth, point);
    }

    const liquidityMoney = Money.fromCents(
      asOfBalances.totals.closingBalanceCents,
    );
    const portfolioMoney = Money.fromCents(
      portfolioOverview.kpis.totalValueCents,
    );
    const netWorthMoney = liquidityMoney.add(portfolioMoney);

    const hasOpenAccountFlowsAtAsOf =
      asOfBalances.rows.length > 0 && !asOfBalances.isMonthClosed;
    const hasEstimatedValues =
      hasOpenAccountFlowsAtAsOf || portfolioOverview.kpis.hasEstimatedPositions;

    const liquidityShareRatio =
      netWorthMoney.isPositive() && !liquidityMoney.isNegative()
        ? liquidityMoney.ratioTo(netWorthMoney)
        : null;

    const firstStartMonth = findEarliestStartMonth(accounts, vehicles);
    const prevMonth = asOfMonth.previous();
    const prevMonthStr = prevMonth.toString();
    const hasPriorHistory =
      firstStartMonth !== null && !prevMonth.isBefore(firstStartMonth);

    let netWorthMoMDeltaCents: number | null = null;
    let netWorthMoMDeltaRatio: number | null = null;
    let pendingCloseMonth: string | null = null;

    if (hasPriorHistory) {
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
      netWorthMoMDeltaCents = momDelta.cents;
      netWorthMoMDeltaRatio = prevNetWorthMoney.isPositive()
        ? momDelta.ratioTo(prevNetWorthMoney)
        : null;

      if (prevBalances.rows.length > 0) {
        pendingCloseMonth = prevBalances.isMonthClosed ? null : prevMonthStr;
      } else if (hasActiveVehiclesInMonth(vehicles, prevMonth)) {
        const prevPortfolioEstimated = prevPortfolioPoint?.isEstimated ?? false;
        pendingCloseMonth = prevPortfolioEstimated ? prevMonthStr : null;
      }
    }

    const savingsKpi = resolveSavingsKpi(
      flows,
      asOfMonth,
      asOfBalances,
      getBalancesForMonth,
    );

    const netWorthHistory: NetWorthHistoryPointDto[] = [];
    if (firstStartMonth !== null && !asOfMonth.isBefore(firstStartMonth)) {
      const windowStart = computeHistoryWindowStart(
        asOfMonth,
        range,
        firstStartMonth,
      );
      const months = windowStart.rangeTo(asOfMonth);

      for (const month of months) {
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
    }

    const distribution = DistributionCalculator.calculateDistribution(
      asOfBalances.rows,
      portfolioOverview.positions.map((pos) => ({
        type: pos.vehicle.type,
        institution: pos.vehicle.institution,
        currentValueCents: pos.currentValueCents,
      })),
    );

    const accountsSummary = buildAccountsSummary(asOfBalances);

    return {
      asOfMonth: asOfMonthStr,
      range,
      hasData: true,
      pendingCloseMonth,
      kpis: {
        netWorthCents: netWorthMoney.cents,
        netWorthMoMDeltaCents,
        netWorthMoMDeltaRatio,
        hasEstimatedValues,
        liquidityCents: liquidityMoney.cents,
        liquidityShareRatio,
        portfolioCents: portfolioMoney.cents,
        portfolioGainLossCents: portfolioOverview.kpis.gainLossCents,
        portfolioGainLossRatio: portfolioOverview.kpis.gainLossRatio,
        monthlySavingsCents: savingsKpi.monthlySavingsCents,
        savingsRateRatio: savingsKpi.savingsRateRatio,
        savingsReferenceMonth: savingsKpi.savingsReferenceMonth,
        isSavingsMonthClosed: savingsKpi.isSavingsMonthClosed,
      },
      netWorthHistory,
      distribution,
      goalsPulse,
      accountsSummary,
    };
  }
}
