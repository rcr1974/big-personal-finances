import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { MonthlyClosePayload } from "@/shared/contracts/monthly-close.contract";

export {
  buildMonthlyCloseSummary,
  type BuildMonthlyCloseSummaryParams,
} from "./monthly-close-summary";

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

export function validateMonthlyClosePayloadTargets(params: {
  readonly payload: MonthlyClosePayload;
  readonly accounts: readonly Account[];
  readonly vehicles: readonly Vehicle[];
  readonly targetMonth: YearMonth;
  readonly beforeStartFlowMessage: string;
  readonly beforeStartValuationMessage: string;
}): {
  readonly accountsById: Map<string, Account>;
  readonly vehiclesById: Map<string, Vehicle>;
} {
  const {
    payload,
    accounts,
    vehicles,
    targetMonth,
    beforeStartFlowMessage,
    beforeStartValuationMessage,
  } = params;

  const accountsById = new Map(accounts.map((acc) => [acc.id, acc]));
  for (const flowInput of payload.flows) {
    const account = accountsById.get(flowInput.accountId);
    if (account === undefined) {
      throw new NotFoundError("Cuenta no encontrada.", {
        accountId: flowInput.accountId,
      });
    }
    assertAccountAllowedForMonth(account, targetMonth, beforeStartFlowMessage);
  }

  const vehiclesById = new Map(vehicles.map((veh) => [veh.id, veh]));
  for (const valInput of payload.valuations) {
    const vehicle = vehiclesById.get(valInput.vehicleId);
    if (vehicle === undefined) {
      throw new NotFoundError("Vehículo no encontrado.", {
        vehicleId: valInput.vehicleId,
      });
    }
    assertVehicleAllowedForValuation(
      vehicle,
      targetMonth,
      beforeStartValuationMessage,
    );
  }

  return { accountsById, vehiclesById };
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

export function assertNotFutureMonth(
  targetMonth: YearMonth,
  currentMonth: YearMonth,
): void {
  if (targetMonth.isAfter(currentMonth)) {
    throw new ValidationError(
      "No se puede operar sobre un mes futuro en el cierre mensual.",
      {
        yearMonth: targetMonth.toString(),
        currentMonth: currentMonth.toString(),
      },
    );
  }
}

export function assertMonthNotAlreadyClosed(params: {
  readonly targetMonthStr: string;
  readonly flowsUpToMonth: readonly MonthlyFlow[];
  readonly allowReclose: boolean | undefined;
}): void {
  if (params.allowReclose === true) {
    return;
  }
  const hasClosedFlow = params.flowsUpToMonth.some(
    (flow) => flow.yearMonth === params.targetMonthStr && flow.isClosed,
  );
  if (hasClosedFlow) {
    throw new ConflictError(
      "El mes ya está cerrado. Confirma explícitamente el re-cierre si deseas actualizarlo.",
      { yearMonth: params.targetMonthStr },
    );
  }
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
