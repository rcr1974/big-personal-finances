import { archiveAccount } from "@/domain/entities/Account";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { AccountRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { Money } from "@/domain/value-objects/Money";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import { toAccountDto } from "@/application/use-cases/accounts/account-dto.mapper";

export interface ArchiveAccountRepositories {
  readonly accounts: Pick<
    AccountRepository,
    "findById" | "getCurrentBalanceCents" | "update" | "hasHistory"
  >;
}

export class ArchiveAccountUseCase {
  private readonly unitOfWork: UnitOfWork<ArchiveAccountRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ArchiveAccountRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string, accountId: string): Promise<AccountDto> {
    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.accounts.findById(userId, accountId);

      if (existing === null) {
        throw new NotFoundError("Cuenta no encontrada.", { accountId });
      }

      const currentBalanceCents = await repos.accounts.getCurrentBalanceCents(
        userId,
        accountId,
      );
      const currentBalance = Money.fromCents(currentBalanceCents);

      const archived = archiveAccount(
        existing,
        currentBalance,
        this.clock.nowIso(),
      );

      if (existing.archivedAt === null) {
        await repos.accounts.update(userId, archived);
      }

      const hasHistory = await repos.accounts.hasHistory(userId, accountId);

      return toAccountDto(archived, currentBalance.cents, hasHistory);
    });
  }
}
