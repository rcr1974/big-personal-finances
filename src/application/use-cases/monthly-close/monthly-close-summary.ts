import type { Account } from "@/domain/entities/Account";
import type { AppSettings } from "@/domain/entities/AppSettings";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import {
  AnomalyDetector,
  DEFAULT_ANOMALY_CONFIG,
  calculateNetVehicleFlowsInMonthCents,
  type VehicleAnomalyInput,
} from "@/domain/services/AnomalyDetector";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type { PreviewMonthlyCloseResponseDto } from "@/shared/contracts/monthly-close.contract";
import type { GetMonthlyFlowsResponseDto } from "@/shared/contracts/monthly-flows.contract";
import {
  groupValuationsByVehicle,
  isVehicleVisibleInMonth,
  resolvePreviousVehicleValueCents,
} from "./monthly-close-helpers";

export interface BuildMonthlyCloseSummaryParams {
  readonly accounts: readonly Account[];
  readonly existingFlowsUpToMonth: readonly MonthlyFlow[];
  readonly appliedFlowsUpToMonth: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly existingValuations: readonly Valuation[];
  readonly appliedValuations: readonly Valuation[];
  readonly transactionsUpToMonth: readonly CapitalTransaction[];
  readonly settings: AppSettings | null;
  readonly targetMonth: YearMonth;
}

interface MonthNetWorthSnapshot {
  readonly flows: GetMonthlyFlowsResponseDto;
  readonly liquidity: Money;
  readonly portfolio: Money;
  readonly netWorth: Money;
}

function computeMonthNetWorthSnapshot(params: {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly month: YearMonth;
}): MonthNetWorthSnapshot {
  const calculatedFlows = BalanceCalculator.calculateAllAccountsForMonth(
    params.accounts,
    params.flows,
    params.transactions,
    params.month,
  );
  const liquidity = Money.fromCents(calculatedFlows.totals.closingBalanceCents);
  const portfolio = Money.fromCents(
    PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
      params.vehicles,
      params.valuations,
      params.month,
    ),
  );
  return {
    flows: calculatedFlows,
    liquidity,
    portfolio,
    netWorth: liquidity.add(portfolio),
  };
}

function collectVehicleAnomalyInputs(params: {
  readonly vehicles: readonly Vehicle[];
  readonly existingValuations: readonly Valuation[];
  readonly appliedValuations: readonly Valuation[];
  readonly transactionsUpToMonth: readonly CapitalTransaction[];
  readonly targetMonth: YearMonth;
}): VehicleAnomalyInput[] {
  const {
    vehicles,
    existingValuations,
    appliedValuations,
    transactionsUpToMonth,
    targetMonth,
  } = params;
  const targetMonthStr = targetMonth.toString();
  const existingByVehicle = groupValuationsByVehicle(existingValuations);
  const appliedByVehicle = groupValuationsByVehicle(appliedValuations);
  const inputs: VehicleAnomalyInput[] = [];

  for (const vehicle of vehicles) {
    if (!isVehicleVisibleInMonth(vehicle, targetMonth)) {
      continue;
    }

    const previousValueCents = resolvePreviousVehicleValueCents(
      vehicle,
      existingByVehicle.get(vehicle.id) ?? [],
      targetMonth,
    );
    const netVehicleFlowsInMonthCents = calculateNetVehicleFlowsInMonthCents(
      vehicle.id,
      transactionsUpToMonth,
      targetMonthStr,
    );
    const proposedValueCents = PortfolioCalculator.resolveVehicleValueAtMonth(
      vehicle,
      appliedByVehicle.get(vehicle.id) ?? [],
      targetMonth,
    ).valueCents;

    inputs.push({
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      previousValueCents,
      netVehicleFlowsInMonthCents,
      proposedValueCents,
    });
  }

  return inputs;
}

export function buildMonthlyCloseSummary(
  params: BuildMonthlyCloseSummaryParams,
): PreviewMonthlyCloseResponseDto {
  const {
    accounts,
    existingFlowsUpToMonth,
    appliedFlowsUpToMonth,
    vehicles,
    existingValuations,
    appliedValuations,
    transactionsUpToMonth,
    settings,
    targetMonth,
  } = params;

  const before = computeMonthNetWorthSnapshot({
    accounts,
    flows: existingFlowsUpToMonth,
    vehicles,
    valuations: existingValuations,
    transactions: transactionsUpToMonth,
    month: targetMonth.previous(),
  });

  const after = computeMonthNetWorthSnapshot({
    accounts,
    flows: appliedFlowsUpToMonth,
    vehicles,
    valuations: appliedValuations,
    transactions: transactionsUpToMonth,
    month: targetMonth,
  });

  const netWorthDelta = after.netWorth.subtract(before.netWorth);
  const netWorthDeltaRatio = before.netWorth.isPositive()
    ? netWorthDelta.ratioTo(before.netWorth)
    : null;

  const anomalyConfig =
    settings !== null
      ? {
          enabled: settings.anomalyAlertsEnabled,
          thresholdPct: settings.anomalyThresholdPct,
        }
      : DEFAULT_ANOMALY_CONFIG;

  const anomalies = AnomalyDetector.detect({
    config: anomalyConfig,
    accounts: after.flows.rows.map((row) => ({
      accountId: row.accountId,
      accountName: row.accountName,
      openingBalanceCents: row.openingBalanceCents,
      closingBalanceCents: row.closingBalanceCents,
    })),
    vehicles: collectVehicleAnomalyInputs({
      vehicles,
      existingValuations,
      appliedValuations,
      transactionsUpToMonth,
      targetMonth,
    }),
  });

  return {
    yearMonth: targetMonth.toString(),
    before: {
      liquidityCents: before.liquidity.cents,
      portfolioCents: before.portfolio.cents,
      netWorthCents: before.netWorth.cents,
    },
    after: {
      liquidityCents: after.liquidity.cents,
      portfolioCents: after.portfolio.cents,
      netWorthCents: after.netWorth.cents,
    },
    netWorthDeltaCents: netWorthDelta.cents,
    netWorthDeltaRatio,
    monthlySavingsCents: after.flows.totals.netSavingsCents,
    savingsRateRatio: after.flows.totals.savingsRateRatio,
    anomalies,
  };
}
