import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import type {
  GetPortfolioOverviewResponseDto,
  PortfolioHistoryPointDto,
  PortfolioPositionDto,
  ValuationDto,
  VehicleHistoryPointDto,
} from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";

export interface ResolvedVehicleValue {
  readonly valueCents: number;
  readonly isEstimated: boolean;
  readonly lastValuationMonth: string | null;
}

export interface CalculateVehiclePositionOptions {
  readonly hasHistory?: boolean | undefined;
}

export interface CalculatePortfolioOverviewOptions {
  readonly historyVehicleIds?: ReadonlySet<string> | undefined;
}

export interface CalculateVehicleDetailOptions {
  readonly totalPortfolioValueCents?: number | undefined;
  readonly hasHistory?: boolean | undefined;
}

export interface VehicleDetailCalculationResult {
  readonly position: PortfolioPositionDto;
  readonly vehicleHistory: VehicleHistoryPointDto[];
  readonly valuations: ValuationDto[];
}

function subtractMonthsClamped(
  end: YearMonth,
  monthsBack: number,
  floor: YearMonth,
): YearMonth {
  let current = end;
  for (let i = 0; i < monthsBack; i += 1) {
    if (!current.isAfter(floor)) {
      return floor;
    }
    current = current.previous();
  }
  return current.isBefore(floor) ? floor : current;
}

function computeWindowStart(
  asOfMonth: YearMonth,
  range: ChartRange,
  firstMonth: YearMonth,
): YearMonth {
  switch (range) {
    case "6m":
      return subtractMonthsClamped(asOfMonth, 5, firstMonth);
    case "1y":
      return subtractMonthsClamped(asOfMonth, 11, firstMonth);
    case "all":
      return firstMonth;
  }
}

function isVehicleActiveInMonth(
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

function computeGainLossRatio(
  gainLoss: Money,
  netContributed: Money,
): number | null {
  if (!netContributed.isPositive()) {
    return null;
  }
  return gainLoss.ratioTo(netContributed);
}

function buildVehicleDto(
  vehicle: Vehicle,
  currentValueCents: number,
  hasHistory: boolean,
): VehicleDto {
  return {
    id: vehicle.id,
    name: vehicle.name,
    isinOrTicker: vehicle.isinOrTicker,
    yahooTicker: vehicle.yahooTicker,
    type: vehicle.type,
    institution: vehicle.institution,
    initialValueCents: vehicle.initialValueCents,
    currentValueCents,
    startMonth: vehicle.startMonth,
    infoUnits: vehicle.infoUnits,
    infoUnitPriceCents: vehicle.infoUnitPriceCents,
    infoUpdatedAt: vehicle.infoUpdatedAt,
    bucketKey: vehicle.bucketKey,
    kidRiskLevel: vehicle.kidRiskLevel,
    hasHistory,
    archivedAt: vehicle.archivedAt,
    createdAt: vehicle.createdAt,
    updatedAt: vehicle.updatedAt,
  };
}

function calculateVehicleNetContributedAtMonth(
  vehicle: Vehicle,
  transactions: readonly CapitalTransaction[],
  targetMonth: YearMonth,
): Money {
  const startMonth = YearMonth.parse(vehicle.startMonth);
  if (targetMonth.isBefore(startMonth)) {
    return Money.zero();
  }

  const targetMonthStr = targetMonth.toString();
  let net = Money.fromCents(vehicle.initialValueCents);

  for (const tx of transactions) {
    if (tx.yearMonth > targetMonthStr) {
      continue;
    }
    const amount = Money.fromCents(tx.amountCents);
    if (
      (tx.type === "buy" || tx.type === "switch") &&
      tx.targetVehicleId === vehicle.id
    ) {
      net = net.add(amount);
    }
    if (
      (tx.type === "sell" || tx.type === "switch") &&
      tx.sourceVehicleId === vehicle.id
    ) {
      net = net.subtract(amount);
    }
  }

  return net;
}

function calculateGlobalNetContributedAtMonth(
  vehicles: readonly Vehicle[],
  transactions: readonly CapitalTransaction[],
  targetMonth: YearMonth,
): Money {
  const targetMonthStr = targetMonth.toString();
  let net = Money.zero();

  for (const vehicle of vehicles) {
    const startMonth = YearMonth.parse(vehicle.startMonth);
    if (!targetMonth.isBefore(startMonth)) {
      net = net.add(Money.fromCents(vehicle.initialValueCents));
    }
  }

  for (const tx of transactions) {
    if (tx.yearMonth > targetMonthStr) {
      continue;
    }
    if (tx.type === "buy") {
      net = net.add(Money.fromCents(tx.amountCents));
    } else if (tx.type === "sell") {
      net = net.subtract(Money.fromCents(tx.amountCents));
    }
  }

  return net;
}

function deriveVehicleHasHistory(
  vehicleId: string,
  valuations: readonly Valuation[],
  transactions: readonly CapitalTransaction[],
): boolean {
  for (const val of valuations) {
    if (val.vehicleId === vehicleId) {
      return true;
    }
  }
  for (const tx of transactions) {
    if (tx.sourceVehicleId === vehicleId || tx.targetVehicleId === vehicleId) {
      return true;
    }
  }
  return false;
}

function mapValuationsToDtos(
  vehicleId: string,
  valuations: readonly Valuation[],
): ValuationDto[] {
  const sortedAsc = valuations
    .filter((val) => val.vehicleId === vehicleId)
    .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));

  const dtosAsc: ValuationDto[] = [];
  let previousMoney: Money | null = null;

  for (const val of sortedAsc) {
    const currentMoney = Money.fromCents(val.totalValueCents);
    let monthlyChangeCents: number | null = null;
    let monthlyChangeRatio: number | null = null;

    if (previousMoney !== null) {
      const diff = currentMoney.subtract(previousMoney);
      monthlyChangeCents = diff.cents;
      monthlyChangeRatio = diff.ratioTo(previousMoney);
    }

    dtosAsc.push({
      id: val.id,
      vehicleId: val.vehicleId,
      yearMonth: val.yearMonth,
      totalValueCents: val.totalValueCents,
      infoUnits: val.infoUnits,
      infoUnitPriceCents: val.infoUnitPriceCents,
      monthlyChangeCents,
      monthlyChangeRatio,
      updatedAt: val.updatedAt,
    });

    previousMoney = currentMoney;
  }

  return dtosAsc.reverse();
}

export class PortfolioCalculator {
  static resolveVehicleValueAtMonth(
    vehicle: Vehicle,
    valuations: readonly Valuation[],
    targetMonth: YearMonth,
  ): ResolvedVehicleValue {
    const startMonth = YearMonth.parse(vehicle.startMonth);
    if (targetMonth.isBefore(startMonth)) {
      return {
        valueCents: 0,
        isEstimated: false,
        lastValuationMonth: null,
      };
    }

    const targetMonthStr = targetMonth.toString();
    let latestValuation: Valuation | null = null;

    for (const val of valuations) {
      if (val.vehicleId !== vehicle.id) {
        continue;
      }
      if (val.yearMonth > targetMonthStr) {
        continue;
      }
      if (
        latestValuation === null ||
        val.yearMonth > latestValuation.yearMonth
      ) {
        latestValuation = val;
      }
    }

    if (latestValuation === null) {
      return {
        valueCents: vehicle.initialValueCents,
        isEstimated: true,
        lastValuationMonth: null,
      };
    }

    return {
      valueCents: latestValuation.totalValueCents,
      isEstimated: latestValuation.yearMonth !== targetMonthStr,
      lastValuationMonth: latestValuation.yearMonth,
    };
  }

  static calculatePortfolioTotalValueAtMonth(
    vehicles: readonly Vehicle[],
    valuations: readonly Valuation[],
    targetMonth: YearMonth,
  ): number {
    const valuationsByVehicle = new Map<string, Valuation[]>();
    for (const val of valuations) {
      const list = valuationsByVehicle.get(val.vehicleId);
      if (list !== undefined) {
        list.push(val);
      } else {
        valuationsByVehicle.set(val.vehicleId, [val]);
      }
    }

    let total = Money.zero();
    for (const vehicle of vehicles) {
      const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
        vehicle,
        valuationsByVehicle.get(vehicle.id) ?? [],
        targetMonth,
      );
      total = total.add(Money.fromCents(resolved.valueCents));
    }

    return total.cents;
  }

  static calculateVehiclePosition(
    vehicle: Vehicle,
    valuations: readonly Valuation[],
    transactions: readonly CapitalTransaction[],
    asOfMonth: YearMonth,
    totalPortfolioValueCents: number | null,
    options: CalculateVehiclePositionOptions = {},
  ): PortfolioPositionDto {
    const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
      vehicle,
      valuations,
      asOfMonth,
    );
    const currentValue = Money.fromCents(resolved.valueCents);
    const netContributed = calculateVehicleNetContributedAtMonth(
      vehicle,
      transactions,
      asOfMonth,
    );
    const gainLoss = currentValue.subtract(netContributed);
    const gainLossRatio = computeGainLossRatio(gainLoss, netContributed);

    const weightRatio =
      totalPortfolioValueCents === null
        ? null
        : currentValue.ratioTo(Money.fromCents(totalPortfolioValueCents));

    const hasHistory =
      options.hasHistory ??
      deriveVehicleHasHistory(vehicle.id, valuations, transactions);

    return {
      vehicle: buildVehicleDto(vehicle, currentValue.cents, hasHistory),
      currentValueCents: currentValue.cents,
      netContributedCents: netContributed.cents,
      gainLossCents: gainLoss.cents,
      gainLossRatio,
      weightRatio,
      isEstimated: resolved.isEstimated,
      lastValuationMonth: resolved.lastValuationMonth,
    };
  }

  static calculatePortfolioOverview(
    vehicles: readonly Vehicle[],
    valuations: readonly Valuation[],
    transactions: readonly CapitalTransaction[],
    asOfMonth: YearMonth,
    range: ChartRange,
    includeArchived: boolean,
    options: CalculatePortfolioOverviewOptions = {},
  ): GetPortfolioOverviewResponseDto {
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

    const valuationsByVehicle = new Map<string, Valuation[]>();
    for (const val of valuations) {
      const list = valuationsByVehicle.get(val.vehicleId);
      if (list !== undefined) {
        list.push(val);
      } else {
        valuationsByVehicle.set(val.vehicleId, [val]);
      }
    }

    let firstStartMonth: YearMonth | null = null;
    let totalValueAtAsOf = Money.zero();
    let hasEstimatedPositions = false;

    for (const vehicle of vehicles) {
      const startMonth = YearMonth.parse(vehicle.startMonth);
      if (firstStartMonth === null || startMonth.isBefore(firstStartMonth)) {
        firstStartMonth = startMonth;
      }

      const vehicleValuations = valuationsByVehicle.get(vehicle.id) ?? [];
      const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
        vehicle,
        vehicleValuations,
        asOfMonth,
      );
      totalValueAtAsOf = totalValueAtAsOf.add(
        Money.fromCents(resolved.valueCents),
      );

      if (isVehicleActiveInMonth(vehicle, asOfMonth) && resolved.isEstimated) {
        hasEstimatedPositions = true;
      }
    }

    const globalNetContributedAtAsOf = calculateGlobalNetContributedAtMonth(
      vehicles,
      transactions,
      asOfMonth,
    );
    const globalGainLossAtAsOf = totalValueAtAsOf.subtract(
      globalNetContributedAtAsOf,
    );
    const globalGainLossRatioAtAsOf = computeGainLossRatio(
      globalGainLossAtAsOf,
      globalNetContributedAtAsOf,
    );

    const visibleVehicles = includeArchived
      ? vehicles
      : vehicles.filter((v) => v.archivedAt === null);

    const positions = visibleVehicles
      .map((vehicle) => {
        const vehicleValuations = valuationsByVehicle.get(vehicle.id) ?? [];
        const hasHistory =
          options.historyVehicleIds !== undefined
            ? options.historyVehicleIds.has(vehicle.id)
            : deriveVehicleHasHistory(vehicle.id, vehicleValuations, transactions);

        return PortfolioCalculator.calculateVehiclePosition(
          vehicle,
          vehicleValuations,
          transactions,
          asOfMonth,
          totalValueAtAsOf.cents,
          { hasHistory },
        );
      })
      .sort((a, b) => {
        const aArchived = a.vehicle.archivedAt !== null ? 1 : 0;
        const bArchived = b.vehicle.archivedAt !== null ? 1 : 0;
        if (aArchived !== bArchived) {
          return aArchived - bArchived;
        }
        if (a.currentValueCents !== b.currentValueCents) {
          return b.currentValueCents - a.currentValueCents;
        }
        const nameCmp = a.vehicle.name.localeCompare(b.vehicle.name, "es-ES");
        if (nameCmp !== 0) {
          return nameCmp;
        }
        return a.vehicle.id.localeCompare(b.vehicle.id);
      });

    const portfolioHistory: PortfolioHistoryPointDto[] = [];
    if (firstStartMonth !== null && !asOfMonth.isBefore(firstStartMonth)) {
      const windowStart = computeWindowStart(asOfMonth, range, firstStartMonth);
      const months = windowStart.rangeTo(asOfMonth);

      for (const month of months) {
        let monthValue = Money.zero();
        let monthIsEstimated = false;

        for (const vehicle of vehicles) {
          const vehicleValuations = valuationsByVehicle.get(vehicle.id) ?? [];
          const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
            vehicle,
            vehicleValuations,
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
        const monthGainLossRatio = computeGainLossRatio(
          monthGainLoss,
          monthNetContributed,
        );

        portfolioHistory.push({
          yearMonth: month.toString(),
          totalValueCents: monthValue.cents,
          netContributedCents: monthNetContributed.cents,
          gainLossCents: monthGainLoss.cents,
          gainLossRatio: monthGainLossRatio,
          isEstimated: monthIsEstimated,
        });
      }
    }

    return {
      asOfMonth: asOfMonthStr,
      range,
      kpis: {
        totalValueCents: totalValueAtAsOf.cents,
        netContributedCents: globalNetContributedAtAsOf.cents,
        gainLossCents: globalGainLossAtAsOf.cents,
        gainLossRatio: globalGainLossRatioAtAsOf,
        hasEstimatedPositions,
      },
      positions,
      portfolioHistory,
    };
  }

  static calculateVehicleDetail(
    vehicle: Vehicle,
    valuations: readonly Valuation[],
    transactions: readonly CapitalTransaction[],
    asOfMonth: YearMonth,
    range: ChartRange,
    options: CalculateVehicleDetailOptions = {},
  ): VehicleDetailCalculationResult {
    const vehicleValuations = valuations.filter(
      (val) => val.vehicleId === vehicle.id,
    );

    const position = PortfolioCalculator.calculateVehiclePosition(
      vehicle,
      vehicleValuations,
      transactions,
      asOfMonth,
      options.totalPortfolioValueCents ?? null,
      { hasHistory: options.hasHistory },
    );

    const startMonth = YearMonth.parse(vehicle.startMonth);
    const vehicleHistory: VehicleHistoryPointDto[] = [];

    if (!asOfMonth.isBefore(startMonth)) {
      const windowStart = computeWindowStart(asOfMonth, range, startMonth);
      let previousValue: Money | null = windowStart.isAfter(startMonth)
        ? Money.fromCents(
            PortfolioCalculator.resolveVehicleValueAtMonth(
              vehicle,
              vehicleValuations,
              windowStart.previous(),
            ).valueCents,
          )
        : null;

      const months = windowStart.rangeTo(asOfMonth);
      for (const month of months) {
        const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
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
        const gainLossRatio = computeGainLossRatio(gainLoss, netContributed);
        const monthlyChangeCents =
          previousValue === null
            ? null
            : totalValue.subtract(previousValue).cents;

        vehicleHistory.push({
          yearMonth: month.toString(),
          totalValueCents: totalValue.cents,
          netContributedCents: netContributed.cents,
          gainLossCents: gainLoss.cents,
          gainLossRatio,
          monthlyChangeCents,
          isEstimated: resolved.isEstimated,
        });

        previousValue = totalValue;
      }
    }

    const valuationDtos = mapValuationsToDtos(vehicle.id, vehicleValuations);

    return {
      position,
      vehicleHistory,
      valuations: valuationDtos,
    };
  }
}
