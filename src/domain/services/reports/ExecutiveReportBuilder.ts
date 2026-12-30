import type { Account } from "@/domain/entities/Account";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import type { BucketTarget } from "@/domain/entities/BucketTarget";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { buildEmptyMonthlyFlowsResponse } from "@/domain/services/balance-cascade.helpers";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { BucketsCalculator } from "@/domain/services/BucketsCalculator";
import { DistributionCalculator } from "@/domain/services/DistributionCalculator";
import { GoalCalculator } from "@/domain/services/GoalCalculator";
import { groupValuationsByVehicle } from "@/domain/services/portfolio/portfolio-helpers";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BucketsOverviewResponseDto } from "@/shared/contracts/buckets.contract";
import type { GetAnnualGoalsResponseDto } from "@/shared/contracts/goals.contract";
import type { GetMonthlyFlowsResponseDto } from "@/shared/contracts/monthly-flows.contract";
import type { GetPortfolioOverviewResponseDto } from "@/shared/contracts/portfolio.contract";
import type {
  ExecutiveBucketsSectionDto,
  ExecutiveReportKpisDto,
  ExecutiveReportResponseDto,
} from "@/shared/contracts/reports.contract";
import {
  buildExecutiveAccountsSection,
  buildExecutiveVehiclesSection,
} from "./executive-accounts-vehicles.helpers";
import {
  buildPeriodSeriesAndFlowTotals,
  findEarliestStartMonth,
  resolveBaselineNetWorth,
  validateExecutiveReportRange,
  type PeriodSeriesAndFlowsResult,
} from "./executive-period.helpers";

export interface BuildExecutiveReportInput {
  readonly fromMonth: YearMonth;
  readonly toMonth: YearMonth;
  readonly currentMonth: YearMonth;
  readonly generatedAt: string;
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly bucketTargets: readonly BucketTarget[];
  readonly goals: readonly AnnualGoal[];
  readonly vehicleTypeLabels?: ReadonlyMap<string, string> | undefined;
}

function mapBucketsSection(
  overview: BucketsOverviewResponseDto,
): ExecutiveBucketsSectionDto {
  return {
    hasData: overview.hasData,
    weightedKidHundredths: overview.kpis.weightedKidHundredths,
    kidCoverageBps: overview.kpis.kidCoverageBps,
    rebalanceRequiredCount: overview.kpis.rebalanceRequiredCount,
    ytdYear: overview.kpis.ytdYear,
    ytdReturnBps: overview.kpis.ytdReturnBps,
    ytdGainLossCents: overview.kpis.ytdGainLossCents,
    buckets: overview.buckets,
    unassigned: overview.unassigned,
  };
}

function buildEmptyExecutiveReport(params: {
  readonly fromMonthStr: string;
  readonly toMonthStr: string;
  readonly monthsCount: number;
  readonly generatedAt: string;
  readonly buckets: ExecutiveBucketsSectionDto;
  readonly goals: GetAnnualGoalsResponseDto;
}): ExecutiveReportResponseDto {
  return {
    hasData: false,
    period: {
      fromMonth: params.fromMonthStr,
      toMonth: params.toMonthStr,
      monthsCount: params.monthsCount,
      generatedAt: params.generatedAt,
      hasEstimatedValues: false,
      baselineMonth: null,
    },
    kpis: {
      netWorthCents: 0,
      startNetWorthCents: 0,
      periodDeltaCents: 0,
      periodDeltaRatio: null,
      liquidityCents: 0,
      liquidityShareRatio: null,
      portfolioCents: 0,
      portfolioNetContributedCents: 0,
      portfolioGainLossCents: 0,
      portfolioGainLossRatio: null,
      periodIncomeCents: 0,
      periodExpenseCents: 0,
      periodAdjustmentCents: 0,
      periodNetSavingsCents: 0,
      periodSavingsRateRatio: null,
    },
    netWorthSeries: [],
    savingsSeries: [],
    distribution: {
      totalPositiveAssetsCents: 0,
      byAssetType: [],
      byInstitution: [],
    },
    buckets: params.buckets,
    accounts: {
      rows: [],
      totals: {
        periodIncomeCents: 0,
        periodExpenseCents: 0,
        closingBalanceCents: 0,
      },
      archivedInPeriodCount: 0,
    },
    vehicles: {
      positions: [],
      totals: {
        netContributedCents: 0,
        currentValueCents: 0,
        gainLossCents: 0,
        gainLossRatio: null,
      },
      liquidatedInPeriod: [],
    },
    goals: params.goals,
  };
}

function createBalancesLookup(
  accounts: readonly Account[],
  flows: readonly MonthlyFlow[],
  transactions: readonly CapitalTransaction[],
  toMonth: YearMonth,
): (month: YearMonth) => GetMonthlyFlowsResponseDto {
  const precomputed = BalanceCalculator.calculateAllAccountsUpToMonth(
    accounts,
    flows,
    transactions,
    toMonth,
  );
  return (month: YearMonth): GetMonthlyFlowsResponseDto => {
    const ymStr = month.toString();
    return precomputed.get(ymStr) ?? buildEmptyMonthlyFlowsResponse(ymStr);
  };
}

function buildExecutiveKpis(params: {
  readonly liquidityCents: number;
  readonly portfolioKpis: GetPortfolioOverviewResponseDto["kpis"];
  readonly startNetWorthCents: number;
  readonly seriesResult: PeriodSeriesAndFlowsResult;
}): ExecutiveReportKpisDto {
  const { liquidityCents, portfolioKpis, startNetWorthCents, seriesResult } =
    params;
  const liquidityMoney = Money.fromCents(liquidityCents);
  const portfolioMoney = Money.fromCents(portfolioKpis.totalValueCents);
  const netWorthMoney = liquidityMoney.add(portfolioMoney);
  const startNetWorthMoney = Money.fromCents(startNetWorthCents);
  const periodDeltaMoney = netWorthMoney.subtract(startNetWorthMoney);

  const periodDeltaRatio = startNetWorthMoney.isPositive()
    ? periodDeltaMoney.ratioTo(startNetWorthMoney)
    : null;
  const liquidityShareRatio =
    netWorthMoney.isPositive() && !liquidityMoney.isNegative()
      ? liquidityMoney.ratioTo(netWorthMoney)
      : null;

  return {
    netWorthCents: netWorthMoney.cents,
    startNetWorthCents: startNetWorthMoney.cents,
    periodDeltaCents: periodDeltaMoney.cents,
    periodDeltaRatio,
    liquidityCents: liquidityMoney.cents,
    liquidityShareRatio,
    portfolioCents: portfolioMoney.cents,
    portfolioNetContributedCents: portfolioKpis.netContributedCents,
    portfolioGainLossCents: portfolioKpis.gainLossCents,
    portfolioGainLossRatio: portfolioKpis.gainLossRatio,
    periodIncomeCents: seriesResult.periodIncomeCents,
    periodExpenseCents: seriesResult.periodExpenseCents,
    periodAdjustmentCents: seriesResult.periodAdjustmentCents,
    periodNetSavingsCents: seriesResult.periodNetSavingsCents,
    periodSavingsRateRatio: seriesResult.periodSavingsRateRatio,
  };
}

function buildPopulatedExecutiveReport(params: {
  readonly input: BuildExecutiveReportInput;
  readonly months: readonly YearMonth[];
  readonly firstStartMonth: YearMonth;
  readonly buckets: ExecutiveBucketsSectionDto;
  readonly goals: GetAnnualGoalsResponseDto;
}): ExecutiveReportResponseDto {
  const { input, months, firstStartMonth, buckets, goals } = params;
  const { fromMonth, toMonth, generatedAt, accounts, flows, vehicles, valuations, transactions } = input;
  const fromMonthStr = fromMonth.toString();
  const toMonthStr = toMonth.toString();

  const getBalancesForMonth = createBalancesLookup(accounts, flows, transactions, toMonth);
  const valuationsByVehicle = groupValuationsByVehicle(valuations);
  const portfolioOverview = PortfolioCalculator.calculatePortfolioOverview({
    vehicles, valuations, transactions, asOfMonth: toMonth, range: "all", includeArchived: true,
  });

  const baseline = resolveBaselineNetWorth({
    fromMonth, firstStartMonth, vehicles, valuationsByVehicle, getBalancesForMonth,
  });
  const seriesResult = buildPeriodSeriesAndFlowTotals({
    months, vehicles, valuationsByVehicle, getBalancesForMonth,
  });

  const toBalances = getBalancesForMonth(toMonth);
  const kpis = buildExecutiveKpis({
    liquidityCents: toBalances.totals.closingBalanceCents,
    portfolioKpis: portfolioOverview.kpis,
    startNetWorthCents: baseline.startNetWorthCents,
    seriesResult,
  });
  const distribution = DistributionCalculator.calculateDistribution(
    toBalances.rows,
    portfolioOverview.positions
      .filter((pos) => pos.vehicle.startMonth <= toMonthStr)
      .map((pos) => ({
        type: pos.vehicle.type,
        institution: pos.vehicle.institution,
        currentValueCents: pos.currentValueCents,
      })),
    input.vehicleTypeLabels,
  );

  return {
    hasData: true,
    period: {
      fromMonth: fromMonthStr,
      toMonth: toMonthStr,
      monthsCount: months.length,
      generatedAt,
      hasEstimatedValues: seriesResult.hasEstimatedValues,
      baselineMonth: baseline.baselineMonth,
    },
    kpis,
    netWorthSeries: seriesResult.netWorthSeries,
    savingsSeries: seriesResult.savingsSeries,
    distribution,
    buckets,
    accounts: buildExecutiveAccountsSection({ accounts, flows, toBalances, fromMonthStr, toMonthStr }),
    vehicles: buildExecutiveVehiclesSection({
      vehicles, valuationsByVehicle, transactions,
      allPositions: portfolioOverview.positions, fromMonthStr, toMonthStr,
    }),
    goals,
  };
}

export class ExecutiveReportBuilder {
  static build(input: BuildExecutiveReportInput): ExecutiveReportResponseDto {
    const {
      fromMonth, toMonth, currentMonth, generatedAt,
      accounts, flows, vehicles, valuations, transactions, bucketTargets, goals,
    } = input;

    const months = validateExecutiveReportRange(fromMonth, toMonth, currentMonth);
    const buckets = mapBucketsSection(
      BucketsCalculator.calculateOverview({
        accounts, flows, vehicles, valuations, transactions, bucketTargets, asOfMonth: toMonth,
      }),
    );
    const evaluatedGoals = GoalCalculator.evaluateAnnualGoals(goals, toMonth.year, {
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      currentYearMonth: toMonth,
      ...(input.vehicleTypeLabels !== undefined
        ? { vehicleTypeLabels: input.vehicleTypeLabels }
        : {}),
    });

    const firstStartMonth = findEarliestStartMonth(accounts, vehicles);
    if (firstStartMonth === null || toMonth.isBefore(firstStartMonth)) {
      return buildEmptyExecutiveReport({
        fromMonthStr: fromMonth.toString(),
        toMonthStr: toMonth.toString(),
        monthsCount: months.length,
        generatedAt,
        buckets,
        goals: evaluatedGoals,
      });
    }

    return buildPopulatedExecutiveReport({
      input,
      months,
      firstStartMonth,
      buckets,
      goals: evaluatedGoals,
    });
  }
}
