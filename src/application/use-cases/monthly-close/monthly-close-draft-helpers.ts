import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { calculateNetVehicleFlowsInMonthCents } from "@/domain/services/AnomalyDetector";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { DraftVehicleValuationDto } from "@/shared/contracts/monthly-close.contract";
import {
  findLatestPriorValuation,
  findVisibleAccountsInMonth,
  groupValuationsByVehicle,
  isAccountVisibleInMonth,
  isVehicleVisibleInMonth,
  resolvePreviousVehicleValueCents,
} from "./monthly-close-helpers";

export interface ResolveSkippedMonthsParams {
  readonly targetMonth: YearMonth;
  readonly latestClosed: YearMonth | null;
  readonly accounts: readonly Account[];
  readonly vehicles: readonly Vehicle[];
  readonly allFlows: readonly MonthlyFlow[];
  readonly allValuations: readonly Valuation[];
  readonly transactionsUpToMonth: readonly CapitalTransaction[];
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function lastIsoDateOfMonth(ym: YearMonth): string {
  let day = 31;
  if (ym.month === 2) {
    day = isLeapYear(ym.year) ? 29 : 28;
  } else if (
    ym.month === 4 ||
    ym.month === 6 ||
    ym.month === 9 ||
    ym.month === 11
  ) {
    day = 30;
  }
  return `${ym.toString()}-${String(day).padStart(2, "0")}`;
}

export function findLatestClosedMonth(
  accounts: readonly Account[],
  flows: readonly MonthlyFlow[],
): YearMonth | null {
  const flowsByMonth = new Map<string, MonthlyFlow[]>();
  const closedKeys = new Set<string>();

  for (const flow of flows) {
    const list = flowsByMonth.get(flow.yearMonth);
    if (list !== undefined) {
      list.push(flow);
    } else {
      flowsByMonth.set(flow.yearMonth, [flow]);
    }
    if (flow.isClosed) {
      closedKeys.add(`${flow.accountId}:${flow.yearMonth}`);
    }
  }

  let latest: YearMonth | null = null;
  for (const [ymStr, monthFlows] of flowsByMonth.entries()) {
    if (!monthFlows.some((flow) => flow.isClosed)) {
      continue;
    }

    const ym = YearMonth.parse(ymStr);
    const flowAccountIds = new Set(monthFlows.map((flow) => flow.accountId));
    const visibleAccounts = accounts.filter((account) =>
      isAccountVisibleInMonth(account, ym, flowAccountIds.has(account.id)),
    );

    const isFullyClosed =
      visibleAccounts.length > 0 &&
      visibleAccounts.every((account) =>
        closedKeys.has(`${account.id}:${ymStr}`),
      );

    if (isFullyClosed && (latest === null || ym.isAfter(latest))) {
      latest = ym;
    }
  }

  return latest;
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

export function resolveSuggestedMonth(
  latestClosed: YearMonth | null,
  clockMonth: YearMonth,
): YearMonth {
  if (latestClosed === null) {
    return clockMonth;
  }
  const candidate = latestClosed.next();
  return candidate.isAfter(clockMonth) ? clockMonth : candidate;
}

export function resolveSkippedMonths(
  params: ResolveSkippedMonthsParams,
): string[] {
  const {
    targetMonth,
    latestClosed,
    accounts,
    vehicles,
    allFlows,
    allValuations,
    transactionsUpToMonth,
  } = params;

  const anchor =
    latestClosed !== null
      ? latestClosed.next()
      : findEarliestStartMonth(accounts, vehicles);

  if (anchor === null || !targetMonth.isAfter(anchor)) {
    return [];
  }

  const closedFlowKeys = new Set<string>();
  for (const flow of allFlows) {
    if (flow.isClosed) {
      closedFlowKeys.add(`${flow.accountId}:${flow.yearMonth}`);
    }
  }

  const explicitValuationKeys = new Set<string>(
    allValuations.map((val) => `${val.vehicleId}:${val.yearMonth}`),
  );

  const skipped: string[] = [];
  for (const month of anchor.rangeTo(targetMonth.previous())) {
    const ymStr = month.toString();
    const visibleAccounts = findVisibleAccountsInMonth(
      accounts,
      allFlows,
      transactionsUpToMonth,
      month,
    );

    if (visibleAccounts.length > 0) {
      const allAccountsClosed = visibleAccounts.every((account) =>
        closedFlowKeys.has(`${account.id}:${ymStr}`),
      );
      if (!allAccountsClosed) {
        skipped.push(ymStr);
      }
      continue;
    }

    const visibleVehicles = vehicles.filter((vehicle) =>
      isVehicleVisibleInMonth(vehicle, month),
    );
    if (visibleVehicles.length > 0) {
      const allVehiclesValued = visibleVehicles.every((vehicle) =>
        explicitValuationKeys.has(`${vehicle.id}:${ymStr}`),
      );
      if (!allVehiclesValued) {
        skipped.push(ymStr);
      }
    }
  }

  return skipped;
}

export function buildDraftVehicleValuations(params: {
  readonly vehicles: readonly Vehicle[];
  readonly allValuations: readonly Valuation[];
  readonly transactionsUpToMonth: readonly CapitalTransaction[];
  readonly targetMonth: YearMonth;
}): DraftVehicleValuationDto[] {
  const { vehicles, allValuations, transactionsUpToMonth, targetMonth } =
    params;
  const targetMonthStr = targetMonth.toString();
  const valuationsByVehicle = groupValuationsByVehicle(allValuations);

  const visibleVehicles = vehicles
    .filter((vehicle) => isVehicleVisibleInMonth(vehicle, targetMonth))
    .sort((a, b) => {
      const aArchived = a.archivedAt !== null ? 1 : 0;
      const bArchived = b.archivedAt !== null ? 1 : 0;
      if (aArchived !== bArchived) {
        return aArchived - bArchived;
      }
      const nameCmp = a.name.localeCompare(b.name, "es-ES");
      if (nameCmp !== 0) {
        return nameCmp;
      }
      return a.id.localeCompare(b.id);
    });

  return visibleVehicles.map((vehicle) => {
    const vehicleVals = valuationsByVehicle.get(vehicle.id) ?? [];
    const previousValueCents = resolvePreviousVehicleValueCents(
      vehicle,
      vehicleVals,
      targetMonth,
    );
    const netVehicleFlowsInMonthCents = calculateNetVehicleFlowsInMonthCents(
      vehicle.id,
      transactionsUpToMonth,
      targetMonthStr,
    );
    const explicitValuation = vehicleVals.find(
      (val) => val.yearMonth === targetMonthStr,
    );

    if (explicitValuation !== undefined) {
      return {
        vehicleId: vehicle.id,
        vehicleName: vehicle.name,
        isinOrTicker: vehicle.isinOrTicker,
        yahooTicker: vehicle.yahooTicker,
        institution: vehicle.institution,
        isArchived: vehicle.archivedAt !== null,
        previousValueCents,
        netVehicleFlowsInMonthCents,
        totalValueCents: explicitValuation.totalValueCents,
        hasExplicitValuation: true,
        infoUnits: explicitValuation.infoUnits,
        infoUnitPriceCents: explicitValuation.infoUnitPriceCents,
      };
    }

    const priorValuation = findLatestPriorValuation(
      vehicleVals,
      targetMonthStr,
    );
    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      isinOrTicker: vehicle.isinOrTicker,
      yahooTicker: vehicle.yahooTicker,
      institution: vehicle.institution,
      isArchived: vehicle.archivedAt !== null,
      previousValueCents,
      netVehicleFlowsInMonthCents,
      totalValueCents: previousValueCents,
      hasExplicitValuation: false,
      infoUnits: priorValuation?.infoUnits ?? vehicle.infoUnits,
      infoUnitPriceCents:
        priorValuation?.infoUnitPriceCents ?? vehicle.infoUnitPriceCents,
    };
  });
}
