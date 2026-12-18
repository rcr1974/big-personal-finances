import type { CapitalTransactionRepository } from "@/domain/ports/repositories";
import {
  ListTransactionsQuerySchema,
  type ListTransactionsQuery,
  type ListTransactionsResponseDto,
} from "@/shared/contracts/transactions.contract";
import { toTransactionDto } from "@/application/use-cases/transactions/transaction-dto.mapper";

export class ListTransactionsUseCase {
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findAllWithNames"
  >;

  constructor(
    transactionRepository: Pick<
      CapitalTransactionRepository,
      "findAllWithNames"
    >,
  ) {
    this.transactionRepository = transactionRepository;
  }

  async execute(
    userId: string,
    query: ListTransactionsQuery = {},
  ): Promise<ListTransactionsResponseDto> {
    const filters = ListTransactionsQuerySchema.parse(query);
    const items = await this.transactionRepository.findAllWithNames(
      userId,
      filters,
    );

    const transactions = items.map((item) =>
      toTransactionDto(item.transaction, {
        sourceAccountName: item.sourceAccountName,
        targetAccountName: item.targetAccountName,
        sourceVehicleName: item.sourceVehicleName,
        targetVehicleName: item.targetVehicleName,
      }),
    );

    return {
      transactions,
      totalCount: transactions.length,
    };
  }
}
