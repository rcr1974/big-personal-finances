import type { Account } from "@/domain/entities/Account";
import type { AppSettings } from "@/domain/entities/AppSettings";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { ConflictError, ValidationError } from "@/domain/errors/DomainError";
import {
  AnomalyDetector,
  DEFAULT_ANOMALY_CONFIG,
  calculateNetVehicleFlowsInMonthCents,
  type VehicleAnomalyInput,
} from "@/domain/services/AnomalyDetector";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  MonthlyClosePayload,
  PreviewMonthlyCloseResponseDto,
} from "@/shared/contracts/monthly-close.contract";

export function isAccountVisibleInMonth(
  account: Account,
  targetMonth: YearMonth,
  hasActivityInTargetMonth: boolean,
): boolean {
  const startMonth = YearMonth.parse(account.startMonth);
  if (targetMonth.isBefore(startMonth)) {
    return false;
  }

  if (account.archivedAt === null) {
    return true;
  }

  const archivedMonth = YearMonth.fromIsoDate(account.archivedAt.slice(0, 10));
  if (!archivedMonth.isBefore(targetMonth)) {
    return true;
  }

  return hasActivityInTargetMonth;
}

export function findVisibleAccountsInMonth(
  accounts: readonly Account[],
  flowsUpToMonth: readonly MonthlyFlow[],
  transactionsUpToMonth: readonly CapitalTransaction[],
  targetMonth: YearMonth,
): Account[] {
  const targetMonthStr = targetMonth.toString();
  const accountsWithActivity = new Set<string>();

  for (const flow of flowsUpToMonth) {
    if (flow.yearMonth === targetMonthStr) {
      accountsWithActivity.add(flow.accountId);
    }
  }

  for (const tx of transactionsUpToMonth) {
    if (tx.yearMonth !== targetMonthStr) {
      continue;
    }
    if (tx.sourceAccountId !== null) {
      accountsWithActivity.add(tx.sourceAccountId);
    }
    if (tx.targetAccountId !== null) {
      accountsWithActivity.add(tx.targetAccountId);
    }
  }

  return accounts.filter((account) =>
    isAccountVisibleInMonth(
      account,
      targetMonth,
      accountsWithActivity.has(account.id),
    ),
  );
}

export function isVehicleVisibleInMonth(
  vehicle: Vehicle,
  targetMonth: YearMonth,
): boolean {
  const startMonth = YearMonth.parse(vehicle.startMonth);
  if (targetMonth.isBefore(startMonth)) {
    return false;
  }
  if (vehicle.archivedAt === null) {
    return true;
  }
  const archivedMonth = YearMonth.fromIsoDate(vehicle.archivedAt.slice(0, 10));
  return !archivedMonth.isBefore(targetMonth);
}

export function isVehicleArchivedAtOrBeforeMonth(
  vehicle: Vehicle,
  targetMonth: YearMonth,
): boolean {
  if (vehicle.archivedAt === null) {
    return false;
  }
  const archivedMonth = YearMonth.fromIsoDate(vehicle.archivedAt.slice(0, 10));
  return !targetMonth.isBefore(archivedMonth);
}

export function assertAccountAllowedForMonth(
  account: Account,
  targetMonth: YearMonth,
  beforeStartMessage: string,
): void {
  const targetMonthStr = targetMonth.toString();
  if (targetMonth.isBefore(YearMonth.parse(account.startMonth))) {
    throw new ValidationError(beforeStartMessage, {
      accountId: account.id,
      yearMonth: targetMonthStr,
      startMonth: account.startMonth,
    });
  }

  if (account.archivedAt !== null) {
    const archivedMonth = YearMonth.fromIsoDate(
      account.archivedAt.slice(0, 10),
    );
    if (targetMonth.isAfter(archivedMonth)) {
      throw new ConflictError(
        "La cuenta está archivada en un mes anterior; debe reactivarse antes de registrar flujos en meses posteriores.",
        {
          accountId: account.id,
          yearMonth: targetMonthStr,
          archivedAt: account.archivedAt,
        },
      );
    }
  }
}

export function assertVehicleAllowedForValuation(
  vehicle: Vehicle,
  targetMonth: YearMonth,
  beforeStartMessage: string,
): void {
  const targetMonthStr = targetMonth.toString();
  if (vehicle.archivedAt !== null) {
    throw new ConflictError(
      "El vehículo está archivado; debe reactivarse antes de registrar o editar valoraciones.",
      {
        vehicleId: vehicle.id,
        yearMonth: targetMonthStr,
        archivedAt: vehicle.archivedAt,
      },
    );
  }

  if (targetMonth.isBefore(YearMonth.parse(vehicle.startMonth))) {
    throw new ValidationError(beforeStartMessage, {
      vehicleId: vehicle.id,
      yearMonth: targetMonthStr,
      startMonth: vehicle.startMonth,
    });
  }
}

export function findLatestPriorValuation(
  vehicleValuations: readonly Valuation[],
  targetMonthStr: string,
): Valuation | null {
  let latest: Valuation | null = null;
  for (const val of vehicleValuations) {
    if (val.yearMonth >= targetMonthStr) {
      continue;
    }
    if (latest === null || val.yearMonth > latest.yearMonth) {
      latest = val;
    }
  }
  return latest;
}

export function resolvePreviousVehicleValueCents(
  vehicle: Vehicle,
  vehicleValuations: readonly Valuation[],
  targetMonth: YearMonth,
): number {
  const startMonth = YearMonth.parse(vehicle.startMonth);
  if (!targetMonth.isAfter(startMonth)) {
    return vehicle.initialValueCents;
  }
  return PortfolioCalculator.resolveVehicleValueAtMonth(
    vehicle,
    vehicleValuations,
    targetMonth.previous(),
  ).valueCents;
}

export function assertNoDuplicatePayloadIds(
  payload: MonthlyClosePayload,
): void {
  const seenAccountIds = new Set<string>();
  for (const flow of payload.flows) {
    if (seenAccountIds.has(flow.accountId)) {
      throw new ValidationError(
        "El payload contiene cuentas duplicadas en flows.",
        { accountId: flow.accountId },
      );
    }
    seenAccountIds.add(flow.accountId);
  }

  const seenVehicleIds = new Set<string>();
  for (const valuation of payload.valuations) {
    if (seenVehicleIds.has(valuation.vehicleId)) {
      throw new ValidationError(
        "El payload contiene vehículos duplicados en valuations.",
        { vehicleId: valuation.vehicleId },
      );
    }
    seenVehicleIds.add(valuation.vehicleId);
  }
}

export function groupValuationsByVehicle(
  valuations: readonly Valuation[],
): Map<string, Valuation[]> {
  const map = new Map<string, Valuation[]>();
  for (const valuation of valuations) {
    const list = map.get(valuation.vehicleId);
    if (list !== undefined) {
      list.push(valuation);
    } else {
      map.set(valuation.vehicleId, [valuation]);
    }
  }
  return map;
}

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

  const targetMonthStr = targetMonth.toString();
  const prevMonth = targetMonth.previous();

  // Snapshot ANTES (mes inmediatamente anterior: targetMonth.previous())
  const beforeFlows = BalanceCalculator.calculateAllAccountsForMonth(
    accounts,
    existingFlowsUpToMonth,
    transactionsUpToMonth,
    prevMonth,
  );
  const beforeLiquidity = Money.fromCents(
    beforeFlows.totals.closingBalanceCents,
  );
  const beforePortfolio = Money.fromCents(
    PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
      vehicles,
      existingValuations,
      prevMonth,
    ),
  );
  const beforeNetWorth = beforeLiquidity.add(beforePortfolio);

  // Snapshot DESPUÉS (targetMonth con flujos y valoraciones aplicadas)
  const afterFlows = BalanceCalculator.calculateAllAccountsForMonth(
    accounts,
    appliedFlowsUpToMonth,
    transactionsUpToMonth,
    targetMonth,
  );
  const afterLiquidity = Money.fromCents(afterFlows.totals.closingBalanceCents);
  const afterPortfolio = Money.fromCents(
    PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
      vehicles,
      appliedValuations,
      targetMonth,
    ),
  );
  const afterNetWorth = afterLiquidity.add(afterPortfolio);

  const netWorthDelta = afterNetWorth.subtract(beforeNetWorth);
  const netWorthDeltaRatio = beforeNetWorth.isPositive()
    ? netWorthDelta.ratioTo(beforeNetWorth)
    : null;

  const anomalyConfig =
    settings !== null
      ? {
          enabled: settings.anomalyAlertsEnabled,
          thresholdPct: settings.anomalyThresholdPct,
        }
      : DEFAULT_ANOMALY_CONFIG;

  const existingValuationsByVehicle =
    groupValuationsByVehicle(existingValuations);
  const appliedValuationsByVehicle =
    groupValuationsByVehicle(appliedValuations);

  const vehicleAnomalyInputs: VehicleAnomalyInput[] = [];
  for (const vehicle of vehicles) {
    if (!isVehicleVisibleInMonth(vehicle, targetMonth)) {
      continue;
    }
    const existingVehicleVals =
      existingValuationsByVehicle.get(vehicle.id) ?? [];
    const appliedVehicleVals = appliedValuationsByVehicle.get(vehicle.id) ?? [];

    const previousValueCents = resolvePreviousVehicleValueCents(
      vehicle,
      existingVehicleVals,
      targetMonth,
    );
    const netVehicleFlowsInMonthCents = calculateNetVehicleFlowsInMonthCents(
      vehicle.id,
      transactionsUpToMonth,
      targetMonthStr,
    );
    const proposedValueCents = PortfolioCalculator.resolveVehicleValueAtMonth(
      vehicle,
      appliedVehicleVals,
      targetMonth,
    ).valueCents;

    vehicleAnomalyInputs.push({
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      previousValueCents,
      netVehicleFlowsInMonthCents,
      proposedValueCents,
    });
  }

  const anomalies = AnomalyDetector.detect({
    config: anomalyConfig,
    accounts: afterFlows.rows.map((row) => ({
      accountId: row.accountId,
      accountName: row.accountName,
      openingBalanceCents: row.openingBalanceCents,
      closingBalanceCents: row.closingBalanceCents,
    })),
    vehicles: vehicleAnomalyInputs,
  });

  return {
    yearMonth: targetMonthStr,
    before: {
      liquidityCents: beforeLiquidity.cents,
      portfolioCents: beforePortfolio.cents,
      netWorthCents: beforeNetWorth.cents,
    },
    after: {
      liquidityCents: afterLiquidity.cents,
      portfolioCents: afterPortfolio.cents,
      netWorthCents: afterNetWorth.cents,
    },
    netWorthDeltaCents: netWorthDelta.cents,
    netWorthDeltaRatio,
    monthlySavingsCents: afterFlows.totals.netSavingsCents,
    savingsRateRatio: afterFlows.totals.savingsRateRatio,
    anomalies,
  };
}
