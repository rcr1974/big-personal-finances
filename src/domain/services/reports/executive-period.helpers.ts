import type { Account } from "@/domain/entities/Account";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { ValidationError } from "@/domain/errors/DomainError";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { isVehicleActiveInMonth } from "@/domain/services/portfolio/portfolio-helpers";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { NetWorthHistoryPointDto } from "@/shared/contracts/dashboard.contract";
import type {
  GetMonthlyFlowsResponseDto,
  MonthlyFlowHistoryPointDto,
} from "@/shared/contracts/monthly-flows.contract";
import { MAX_EXECUTIVE_REPORT_MONTHS } from "@/shared/contracts/reports.contract";

export interface BaselineNetWorthResult {
  readonly baselineMonth: string | null;
  readonly startNetWorthCents: number;
}

export interface PeriodSeriesAndFlowsResult {
  readonly netWorthSeries: NetWorthHistoryPointDto[];
  readonly savingsSeries: MonthlyFlowHistoryPointDto[];
  readonly hasEstimatedValues: boolean;
  readonly periodIncomeCents: number;
  readonly periodExpenseCents: number;
  readonly periodAdjustmentCents: number;
  readonly periodNetSavingsCents: number;
  readonly periodSavingsRateRatio: number | null;
}

export function validateExecutiveReportRange(
  fromMonth: YearMonth,
  toMonth: YearMonth,
  currentMonth: YearMonth,
): YearMonth[] {
  if (fromMonth.isAfter(toMonth)) {
    throw new ValidationError(
      "El mes inicial no puede ser posterior al mes final.",
      {
        fromMonth: fromMonth.toString(),
        toMonth: toMonth.toString(),
      },
    );
  }

  if (toMonth.isAfter(currentMonth)) {
    throw new ValidationError(
      "El mes final del informe no puede ser posterior al mes actual.",
      {
        toMonth: toMonth.toString(),
        currentMonth: currentMonth.toString(),
      },
    );
  }

  const months = fromMonth.rangeTo(toMonth);
  if (months.length > MAX_EXECUTIVE_REPORT_MONTHS) {
    throw new ValidationError(
      `El periodo máximo permitido es de ${MAX_EXECUTIVE_REPORT_MONTHS} meses (20 años).`,
      {
        fromMonth: fromMonth.toString(),
        toMonth: toMonth.toString(),
        monthsCount: months.length,
        maxMonths: MAX_EXECUTIVE_REPORT_MONTHS,
      },
    );
  }

  return months;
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

function resolvePortfolioAtMonth(
  vehicles: readonly Vehicle[],
  valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>,
  month: YearMonth,
): { readonly totalValueCents: number; readonly isEstimated: boolean } {
  let totalValue = Money.zero();
  let isEstimated = false;

  for (const vehicle of vehicles) {
    const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
      vehicle,
      valuationsByVehicle.get(vehicle.id) ?? [],
      month,
    );
    totalValue = totalValue.add(Money.fromCents(resolved.valueCents));
    if (isVehicleActiveInMonth(vehicle, month) && resolved.isEstimated) {
      isEstimated = true;
    }
  }

  return {
    totalValueCents: totalValue.cents,
    isEstimated,
  };
}

export function resolveBaselineNetWorth(params: {
  readonly fromMonth: YearMonth;
  readonly firstStartMonth: YearMonth;
  readonly vehicles: readonly Vehicle[];
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly getBalancesForMonth: (
    month: YearMonth,
  ) => GetMonthlyFlowsResponseDto;
}): BaselineNetWorthResult {
  const {
    fromMonth,
    firstStartMonth,
    vehicles,
    valuationsByVehicle,
    getBalancesForMonth,
  } = params;

  if (fromMonth.isAfter(firstStartMonth)) {
    const prevMonth = fromMonth.previous();
    const prevLiquidity = Money.fromCents(
      getBalancesForMonth(prevMonth).totals.closingBalanceCents,
    );
    const prevPortfolio = Money.fromCents(
      resolvePortfolioAtMonth(vehicles, valuationsByVehicle, prevMonth)
        .totalValueCents,
    );

    return {
      baselineMonth: prevMonth.toString(),
      startNetWorthCents: prevLiquidity.add(prevPortfolio).cents,
    };
  }

  const firstStartStr = firstStartMonth.toString();
  const openingLiquidity = Money.fromCents(
    getBalancesForMonth(firstStartMonth).totals.openingBalanceCents,
  );
  let openingPortfolio = Money.zero();
  for (const vehicle of vehicles) {
    if (vehicle.startMonth === firstStartStr) {
      openingPortfolio = openingPortfolio.add(
        Money.fromCents(vehicle.initialValueCents),
      );
    }
  }

  return {
    baselineMonth: null,
    startNetWorthCents: openingLiquidity.add(openingPortfolio).cents,
  };
}

export function buildPeriodSeriesAndFlowTotals(params: {
  readonly months: readonly YearMonth[];
  readonly vehicles: readonly Vehicle[];
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly getBalancesForMonth: (
    month: YearMonth,
  ) => GetMonthlyFlowsResponseDto;
}): PeriodSeriesAndFlowsResult {
  const { months, vehicles, valuationsByVehicle, getBalancesForMonth } = params;

  const netWorthSeries: NetWorthHistoryPointDto[] = [];
  const savingsSeries: MonthlyFlowHistoryPointDto[] = [];

  let hasEstimatedValues = false;
  let periodIncome = Money.zero();
  let periodExpense = Money.zero();
  let periodAdjustment = Money.zero();

  for (const month of months) {
    const ymStr = month.toString();
    const monthBalances = getBalancesForMonth(month);
    const monthPortfolio = resolvePortfolioAtMonth(
      vehicles,
      valuationsByVehicle,
      month,
    );

    const liquidity = Money.fromCents(monthBalances.totals.closingBalanceCents);
    const portfolio = Money.fromCents(monthPortfolio.totalValueCents);
    const netWorth = liquidity.add(portfolio);

    const monthOpenAccounts =
      monthBalances.rows.length > 0 && !monthBalances.isMonthClosed;
    const isEstimated = monthOpenAccounts || monthPortfolio.isEstimated;
    if (isEstimated) {
      hasEstimatedValues = true;
    }

    netWorthSeries.push({
      yearMonth: ymStr,
      liquidityCents: liquidity.cents,
      portfolioCents: portfolio.cents,
      netWorthCents: netWorth.cents,
      isEstimated,
    });

    const income = Money.fromCents(monthBalances.totals.incomeCents);
    const expense = Money.fromCents(monthBalances.totals.expenseCents);
    const adjustment = Money.fromCents(monthBalances.totals.adjustmentCents);
    const netSavings = income.subtract(expense);

    periodIncome = periodIncome.add(income);
    periodExpense = periodExpense.add(expense);
    periodAdjustment = periodAdjustment.add(adjustment);

    savingsSeries.push({
      yearMonth: ymStr,
      incomeCents: income.cents,
      expenseCents: expense.cents,
      netSavingsCents: netSavings.cents,
      savingsRateRatio: netSavings.ratioTo(income),
      isClosed: monthBalances.isMonthClosed,
    });
  }

  const periodNetSavings = periodIncome.subtract(periodExpense);
  const periodSavingsRateRatio = periodIncome.isPositive()
    ? periodNetSavings.ratioTo(periodIncome)
    : null;

  return {
    netWorthSeries,
    savingsSeries,
    hasEstimatedValues,
    periodIncomeCents: periodIncome.cents,
    periodExpenseCents: periodExpense.cents,
    periodAdjustmentCents: periodAdjustment.cents,
    periodNetSavingsCents: periodNetSavings.cents,
    periodSavingsRateRatio,
  };
}
