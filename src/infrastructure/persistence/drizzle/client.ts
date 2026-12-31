import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { schema } from "@/infrastructure/persistence/drizzle/schema";
import { createSerializedLibsqlClient } from "@/infrastructure/persistence/drizzle/serialized-libsql-client";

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

const SQLITE_BUSY_TIMEOUT_MS = 5_000;
const REMOTE_SCHEME_REGEX = /^(https?|wss?|libsql):/i;

export function sanitizeDatabaseUrlForLog(rawUrl: string): string {
  const withoutFragment = rawUrl.split("#")[0] ?? rawUrl;
  return withoutFragment.split("?")[0] ?? withoutFragment;
}

function normalizeLibsqlUrl(rawUrl: string): {
  url: string;
  filePath: string | null;
} {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    throw new Error("DATABASE_URL no puede estar vacío.");
  }
  if (
    trimmed.includes("\0") ||
    trimmed.includes("?") ||
    trimmed.includes("#")
  ) {
    throw new Error(
      "DATABASE_URL contiene caracteres no permitidos (?, # o byte NUL).",
    );
  }
  if (trimmed === ":memory:") {
    return { url: ":memory:", filePath: null };
  }
  if (REMOTE_SCHEME_REGEX.test(trimmed)) {
    throw new Error(
      "DATABASE_URL solo admite ':memory:' o rutas locales 'file:'.",
    );
  }

  let filePath: string;
  if (trimmed.startsWith("file:")) {
    if (trimmed.startsWith("file://")) {
      throw new Error(
        "DATABASE_URL no permite autoridades en URLs 'file://' (usa 'file:ruta/al/archivo.db').",
      );
    }
    filePath = trimmed.slice("file:".length);
  } else {
    filePath = trimmed;
  }

  if (filePath.length === 0) {
    throw new Error("DATABASE_URL debe especificar una ruta de archivo válida.");
  }

  return { url: `file:${filePath}`, filePath };
}

function restrictPosixFilePermissions(filePath: string): void {
  if (process.platform === "win32") {
    return;
  }
  const resolved = path.resolve(filePath);
  for (const candidate of [resolved, `${resolved}-wal`, `${resolved}-shm`]) {
    if (!fs.existsSync(candidate)) {
      continue;
    }
    try {
      fs.chmodSync(candidate, 0o600);
    } catch {
      // Si el sistema de archivos no soporta chmod POSIX, continuamos sin bloquear.
    }
  }
}

export async function createDatabase(
  rawUrl = "file:data/finanzas.db",
): Promise<DatabaseConnection> {
  const { url, filePath } = normalizeLibsqlUrl(rawUrl);

  if (filePath !== null) {
    const dir = path.dirname(path.resolve(filePath));
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  const rawClient = createClient({
    url,
    concurrency: 1,
    timeout: SQLITE_BUSY_TIMEOUT_MS,
  });
  const client = createSerializedLibsqlClient(rawClient);

  await client.execute("PRAGMA foreign_keys = ON;");
  await client.execute(`PRAGMA busy_timeout = ${SQLITE_BUSY_TIMEOUT_MS};`);

  if (url !== ":memory:") {
    await client.execute("PRAGMA journal_mode = WAL;");
    await client.execute("PRAGMA synchronous = NORMAL;");
    if (filePath !== null) {
      restrictPosixFilePermissions(filePath);
    }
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
