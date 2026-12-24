import { createAccount } from "@/domain/entities/Account";
import type { Clock } from "@/domain/ports/Clock";
import type { AccountRepository } from "@/domain/ports/repositories";
import {
  CreateAccountInputSchema,
  type AccountDto,
  type CreateAccountInput,
} from "@/shared/contracts/accounts.contract";
import { toAccountDto } from "@/application/use-cases/accounts/account-dto.mapper";

export class CreateAccountUseCase {
  private readonly accountRepository: AccountRepository;
  private readonly clock: Clock;

  constructor(accountRepository: AccountRepository, clock: Clock) {
    this.accountRepository = accountRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: CreateAccountInput,
  ): Promise<AccountDto> {
    const parsed = CreateAccountInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    const account = createAccount({
      id: crypto.randomUUID(),
      userId,
      name: parsed.name,
      institution: parsed.institution,
      type: parsed.type,
      initialBalanceCents: parsed.initialBalanceCents,
      startMonth: parsed.startMonth,
      bucketKey: parsed.bucketKey ?? null,
      kidRiskLevel: parsed.kidRiskLevel ?? null,
      nowIso,
    });

    await this.accountRepository.save(userId, account);

    return toAccountDto(account, account.initialBalanceCents, false);
  }
}
