import type { AccountRepository } from "@/domain/ports/repositories";
import { Money } from "@/domain/value-objects/Money";
import type { ListAccountsResponseDto } from "@/shared/contracts/accounts.contract";
import { toAccountDto } from "@/application/use-cases/accounts/account-dto.mapper";

export interface ListAccountsOptions {
  readonly includeArchived?: boolean;
}

export class ListAccountsUseCase {
  private readonly accountRepository: AccountRepository;

  constructor(accountRepository: AccountRepository) {
    this.accountRepository = accountRepository;
  }

  async execute(
    userId: string,
    options: ListAccountsOptions = {},
  ): Promise<ListAccountsResponseDto> {
    const includeArchived = options.includeArchived ?? false;

    const [accounts, balancesByAccount, historyAccountIds] = await Promise.all([
      this.accountRepository.findAll(userId, { includeArchived }),
      this.accountRepository.getCurrentBalancesByAccount(userId),
      this.accountRepository.getHistoryAccountIds(userId),
    ]);

    let totalActiveBalance = Money.zero();

    const accountDtos = accounts.map((account) => {
      const currentBalanceCents =
        balancesByAccount.get(account.id) ?? account.initialBalanceCents;
      const balance = Money.fromCents(currentBalanceCents);

      if (account.archivedAt === null) {
        totalActiveBalance = totalActiveBalance.add(balance);
      }

      return toAccountDto(
        account,
        balance.cents,
        historyAccountIds.has(account.id),
      );
    });

    return {
      accounts: accountDtos,
      totalActiveBalanceCents: totalActiveBalance.cents,
    };
  }
}
