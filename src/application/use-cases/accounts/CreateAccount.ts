import { toAccountDto } from "@/application/use-cases/accounts/account-dto.mapper";
import {
  assertCatalogKeyAllowed,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";
import { createAccount } from "@/domain/entities/Account";
import type { Clock } from "@/domain/ports/Clock";
import type { AccountRepository } from "@/domain/ports/repositories";
import {
  CreateAccountInputSchema,
  type AccountDto,
  type CreateAccountInput,
} from "@/shared/contracts/accounts.contract";

export class CreateAccountUseCase {
  private readonly accountRepository: AccountRepository;
  private readonly clock: Clock;
  private readonly catalogOptionRepository: CatalogOptionSeedRepo | undefined;

  constructor(
    accountRepository: AccountRepository,
    clock: Clock,
    catalogOptionRepository?: CatalogOptionSeedRepo,
  ) {
    this.accountRepository = accountRepository;
    this.clock = clock;
    this.catalogOptionRepository = catalogOptionRepository;
  }

  async execute(
    userId: string,
    input: CreateAccountInput,
  ): Promise<AccountDto> {
    const parsed = CreateAccountInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    await assertCatalogKeyAllowed({
      repo: this.catalogOptionRepository,
      userId,
      catalogType: "account_type",
      key: parsed.type,
      nowIso,
    });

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
