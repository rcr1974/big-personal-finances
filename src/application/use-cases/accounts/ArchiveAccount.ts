import { archiveAccount } from "@/domain/entities/Account";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { AccountRepository } from "@/domain/ports/repositories";
import { Money } from "@/domain/value-objects/Money";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import { toAccountDto } from "@/application/use-cases/accounts/account-dto.mapper";

export class ArchiveAccountUseCase {
  private readonly accountRepository: AccountRepository;
  private readonly clock: Clock;

  constructor(accountRepository: AccountRepository, clock: Clock) {
    this.accountRepository = accountRepository;
    this.clock = clock;
  }

  async execute(userId: string, accountId: string): Promise<AccountDto> {
    const existing = await this.accountRepository.findById(userId, accountId);

    if (existing === null) {
      throw new NotFoundError("Cuenta no encontrada.", { accountId });
    }

    const currentBalanceCents =
      await this.accountRepository.getCurrentBalanceCents(userId, accountId);
    const currentBalance = Money.fromCents(currentBalanceCents);

    const archived = archiveAccount(
      existing,
      currentBalance,
      this.clock.nowIso(),
    );

    if (existing.archivedAt === null) {
      await this.accountRepository.update(userId, archived);
    }

    const hasHistory = await this.accountRepository.hasHistory(
      userId,
      accountId,
    );

    return toAccountDto(archived, currentBalance.cents, hasHistory);
  }
}
