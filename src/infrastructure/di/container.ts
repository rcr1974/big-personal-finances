import type { Clock } from "@/domain/ports/Clock";
import { SystemClock } from "@/infrastructure/clock/SystemClock";
import {
  createDatabase,
  runMigrations,
  type AppDatabase,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";

export interface CreateContainerOptions {
  readonly databaseUrl?: string;
  readonly clock?: Clock;
  readonly migrate?: boolean;
}

export interface AppContainer {
  readonly db: AppDatabase;
  readonly connection: DatabaseConnection;
  readonly clock: Clock;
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

  return {
    db: connection.db,
    connection,
    clock,
    async close(): Promise<void> {
      await connection.close();
    },
  };
}
