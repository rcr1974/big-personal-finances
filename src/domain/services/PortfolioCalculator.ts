import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import type {
  GetPortfolioOverviewResponseDto,
  PortfolioPositionDto,
  ValuationDto,
  VehicleHistoryPointDto,
} from "@/shared/contracts/portfolio.contract";
import {
  buildVehicleDto,
  calculateGlobalNetContributedAtMonth,
  calculateVehicleNetContributedAtMonth,
  computeGainLossRatio,
  deriveVehicleHasHistory,
  groupValuationsByVehicle,
  isVehicleActiveInMonth,
  mapValuationsToDtos,
  resolveVehicleValueAtMonth,
  sortPortfolioPositions,
  type ResolvedVehicleValue,
} from "./portfolio/portfolio-helpers";
import {
  buildPortfolioHistory,
  buildVehicleHistory,
} from "./portfolio/portfolio-history";

export type { ResolvedVehicleValue };

export interface CalculateVehiclePositionParams {
  readonly vehicle: Vehicle;
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
  readonly totalPortfolioValueCents: number | null;
  readonly hasHistory?: boolean | undefined;
}

export interface CalculatePortfolioOverviewParams {
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
  readonly range: ChartRange;
  readonly includeArchived: boolean;
  readonly historyVehicleIds?: ReadonlySet<string> | undefined;
}

export interface CalculateVehicleDetailParams {
  readonly vehicle: Vehicle;
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
  readonly range: ChartRange;
  readonly totalPortfolioValueCents?: number | undefined;
  readonly hasHistory?: boolean | undefined;
}

export interface VehicleDetailCalculationResult {
  readonly position: PortfolioPositionDto;
  readonly vehicleHistory: VehicleHistoryPointDto[];
  readonly valuations: ValuationDto[];
}

function summarizePortfolioAtAsOf(
  vehicles: readonly Vehicle[],
  valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>,
  asOfMonth: YearMonth,
): {
  readonly firstStartMonth: YearMonth | null;
  readonly totalValueAtAsOf: Money;
  readonly hasEstimatedPositions: boolean;
} {
  let firstStartMonth: YearMonth | null = null;
  let totalValueAtAsOf = Money.zero();
  let hasEstimatedPositions = false;

  for (const vehicle of vehicles) {
    const startMonth = YearMonth.parse(vehicle.startMonth);
    if (firstStartMonth === null || startMonth.isBefore(firstStartMonth)) {
      firstStartMonth = startMonth;
    }

    const resolved = resolveVehicleValueAtMonth(
      vehicle,
      valuationsByVehicle.get(vehicle.id) ?? [],
      asOfMonth,
    );
    totalValueAtAsOf = totalValueAtAsOf.add(
      Money.fromCents(resolved.valueCents),
    );

    if (isVehicleActiveInMonth(vehicle, asOfMonth) && resolved.isEstimated) {
      hasEstimatedPositions = true;
    }
  }

  return { firstStartMonth, totalValueAtAsOf, hasEstimatedPositions };
}

export class PortfolioCalculator {
  static resolveVehicleValueAtMonth(
    vehicle: Vehicle,
    valuations: readonly Valuation[],
    targetMonth: YearMonth,
  ): ResolvedVehicleValue {
    return resolveVehicleValueAtMonth(vehicle, valuations, targetMonth);
  }

  static calculatePortfolioTotalValueAtMonth(
    vehicles: readonly Vehicle[],
    valuations: readonly Valuation[],
    targetMonth: YearMonth,
  ): number {
    const valuationsByVehicle = groupValuationsByVehicle(valuations);
    let total = Money.zero();
    for (const vehicle of vehicles) {
      const resolved = resolveVehicleValueAtMonth(
        vehicle,
        valuationsByVehicle.get(vehicle.id) ?? [],
        targetMonth,
      );
      total = total.add(Money.fromCents(resolved.valueCents));
    }
    return total.cents;
  }

  static calculateVehiclePosition(
    params: CalculateVehiclePositionParams,
  ): PortfolioPositionDto {
    const {
      vehicle,
      valuations,
      transactions,
      asOfMonth,
      totalPortfolioValueCents,
    } = params;
    const resolved = resolveVehicleValueAtMonth(vehicle, valuations, asOfMonth);
    const currentValue = Money.fromCents(resolved.valueCents);
    const netContributed = calculateVehicleNetContributedAtMonth(
      vehicle,
      transactions,
      asOfMonth,
    );
    const gainLoss = currentValue.subtract(netContributed);
    const weightRatio =
      totalPortfolioValueCents === null
        ? null
        : currentValue.ratioTo(Money.fromCents(totalPortfolioValueCents));
    const hasHistory =
      params.hasHistory ??
      deriveVehicleHasHistory(vehicle.id, valuations, transactions);

    return {
      vehicle: buildVehicleDto(vehicle, currentValue.cents, hasHistory),
      currentValueCents: currentValue.cents,
      netContributedCents: netContributed.cents,
      gainLossCents: gainLoss.cents,
      gainLossRatio: computeGainLossRatio(gainLoss, netContributed),
      weightRatio,
      isEstimated: resolved.isEstimated,
      lastValuationMonth: resolved.lastValuationMonth,
    };
  }

  static calculatePortfolioOverview(
    params: CalculatePortfolioOverviewParams,
  ): GetPortfolioOverviewResponseDto {
    const {
      vehicles,
      valuations,
      transactions,
      asOfMonth,
      range,
      includeArchived,
      historyVehicleIds,
    } = params;
    const asOfMonthStr = asOfMonth.toString();

    if (vehicles.length === 0) {
      return {
        asOfMonth: asOfMonthStr,
        range,
        kpis: {
          totalValueCents: 0,
          netContributedCents: 0,
          gainLossCents: 0,
          gainLossRatio: null,
          hasEstimatedPositions: false,
        },
        positions: [],
        portfolioHistory: [],
      };
    }

    const valuationsByVehicle = groupValuationsByVehicle(valuations);
    const { firstStartMonth, totalValueAtAsOf, hasEstimatedPositions } =
      summarizePortfolioAtAsOf(vehicles, valuationsByVehicle, asOfMonth);

    const globalNetContributedAtAsOf = calculateGlobalNetContributedAtMonth(
      vehicles,
      transactions,
      asOfMonth,
    );
    const globalGainLossAtAsOf = totalValueAtAsOf.subtract(
      globalNetContributedAtAsOf,
    );

    const visibleVehicles = includeArchived
      ? vehicles
      : vehicles.filter((v) => v.archivedAt === null);

    const positions = sortPortfolioPositions(
      visibleVehicles.map((vehicle) => {
        const vehicleValuations = valuationsByVehicle.get(vehicle.id) ?? [];
        const hasHistory =
          historyVehicleIds !== undefined
            ? historyVehicleIds.has(vehicle.id)
            : deriveVehicleHasHistory(
                vehicle.id,
                vehicleValuations,
                transactions,
              );

        return PortfolioCalculator.calculateVehiclePosition({
          vehicle,
          valuations: vehicleValuations,
          transactions,
          asOfMonth,
          totalPortfolioValueCents: totalValueAtAsOf.cents,
          hasHistory,
        });
      }),
    );

    const portfolioHistory = buildPortfolioHistory({
      vehicles,
      valuationsByVehicle,
      transactions,
      firstStartMonth,
      asOfMonth,
      range,
    });

    return {
      asOfMonth: asOfMonthStr,
      range,
      kpis: {
        totalValueCents: totalValueAtAsOf.cents,
        netContributedCents: globalNetContributedAtAsOf.cents,
        gainLossCents: globalGainLossAtAsOf.cents,
        gainLossRatio: computeGainLossRatio(
          globalGainLossAtAsOf,
          globalNetContributedAtAsOf,
        ),
        hasEstimatedPositions,
      },
      positions,
      portfolioHistory,
    };
  }

  static calculateVehicleDetail(
    params: CalculateVehicleDetailParams,
  ): VehicleDetailCalculationResult {
    const {
      vehicle,
      valuations,
      transactions,
      asOfMonth,
      range,
      totalPortfolioValueCents,
      hasHistory,
    } = params;
    const vehicleValuations = valuations.filter(
      (val) => val.vehicleId === vehicle.id,
    );

    const position = PortfolioCalculator.calculateVehiclePosition({
      vehicle,
      valuations: vehicleValuations,
      transactions,
      asOfMonth,
      totalPortfolioValueCents: totalPortfolioValueCents ?? null,
      hasHistory,
    });

    const vehicleHistory = buildVehicleHistory({
      vehicle,
      vehicleValuations,
      transactions,
      asOfMonth,
      range,
    });

    return {
      position,
      vehicleHistory,
      valuations: mapValuationsToDtos(vehicle.id, vehicleValuations),
    };
  }
}
