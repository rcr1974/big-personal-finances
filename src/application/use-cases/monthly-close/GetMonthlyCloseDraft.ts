import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { calculateNetVehicleFlowsInMonthCents } from "@/domain/services/AnomalyDetector";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { toTransactionDto } from "@/application/use-cases/transactions/transaction-dto.mapper";
import type {
  DraftVehicleValuationDto,
  GetMonthlyCloseDraftResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import {
  findLatestPriorValuation,
  findVisibleAccountsInMonth,
  groupValuationsByVehicle,
  isAccountVisibleInMonth,
  isVehicleVisibleInMonth,
  resolvePreviousVehicleValueCents,
} from "./monthly-close-helpers";

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function lastIsoDateOfMonth(ym: YearMonth): string {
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

function findLatestClosedMonth(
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

function resolveSuggestedMonth(
  latestClosed: YearMonth | null,
  clockMonth: YearMonth,
): YearMonth {
  if (latestClosed === null) {
    return clockMonth;
  }
  const candidate = latestClosed.next();
  return candidate.isAfter(clockMonth) ? clockMonth : candidate;
}

function resolveSkippedMonths(
  targetMonth: YearMonth,
  latestClosed: YearMonth | null,
  accounts: readonly Account[],
  vehicles: readonly Vehicle[],
  allFlows: readonly MonthlyFlow[],
  allValuations: readonly Valuation[],
  transactionsUpToMonth: readonly CapitalTransaction[],
): string[] {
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

  const explicitValuationKeys = new Set<string>();
  for (const valuation of allValuations) {
    explicitValuationKeys.add(`${valuation.vehicleId}:${valuation.yearMonth}`);
  }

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

export class GetMonthlyCloseDraftUseCase {
  private readonly accountRepository: Pick<AccountRepository, "findAll">;
  private readonly monthlyFlowRepository: Pick<
    MonthlyFlowRepository,
    "findAll"
  >;
  private readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  private readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth" | "findAllWithNames"
  >;
  private readonly clock: Clock;

  constructor(
    accountRepository: Pick<AccountRepository, "findAll">,
    monthlyFlowRepository: Pick<MonthlyFlowRepository, "findAll">,
    vehicleRepository: Pick<VehicleRepository, "findAll">,
    valuationRepository: Pick<ValuationRepository, "findAll">,
    transactionRepository: Pick<
      CapitalTransactionRepository,
      "findUpToMonth" | "findAllWithNames"
    >,
    clock: Clock,
  ) {
    this.accountRepository = accountRepository;
    this.monthlyFlowRepository = monthlyFlowRepository;
    this.vehicleRepository = vehicleRepository;
    this.valuationRepository = valuationRepository;
    this.transactionRepository = transactionRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    requestedYearMonth?: string,
  ): Promise<GetMonthlyCloseDraftResponseDto> {
    const clockMonth = this.clock.currentYearMonth();

    const [accounts, allFlows, vehicles, allValuations] = await Promise.all([
      this.accountRepository.findAll(userId, { includeArchived: true }),
      this.monthlyFlowRepository.findAll(userId),
      this.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.valuationRepository.findAll(userId),
    ]);

    const latestClosed = findLatestClosedMonth(accounts, allFlows);
    const targetMonth =
      requestedYearMonth !== undefined
        ? YearMonth.parse(requestedYearMonth)
        : resolveSuggestedMonth(latestClosed, clockMonth);
    const targetMonthStr = targetMonth.toString();

    const [transactionsUpToMonth, monthTransactionsWithNames] =
      await Promise.all([
        this.transactionRepository.findUpToMonth(userId, targetMonthStr),
        this.transactionRepository.findAllWithNames(userId, {
          fromDate: `${targetMonthStr}-01`,
          toDate: lastIsoDateOfMonth(targetMonth),
        }),
      ]);

    const skippedMonths = resolveSkippedMonths(
      targetMonth,
      latestClosed,
      accounts,
      vehicles,
      allFlows,
      allValuations,
      transactionsUpToMonth,
    );

    const flowsUpToTarget = allFlows.filter(
      (flow) => flow.yearMonth <= targetMonthStr,
    );
    const monthlyFlowsResult = BalanceCalculator.calculateAllAccountsForMonth(
      accounts,
      flowsUpToTarget,
      transactionsUpToMonth,
      targetMonth,
    );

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

    const vehicleValuations: DraftVehicleValuationDto[] = visibleVehicles.map(
      (vehicle) => {
        const vehicleVals = valuationsByVehicle.get(vehicle.id) ?? [];
        const previousValueCents = resolvePreviousVehicleValueCents(
          vehicle,
          vehicleVals,
          targetMonth,
        );
        const netVehicleFlowsInMonthCents =
          calculateNetVehicleFlowsInMonthCents(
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
      },
    );

    const transactions = monthTransactionsWithNames.map((item) =>
      toTransactionDto(item.transaction, item),
    );

    const isMonthClosed =
      monthlyFlowsResult.rows.length > 0
        ? monthlyFlowsResult.isMonthClosed
        : vehicleValuations.length > 0 &&
          vehicleValuations.every((valuation) => valuation.hasExplicitValuation);

    return {
      yearMonth: targetMonthStr,
      isMonthClosed,
      skippedMonths,
      transactions,
      accountFlows: monthlyFlowsResult.rows,
      vehicleValuations,
    };
  }
}
