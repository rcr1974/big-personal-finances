import {
  ArchiveAccountUseCase,
  CreateAccountUseCase,
  DeleteAccountUseCase,
  ListAccountsUseCase,
  UnarchiveAccountUseCase,
  UpdateAccountUseCase,
} from "@/application/use-cases/accounts";
import {
  ArchiveVehicleUseCase,
  CreateVehicleUseCase,
  DeleteVehicleUseCase,
  ListVehiclesUseCase,
  UnarchiveVehicleUseCase,
  UpdateVehicleUseCase,
} from "@/application/use-cases/vehicles";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { SystemClock } from "@/infrastructure/clock/SystemClock";
import {
  createDatabase,
  runMigrations,
  type AppDatabase,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";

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

export interface VehiclesUseCases {
  readonly list: ListVehiclesUseCase;
  readonly create: CreateVehicleUseCase;
  readonly update: UpdateVehicleUseCase;
  readonly archive: ArchiveVehicleUseCase;
  readonly unarchive: UnarchiveVehicleUseCase;
  readonly remove: DeleteVehicleUseCase;
}

export interface AppRepositories {
  readonly accounts: AccountRepository;
  readonly vehicles: VehicleRepository;
}

export interface AppUseCases {
  readonly accounts: AccountsUseCases;
  readonly vehicles: VehiclesUseCases;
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
  const vehicleRepository = new DrizzleVehicleRepository(connection.db);

  const repositories: AppRepositories = {
    accounts: accountRepository,
    vehicles: vehicleRepository,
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
    vehicles: {
      list: new ListVehiclesUseCase(vehicleRepository),
      create: new CreateVehicleUseCase(vehicleRepository, clock),
      update: new UpdateVehicleUseCase(vehicleRepository, clock),
      archive: new ArchiveVehicleUseCase(vehicleRepository, clock),
      unarchive: new UnarchiveVehicleUseCase(vehicleRepository, clock),
      remove: new DeleteVehicleUseCase(vehicleRepository),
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
