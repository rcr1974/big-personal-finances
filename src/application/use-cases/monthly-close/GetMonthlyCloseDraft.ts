import { toTransactionDto } from "@/application/use-cases/transactions/transaction-dto.mapper";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { GetMonthlyCloseDraftResponseDto } from "@/shared/contracts/monthly-close.contract";
import {
  buildDraftVehicleValuations,
  findLatestClosedMonth,
  lastIsoDateOfMonth,
  resolveSkippedMonths,
  resolveSuggestedMonth,
} from "./monthly-close-draft-helpers";

export interface GetMonthlyCloseDraftDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findAll">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth" | "findAllWithNames"
  >;
  readonly clock: Clock;
}

export class GetMonthlyCloseDraftUseCase {
  private readonly deps: GetMonthlyCloseDraftDeps;

  constructor(deps: GetMonthlyCloseDraftDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    requestedYearMonth?: string,
  ): Promise<GetMonthlyCloseDraftResponseDto> {
    const clockMonth = this.deps.clock.currentYearMonth();

    const [accounts, allFlows, vehicles, allValuations] = await Promise.all([
      this.deps.accountRepository.findAll(userId, { includeArchived: true }),
      this.deps.monthlyFlowRepository.findAll(userId),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.deps.valuationRepository.findAll(userId),
    ]);

    const latestClosed = findLatestClosedMonth(accounts, allFlows);
    const targetMonth =
      requestedYearMonth !== undefined
        ? YearMonth.parse(requestedYearMonth)
        : resolveSuggestedMonth(latestClosed, clockMonth);
    const targetMonthStr = targetMonth.toString();

    const [transactionsUpToMonth, monthTransactionsWithNames] =
      await Promise.all([
        this.deps.transactionRepository.findUpToMonth(userId, targetMonthStr),
        this.deps.transactionRepository.findAllWithNames(userId, {
          fromDate: `${targetMonthStr}-01`,
          toDate: lastIsoDateOfMonth(targetMonth),
        }),
      ]);

    const skippedMonths = resolveSkippedMonths({
      targetMonth,
      latestClosed,
      accounts,
      vehicles,
      allFlows,
      allValuations,
      transactionsUpToMonth,
    });

    const flowsUpToTarget = allFlows.filter(
      (flow) => flow.yearMonth <= targetMonthStr,
    );
    const monthlyFlowsResult = BalanceCalculator.calculateAllAccountsForMonth(
      accounts,
      flowsUpToTarget,
      transactionsUpToMonth,
      targetMonth,
    );

    const vehicleValuations = buildDraftVehicleValuations({
      vehicles,
      allValuations,
      transactionsUpToMonth,
      targetMonth,
    });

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
