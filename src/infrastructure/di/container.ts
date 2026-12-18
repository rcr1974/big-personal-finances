import {
  ArchiveAccountUseCase,
  CreateAccountUseCase,
  DeleteAccountUseCase,
  ListAccountsUseCase,
  UnarchiveAccountUseCase,
  UpdateAccountUseCase,
} from "@/application/use-cases/accounts";
import type { Clock } from "@/domain/ports/Clock";
import type { AccountRepository } from "@/domain/ports/repositories";
import { SystemClock } from "@/infrastructure/clock/SystemClock";
import {
  createDatabase,
  runMigrations,
  type AppDatabase,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";

export interface CreateContainerOptions {
  readonly databaseUrl?: string;
  readonly clock?: Clock;
  readonly migrate?: boolean;
}

export interface AccountsUseCases {
  readonly list: ListAccountsUseCase;
  readonly create: CreateAccountUseCase;
  readonly update: UpdateAccountUseCase;
  readonly archive: ArchiveAccountUseCase;
  readonly unarchive: UnarchiveAccountUseCase;
  readonly remove: DeleteAccountUseCase;
}

export interface AppRepositories {
  readonly accounts: AccountRepository;
}

export interface AppUseCases {
  readonly accounts: AccountsUseCases;
}

export interface AppContainer {
  readonly db: AppDatabase;
  readonly connection: DatabaseConnection;
  readonly clock: Clock;
  readonly repositories: AppRepositories;
  readonly useCases: AppUseCases;
  close(): Promise<void>;
}

export async function createContainer(
  options: CreateContainerOptions = {},
): Promise<AppContainer> {
  const databaseUrl = options.databaseUrl ?? "file:data/finanzas.db";
  const clock = options.clock ?? new SystemClock();
  const connection = await createDatabase(databaseUrl);

  if (options.migrate ?? true) {
    await runMigrations(connection.db);
  }

  const accountRepository = new DrizzleAccountRepository(connection.db);

  const repositories: AppRepositories = {
    accounts: accountRepository,
  };

  const useCases: AppUseCases = {
    accounts: {
      list: new ListAccountsUseCase(accountRepository),
      create: new CreateAccountUseCase(accountRepository, clock),
      update: new UpdateAccountUseCase(accountRepository, clock),
      archive: new ArchiveAccountUseCase(accountRepository, clock),
      unarchive: new UnarchiveAccountUseCase(accountRepository, clock),
      remove: new DeleteAccountUseCase(accountRepository),
    },
  };

  return {
    db: connection.db,
    connection,
    clock,
    repositories,
    useCases,
    async close(): Promise<void> {
      await connection.close();
    },
  };
}
