import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import type {
  PortfolioHistoryPointDto,
  VehicleHistoryPointDto,
} from "@/shared/contracts/portfolio.contract";
import {
  calculateGlobalNetContributedAtMonth,
  calculateVehicleNetContributedAtMonth,
  computeGainLossRatio,
  computeWindowStart,
  isVehicleActiveInMonth,
  resolveVehicleValueAtMonth,
} from "./portfolio-helpers";

export interface BuildPortfolioHistoryParams {
  readonly vehicles: readonly Vehicle[];
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly transactions: readonly CapitalTransaction[];
  readonly firstStartMonth: YearMonth | null;
  readonly asOfMonth: YearMonth;
  readonly range: ChartRange;
}

export interface BuildVehicleHistoryParams {
  readonly vehicle: Vehicle;
  readonly vehicleValuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
  readonly range: ChartRange;
}

export function buildPortfolioHistory(
  params: BuildPortfolioHistoryParams,
): PortfolioHistoryPointDto[] {
  const {
    vehicles,
    valuationsByVehicle,
    transactions,
    firstStartMonth,
    asOfMonth,
    range,
  } = params;

  if (firstStartMonth === null || asOfMonth.isBefore(firstStartMonth)) {
    return [];
  }

  const windowStart = computeWindowStart(asOfMonth, range, firstStartMonth);
  const portfolioHistory: PortfolioHistoryPointDto[] = [];

  for (const month of windowStart.rangeTo(asOfMonth)) {
    let monthValue = Money.zero();
    let monthIsEstimated = false;

    for (const vehicle of vehicles) {
      const resolved = resolveVehicleValueAtMonth(
        vehicle,
        valuationsByVehicle.get(vehicle.id) ?? [],
        month,
      );
      monthValue = monthValue.add(Money.fromCents(resolved.valueCents));
      if (isVehicleActiveInMonth(vehicle, month) && resolved.isEstimated) {
        monthIsEstimated = true;
      }
    }

    const monthNetContributed = calculateGlobalNetContributedAtMonth(
      vehicles,
      transactions,
      month,
    );
    const monthGainLoss = monthValue.subtract(monthNetContributed);

    portfolioHistory.push({
      yearMonth: month.toString(),
      totalValueCents: monthValue.cents,
      netContributedCents: monthNetContributed.cents,
      gainLossCents: monthGainLoss.cents,
      gainLossRatio: computeGainLossRatio(monthGainLoss, monthNetContributed),
      isEstimated: monthIsEstimated,
    });
  }

  return portfolioHistory;
}

export function buildVehicleHistory(
  params: BuildVehicleHistoryParams,
): VehicleHistoryPointDto[] {
  const { vehicle, vehicleValuations, transactions, asOfMonth, range } = params;
  const startMonth = YearMonth.parse(vehicle.startMonth);

  if (asOfMonth.isBefore(startMonth)) {
    return [];
  }

  const windowStart = computeWindowStart(asOfMonth, range, startMonth);
  let previousValue: Money | null = windowStart.isAfter(startMonth)
    ? Money.fromCents(
        resolveVehicleValueAtMonth(
          vehicle,
          vehicleValuations,
          windowStart.previous(),
        ).valueCents,
      )
    : null;

  const vehicleHistory: VehicleHistoryPointDto[] = [];

  for (const month of windowStart.rangeTo(asOfMonth)) {
    const resolved = resolveVehicleValueAtMonth(
      vehicle,
      vehicleValuations,
      month,
    );
    const totalValue = Money.fromCents(resolved.valueCents);
    const netContributed = calculateVehicleNetContributedAtMonth(
      vehicle,
      transactions,
      month,
    );
    const gainLoss = totalValue.subtract(netContributed);

    vehicleHistory.push({
      yearMonth: month.toString(),
      totalValueCents: totalValue.cents,
      netContributedCents: netContributed.cents,
      gainLossCents: gainLoss.cents,
      gainLossRatio: computeGainLossRatio(gainLoss, netContributed),
      monthlyChangeCents:
        previousValue === null
          ? null
          : totalValue.subtract(previousValue).cents,
      isEstimated: resolved.isEstimated,
    });

    previousValue = totalValue;
  }

  return vehicleHistory;
}
