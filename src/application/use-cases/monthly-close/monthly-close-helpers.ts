import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { ValidationError } from "@/domain/errors/DomainError";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { MonthlyClosePayload } from "@/shared/contracts/monthly-close.contract";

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
