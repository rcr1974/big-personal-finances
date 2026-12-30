import {
  ArchiveAccountUseCase,
  CreateAccountUseCase,
  DeleteAccountUseCase,
  GetMonthlyFlowsHistoryUseCase,
  GetMonthlyFlowsUseCase,
  ListAccountsUseCase,
  UnarchiveAccountUseCase,
  UpdateAccountUseCase,
  UpsertMonthlyFlowUseCase,
  type ArchiveAccountRepositories,
  type DeleteAccountRepositories,
  type UpdateAccountRepositories,
  type UpsertMonthlyFlowRepositories,
} from "@/application/use-cases/accounts";
import type { Clock } from "@/domain/ports/Clock";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleCatalogOptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCatalogOptionRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type { AppRepositories } from "./repositories.module";

export interface AccountsUseCases {
  readonly list: ListAccountsUseCase;
  readonly create: CreateAccountUseCase;
  readonly update: UpdateAccountUseCase;
  readonly archive: ArchiveAccountUseCase;
  readonly unarchive: UnarchiveAccountUseCase;
  readonly remove: DeleteAccountUseCase;
}

export interface MonthlyFlowsUseCases {
  readonly getByMonth: GetMonthlyFlowsUseCase;
  readonly getHistory: GetMonthlyFlowsHistoryUseCase;
  readonly upsert: UpsertMonthlyFlowUseCase;
}

export interface AccountsModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    "accounts" | "monthlyFlows" | "transactions" | "catalogOptions"
  >;
}

export function createAccountsModule(deps: AccountsModuleDeps): {
  readonly accounts: AccountsUseCases;
  readonly monthlyFlows: MonthlyFlowsUseCases;
} {
  const { db, clock, repos } = deps;

  const accountUnitOfWork = new DrizzleUnitOfWork<
    ArchiveAccountRepositories &
      DeleteAccountRepositories &
      UpdateAccountRepositories &
      UpsertMonthlyFlowRepositories
  >(db, (tx) => ({
    accounts: new DrizzleAccountRepository(tx),
    annualGoals: new DrizzleAnnualGoalRepository(tx),
    monthlyFlows: new DrizzleMonthlyFlowRepository(tx),
    transactions: new DrizzleCapitalTransactionRepository(tx),
    catalogOptions: new DrizzleCatalogOptionRepository(tx),
  }));

  return {
    accounts: {
      list: new ListAccountsUseCase(repos.accounts),
      create: new CreateAccountUseCase(
        repos.accounts,
        clock,
        repos.catalogOptions,
      ),
      update: new UpdateAccountUseCase(accountUnitOfWork, clock),
      archive: new ArchiveAccountUseCase(accountUnitOfWork, clock),
      unarchive: new UnarchiveAccountUseCase(repos.accounts, clock),
      remove: new DeleteAccountUseCase(accountUnitOfWork),
    },
    monthlyFlows: {
      getByMonth: new GetMonthlyFlowsUseCase(
        repos.accounts,
        repos.monthlyFlows,
        repos.transactions,
      ),
      getHistory: new GetMonthlyFlowsHistoryUseCase(repos.monthlyFlows, clock),
      upsert: new UpsertMonthlyFlowUseCase(accountUnitOfWork, clock),
    },
  };
}
