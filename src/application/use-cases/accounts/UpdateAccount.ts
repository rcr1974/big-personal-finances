import { toAccountDto } from "@/application/use-cases/accounts/account-dto.mapper";
import {
  assertCatalogKeyAllowed,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";
import { updateAccount, type Account } from "@/domain/entities/Account";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  UpdateAccountInputSchema,
  type AccountDto,
  type UpdateAccountInput,
} from "@/shared/contracts/accounts.contract";

export interface UpdateAccountRepositories {
  readonly accounts: Pick<
    AccountRepository,
    "findById" | "update" | "getCurrentBalanceCents" | "hasHistory"
  >;
  readonly monthlyFlows: Pick<MonthlyFlowRepository, "findByAccount">;
  readonly transactions: Pick<CapitalTransactionRepository, "findByAccount">;
  readonly catalogOptions?: CatalogOptionSeedRepo | undefined;
}

function assertArchivedAccountMutableFields(
  existing: Account,
  parsed: ReturnType<typeof UpdateAccountInputSchema.parse>,
): void {
  if (existing.archivedAt === null) {
    return;
  }
  const changesBalance =
    parsed.initialBalanceCents !== undefined &&
    parsed.initialBalanceCents !== existing.initialBalanceCents;
  const changesStartMonth =
    parsed.startMonth !== undefined &&
    parsed.startMonth !== existing.startMonth;

  if (changesBalance || changesStartMonth) {
    throw new ConflictError(
      "No se puede modificar el saldo inicial ni el mes de inicio de una cuenta archivada. Reactívala primero.",
      { accountId: existing.id, archivedAt: existing.archivedAt },
    );
  }
}

async function assertStartMonthDoesNotHideHistory(
  repos: UpdateAccountRepositories,
  userId: string,
  existing: Account,
  nextStartMonth: string | undefined,
): Promise<void> {
  if (nextStartMonth === undefined) {
    return;
  }
  const nextYm = YearMonth.parse(nextStartMonth);
  const currentYm = YearMonth.parse(existing.startMonth);
  if (!nextYm.isAfter(currentYm)) {
    return;
  }

  const [flows, transactions] = await Promise.all([
    repos.monthlyFlows.findByAccount(userId, existing.id),
    repos.transactions.findByAccount(userId, existing.id),
  ]);

  const earliestHiddenFlow = flows.find(
    (flow) => flow.yearMonth < nextStartMonth,
  );
  if (earliestHiddenFlow !== undefined) {
    throw new ConflictError(
      "No se puede adelantar el mes de inicio por encima de flujos mensuales ya registrados.",
      {
        accountId: existing.id,
        startMonth: nextStartMonth,
        existingFlowYearMonth: earliestHiddenFlow.yearMonth,
      },
    );
  }

  const earliestHiddenTx = transactions.find(
    (tx) => tx.yearMonth < nextStartMonth,
  );
  if (earliestHiddenTx !== undefined) {
    throw new ConflictError(
      "No se puede adelantar el mes de inicio por encima de movimientos de capital ya registrados.",
      {
        accountId: existing.id,
        startMonth: nextStartMonth,
        existingTransactionYearMonth: earliestHiddenTx.yearMonth,
      },
    );
  }
}

export class UpdateAccountUseCase {
  private readonly unitOfWork: UnitOfWork<UpdateAccountRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpdateAccountRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    accountId: string,
    input: UpdateAccountInput,
  ): Promise<AccountDto> {
    const parsed = UpdateAccountInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.accounts.findById(userId, accountId);

      if (existing === null) {
        throw new NotFoundError("Cuenta no encontrada.", { accountId });
      }

      assertArchivedAccountMutableFields(existing, parsed);
      await assertStartMonthDoesNotHideHistory(
        repos,
        userId,
        existing,
        parsed.startMonth,
      );

      if (parsed.type !== undefined) {
        await assertCatalogKeyAllowed({
          repo: repos.catalogOptions,
          userId,
          catalogType: "account_type",
          key: parsed.type,
          nowIso,
          allowedInactiveKeys: new Set([existing.type]),
        });
      }

      const updated = updateAccount(existing, parsed, nowIso);
      await repos.accounts.update(userId, updated);

      const [currentBalanceCents, hasHistory] = await Promise.all([
        repos.accounts.getCurrentBalanceCents(userId, accountId),
        repos.accounts.hasHistory(userId, accountId),
      ]);

      return toAccountDto(updated, currentBalanceCents, hasHistory);
    });
  }
}
