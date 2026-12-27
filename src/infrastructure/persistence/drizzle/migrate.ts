import {
  createDatabase,
  runMigrations,
  sanitizeDatabaseUrlForLog,
} from "@/infrastructure/persistence/drizzle/client";

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL ?? "file:data/finanzas.db";
  const connection = await createDatabase(databaseUrl);

  try {
    await runMigrations(connection.db);
    console.log(
      `[db:migrate] Migraciones aplicadas en ${sanitizeDatabaseUrlForLog(databaseUrl)}.`,
    );
  } finally {
    await connection.close();
  }
}

void main().catch((error: unknown) => {
  console.error("[db:migrate] Error aplicando migraciones:", error);
  process.exit(1);
});
