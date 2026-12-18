import { updateAccount } from "@/domain/entities/Account";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { AccountRepository } from "@/domain/ports/repositories";
import {
  UpdateAccountInputSchema,
  type AccountDto,
  type UpdateAccountInput,
} from "@/shared/contracts/accounts.contract";
import { toAccountDto } from "@/application/use-cases/accounts/account-dto.mapper";

export class UpdateAccountUseCase {
  private readonly accountRepository: AccountRepository;
  private readonly clock: Clock;

  constructor(accountRepository: AccountRepository, clock: Clock) {
    this.accountRepository = accountRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    accountId: string,
    input: UpdateAccountInput,
  ): Promise<AccountDto> {
    const parsed = UpdateAccountInputSchema.parse(input);
    const existing = await this.accountRepository.findById(userId, accountId);

    if (existing === null) {
      throw new NotFoundError("Cuenta no encontrada.", { accountId });
    }

    const updated = updateAccount(existing, parsed, this.clock.nowIso());
    await this.accountRepository.update(userId, updated);

    const [currentBalanceCents, hasHistory] = await Promise.all([
      this.accountRepository.getCurrentBalanceCents(userId, accountId),
      this.accountRepository.hasHistory(userId, accountId),
    ]);

    return toAccountDto(updated, currentBalanceCents, hasHistory);
  }
}
