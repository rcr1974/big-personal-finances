import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { schema } from "@/infrastructure/persistence/drizzle/schema";

export type AppDatabase = LibSQLDatabase<typeof schema>;
export type DbTransaction = Parameters<
  Parameters<AppDatabase["transaction"]>[0]
>[0];
export type DbExecutor = AppDatabase | DbTransaction;

export interface DatabaseConnection {
  readonly db: AppDatabase;
  readonly client: Client;
  close(): Promise<void>;
}

function normalizeLibsqlUrl(rawUrl: string): {
  url: string;
  filePath: string | null;
} {
  if (rawUrl === ":memory:") {
    return { url: ":memory:", filePath: null };
  }
  if (rawUrl.startsWith("file:")) {
    const filePath = rawUrl.slice("file:".length);
    return { url: rawUrl, filePath: filePath.length > 0 ? filePath : null };
  }
  return { url: `file:${rawUrl}`, filePath: rawUrl };
}

export async function createDatabase(
  rawUrl = "file:data/finanzas.db",
): Promise<DatabaseConnection> {
  const { url, filePath } = normalizeLibsqlUrl(rawUrl);

  if (filePath !== null) {
    const dir = path.dirname(path.resolve(filePath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const client = createClient({ url });
  await client.execute("PRAGMA foreign_keys = ON;");

  if (url !== ":memory:") {
    await client.execute("PRAGMA journal_mode = WAL;");
  }

  const db = drizzle(client, { schema });

  return {
    db,
    client,
    async close(): Promise<void> {
      if (url !== ":memory:") {
        try {
          await client.execute("PRAGMA wal_checkpoint(TRUNCATE);");
        } catch {
          // Si la conexión ya estaba cerrada o no aplica WAL, continuamos el cierre.
        }
      }
      client.close();
    },
  };
}

export async function runMigrations(
  db: AppDatabase,
  migrationsFolder = path.resolve(process.cwd(), "drizzle"),
): Promise<void> {
  await migrate(db, { migrationsFolder });
}
