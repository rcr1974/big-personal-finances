import type {
  AccountRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
} from "@/domain/ports/repositories";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { GetMonthlyFlowsResponseDto } from "@/shared/contracts/monthly-flows.contract";

export class GetMonthlyFlowsUseCase {
  private readonly accountRepository: Pick<AccountRepository, "findAll">;
  private readonly monthlyFlowRepository: Pick<
    MonthlyFlowRepository,
    "findUpToMonth"
  >;
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;

  constructor(
    accountRepository: Pick<AccountRepository, "findAll">,
    monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">,
    transactionRepository: Pick<CapitalTransactionRepository, "findUpToMonth">,
  ) {
    this.accountRepository = accountRepository;
    this.monthlyFlowRepository = monthlyFlowRepository;
    this.transactionRepository = transactionRepository;
  }

  async execute(
    userId: string,
    yearMonth: string,
  ): Promise<GetMonthlyFlowsResponseDto> {
    const targetMonth = YearMonth.parse(yearMonth);
    const targetMonthStr = targetMonth.toString();

    const [accounts, flows, transactions] = await Promise.all([
      this.accountRepository.findAll(userId, { includeArchived: true }),
      this.monthlyFlowRepository.findUpToMonth(userId, targetMonthStr),
      this.transactionRepository.findUpToMonth(userId, targetMonthStr),
    ]);

    return BalanceCalculator.calculateAllAccountsForMonth(
      accounts,
      flows,
      transactions,
      targetMonth,
    );
  }
}
