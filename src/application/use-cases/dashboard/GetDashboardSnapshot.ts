import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import {
  buildAccountsSummary,
  buildEmptyDashboardSnapshot,
  buildNetWorthHistory,
  findEarliestStartMonth,
  resolveMoMAndPendingClose,
  resolveSavingsKpi,
} from "@/application/use-cases/dashboard/dashboard-snapshot-helpers";
import { loadCatalogLabelMaps } from "@/application/use-cases/settings/catalog-options.helpers";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnnualGoalRepository,
  CapitalTransactionRepository,
  CatalogOptionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { buildEmptyMonthlyFlowsResponse } from "@/domain/services/balance-cascade.helpers";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { DistributionCalculator } from "@/domain/services/DistributionCalculator";
import {
  GoalCalculator,
  type GoalCalculationContext,
} from "@/domain/services/GoalCalculator";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  GetDashboardQuerySchema,
  type GetDashboardSnapshotResponseDto,
} from "@/shared/contracts/dashboard.contract";
import type {
  ChartRange,
  GetMonthlyFlowsResponseDto,
} from "@/shared/contracts/monthly-flows.contract";
import type { PortfolioHistoryPointDto } from "@/shared/contracts/portfolio.contract";

export interface GetDashboardSnapshotOptions {
  readonly range?: ChartRange | undefined;
}

export interface GetDashboardSnapshotDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  readonly goalRepository: Pick<AnnualGoalRepository, "findByYear">;
  readonly catalogOptionRepository?:
    | Pick<CatalogOptionRepository, "findAll">
    | undefined;
  readonly clock: Clock;
}

function createMonthlyBalancesLookup(params: {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
}): (month: YearMonth) => GetMonthlyFlowsResponseDto {
  const { accounts, flows, transactions, asOfMonth } = params;
  const precomputedBalances = BalanceCalculator.calculateAllAccountsUpToMonth(
    accounts,
    flows,
    transactions,
    asOfMonth,
  );

  return (month: YearMonth): GetMonthlyFlowsResponseDto => {
    const ymStr = month.toString();
    const cached = precomputedBalances.get(ymStr);
    if (cached !== undefined) {
      return cached;
    }
    if (!month.isAfter(asOfMonth)) {
      return buildEmptyMonthlyFlowsResponse(ymStr);
    }
    const computed = BalanceCalculator.calculateAllAccountsForMonth(
      accounts,
      flows,
      transactions,
      month,
    );
    precomputedBalances.set(ymStr, computed);
    return computed;
  };
}

function buildPopulatedDashboardSnapshot(params: {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
  readonly range: ChartRange;
  readonly goalsPulse: GetDashboardSnapshotResponseDto["goalsPulse"];
  readonly vehicleTypeLabels?: ReadonlyMap<string, string> | undefined;
}): GetDashboardSnapshotResponseDto {
  const {
    accounts,
    flows,
    vehicles,
    valuations,
    transactions,
    asOfMonth,
    range,
    goalsPulse,
    vehicleTypeLabels,
  } = params;
  const getBalancesForMonth = createMonthlyBalancesLookup({
    accounts,
    flows,
    transactions,
    asOfMonth,
  });

  const asOfBalances = getBalancesForMonth(asOfMonth);
  const portfolioOverview = PortfolioCalculator.calculatePortfolioOverview({
    vehicles,
    valuations,
    transactions,
    asOfMonth,
    range,
    includeArchived: true,
  });
  const portfolioHistoryByMonth = new Map<string, PortfolioHistoryPointDto>(
    portfolioOverview.portfolioHistory.map((point) => [point.yearMonth, point]),
  );

  const liquidityMoney = Money.fromCents(
    asOfBalances.totals.closingBalanceCents,
  );
  const portfolioMoney = Money.fromCents(portfolioOverview.kpis.totalValueCents);
  const netWorthMoney = liquidityMoney.add(portfolioMoney);
  const hasEstimatedValues =
    (asOfBalances.rows.length > 0 && !asOfBalances.isMonthClosed) ||
    portfolioOverview.kpis.hasEstimatedPositions;
  const liquidityShareRatio =
    netWorthMoney.isPositive() && !liquidityMoney.isNegative()
      ? liquidityMoney.ratioTo(netWorthMoney)
      : null;

  const firstStartMonth = findEarliestStartMonth(accounts, vehicles);
  const momAndPending = resolveMoMAndPendingClose({
    asOfMonth,
    firstStartMonth,
    netWorthMoney,
    vehicles,
    valuations,
    portfolioHistoryByMonth,
    getBalancesForMonth,
  });
  const savingsKpi = resolveSavingsKpi(
    flows,
    asOfMonth,
    asOfBalances,
    getBalancesForMonth,
  );
  const netWorthHistory = buildNetWorthHistory({
    asOfMonth,
    range,
    firstStartMonth,
    portfolioHistoryByMonth,
    getBalancesForMonth,
  });
  const distribution = DistributionCalculator.calculateDistribution(
    asOfBalances.rows,
    portfolioOverview.positions.map((pos) => ({
      type: pos.vehicle.type,
      institution: pos.vehicle.institution,
      currentValueCents: pos.currentValueCents,
    })),
    vehicleTypeLabels,
  );

  return {
    asOfMonth: asOfMonth.toString(),
    range,
    hasData: true,
    pendingCloseMonth: momAndPending.pendingCloseMonth,
    kpis: {
      netWorthCents: netWorthMoney.cents,
      netWorthMoMDeltaCents: momAndPending.netWorthMoMDeltaCents,
      netWorthMoMDeltaRatio: momAndPending.netWorthMoMDeltaRatio,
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
    accountsSummary: buildAccountsSummary(asOfBalances),
  };
}

export class GetDashboardSnapshotUseCase {
  private readonly deps: GetDashboardSnapshotDeps;

  constructor(deps: GetDashboardSnapshotDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    options: GetDashboardSnapshotOptions = {},
  ): Promise<GetDashboardSnapshotResponseDto> {
    const { range } = GetDashboardQuerySchema.parse({ range: options.range });
    const asOfMonth = this.deps.clock.currentYearMonth();
    const asOfMonthStr = asOfMonth.toString();

    const [
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      goals,
      labelMaps,
    ] = await Promise.all([
      this.deps.accountRepository.findAll(userId, { includeArchived: true }),
      this.deps.monthlyFlowRepository.findUpToMonth(userId, asOfMonthStr),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.deps.valuationRepository.findAll(userId),
      this.deps.transactionRepository.findUpToMonth(userId, asOfMonthStr),
      this.deps.goalRepository.findByYear(userId, asOfMonth.year),
      loadCatalogLabelMaps(this.deps.catalogOptionRepository, userId),
    ]);

    const goalContext: GoalCalculationContext = {
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      currentYearMonth: asOfMonth,
      ...(labelMaps !== undefined
        ? { vehicleTypeLabels: labelMaps.vehicleTypeLabels }
        : {}),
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
      return buildEmptyDashboardSnapshot(asOfMonthStr, range, goalsPulse);
    }

    return buildPopulatedDashboardSnapshot({
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      asOfMonth,
      range,
      goalsPulse,
      vehicleTypeLabels: labelMaps?.vehicleTypeLabels,
    });
  }
}
