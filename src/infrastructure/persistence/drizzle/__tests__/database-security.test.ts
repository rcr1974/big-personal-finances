import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { ConflictError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { createContainer } from "@/infrastructure/di/container";
import {
  createDatabase,
  runMigrations,
  sanitizeDatabaseUrlForLog,
} from "@/infrastructure/persistence/drizzle/client";
import {
  analysisInstruments,
  instrumentAnnualReturns,
  monthlyFlows,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_ID = "local-user";
const TMP_ROOT = path.resolve(process.cwd(), "data", ".tmp-security-tests");
const tempDirs: string[] = [];

function createFixedClock(iso: string): Clock {
  const fixedDate = new Date(iso);
  const today = iso.slice(0, 10);
  const ym = YearMonth.parse(iso.slice(0, 7));
  return {
    now: () => fixedDate,
    nowIso: () => iso,
    todayIso: () => today,
    currentYearMonth: () => ym,
  };
}

function createTempDbUrl(filename: string): string {
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  const dir = fs.mkdtempSync(path.join(TMP_ROOT, "b1-"));
  tempDirs.push(dir);
  return `file:${path.join(dir, filename)}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function removeDirBestEffort(dir: string): void {
  try {
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 30,
    });
  } catch {
    // En Windows, libsql nativo puede liberar el handle al salir el proceso de test.
  }
}

async function closeClientCleanly(
  client: { execute(sql: string): Promise<unknown> },
  closeFn: () => Promise<void>,
): Promise<void> {
  try {
    await client.execute("PRAGMA journal_mode = DELETE;");
  } catch {
    // Ignorar si ya estaba cerrada
  }
  await closeFn();
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      removeDirBestEffort(dir);
    }
  }
});

afterAll(() => {
  if (fs.existsSync(TMP_ROOT)) {
    removeDirBestEffort(TMP_ROOT);
  }
});

describe("Bloque 1 — Integridad SQLite, validación DATABASE_URL y concurrencia", () => {
  describe("Validación de DATABASE_URL (SEC-17)", () => {
    it("rechaza esquemas remotos, query params, fragmentos, autoridades y bytes NUL", async () => {
      const invalidUrls = [
        "https://evil.example/db.sqlite",
        "http://127.0.0.1:8080/db.sqlite",
        "libsql://remote.turso.io",
        "ws://127.0.0.1:8080/db",
        "wss://remote.example/db",
        "file://evil.example/tmp/db.sqlite",
        "file:data/test.db?authToken=secret-token",
        "file:data/test.db#fragment",
        "file:data/test\0.db",
        "   ",
      ];

      for (const badUrl of invalidUrls) {
        await expect(createDatabase(badUrl)).rejects.toThrow();
      }
    });

    it("redacta query strings y fragmentos al formatear DATABASE_URL para logs", () => {
      expect(
        sanitizeDatabaseUrlForLog("file:data/finanzas.db?authToken=top-secret"),
      ).toBe("file:data/finanzas.db");
      expect(sanitizeDatabaseUrlForLog("file:data/finanzas.db#frag")).toBe(
        "file:data/finanzas.db",
      );
      expect(sanitizeDatabaseUrlForLog(":memory:")).toBe(":memory:");
    });
  });

  describe("PRAGMA foreign_keys y busy_timeout persistentes en BD de archivo (SEC-02, SEC-07)", () => {
    it("mantiene foreign_keys = ON y busy_timeout >= 5000 cuando hay transacciones y lecturas en paralelo", async () => {
      const dbUrl = createTempDbUrl("fk-concurrency.db");
      const connection = await createDatabase(dbUrl);

      try {
        await runMigrations(connection.db);

        const uow = new DrizzleUnitOfWork(connection.db, (tx) => ({ tx }));

        // Mientras la transacción retiene la conexión #1 durante 30ms, las consultas en paralelo
        // antes abrían conexiones #2/#3 en el pool con PRAGMA foreign_keys = 0.
        const [, fkCheck1, fkCheck2, timeoutRes] = await Promise.all([
          uow.run(async ({ tx }) => {
            await delay(30);
            await tx.select().from(analysisInstruments);
          }),
          connection.client.execute("PRAGMA foreign_keys;"),
          connection.client.execute("PRAGMA foreign_keys;"),
          connection.client.execute("PRAGMA busy_timeout;"),
        ]);

        expect(Number(fkCheck1.rows[0]?.foreign_keys)).toBe(1);
        expect(Number(fkCheck2.rows[0]?.foreign_keys)).toBe(1);
        expect(Number(timeoutRes.rows[0]?.timeout)).toBeGreaterThanOrEqual(
          5_000,
        );

        // Confirmar que insertar una fila huérfana falla por FK
        await expect(
          connection.db.insert(monthlyFlows).values({
            id: "orphan-flow",
            userId: USER_ID,
            accountId: "missing-account",
            yearMonth: "2026-01",
            incomeCents: 100,
            expenseCents: 0,
            adjustmentCents: 0,
            isClosed: false,
            updatedAt: "2026-01-31T00:00:00.000Z",
          }),
        ).rejects.toThrow();

        // Confirmar ON DELETE CASCADE activo tras concurrencia
        await connection.db.insert(analysisInstruments).values({
          id: "inst-cascade-1",
          userId: USER_ID,
          name: "Fondo Cascade",
          isinOrTicker: null,
          yahooTicker: null,
          type: "fund",
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          notes: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        });
        await connection.db.insert(instrumentAnnualReturns).values({
          id: "ret-cascade-1",
          userId: USER_ID,
          instrumentId: "inst-cascade-1",
          year: 2025,
          returnBps: 500,
          source: "manual",
          updatedAt: "2026-01-01T00:00:00.000Z",
        });

        await connection.client.execute({
          sql: "DELETE FROM analysis_instruments WHERE id = ?",
          args: ["inst-cascade-1"],
        });

        const remainingReturns = await connection.db
          .select()
          .from(instrumentAnnualReturns);
        expect(remainingReturns).toHaveLength(0);
      } finally {
        await closeClientCleanly(connection.client, () => connection.close());
      }
    });
  });

  describe("Serialización de transacciones y protección TOCTOU en BD de archivo (SEC-07)", () => {
    it("ejecuta escrituras UnitOfWork y lecturas concurrentes sin SQLITE_BUSY ni TRANSACTION_ACTIVE", async () => {
      const dbUrl = createTempDbUrl("concurrent-uow.db");
      const clock = createFixedClock("2026-06-15T10:00:00.000Z");
      const container = await createContainer({ databaseUrl: dbUrl, clock });

      try {
        const account = await container.useCases.accounts.create.execute(
          USER_ID,
          {
            name: "Cuenta Concurrente",
            institution: "Banco Test",
            type: "checking",
            initialBalanceCents: 100_000,
            startMonth: "2026-01",
          },
        );

        const months = [
          "2026-01",
          "2026-02",
          "2026-03",
          "2026-04",
          "2026-05",
          "2026-06",
        ];

        const operations = [
          ...months.map((ym, idx) =>
            container.useCases.monthlyFlows.upsert.execute(
              USER_ID,
              account.id,
              ym,
              {
                incomeCents: (idx + 1) * 10_000,
                expenseCents: 5_000,
                adjustmentCents: 0,
              },
            ),
          ),
          ...months.map(() =>
            container.useCases.accounts.list.execute(USER_ID),
          ),
        ];

        await expect(Promise.all(operations)).resolves.toBeDefined();

        // Benchmarks concurrentes no fallan por UNIQUE constraint
        const [benchmarks, watchlistBenchmarks] = await Promise.all([
          Promise.all(
            Array.from({ length: 4 }, () =>
              container.useCases.instruments.ensureDefaultBenchmark.execute(
                USER_ID,
              ),
            ),
          ),
          Promise.all(
            Array.from({ length: 4 }, () =>
              container.useCases.watchlist.ensureBenchmark.execute(USER_ID),
            ),
          ),
        ]);

        const uniqueBenchmarkIds = new Set(benchmarks.map((b) => b.id));
        const uniqueWatchlistIds = new Set(
          watchlistBenchmarks.map((b) => b.id),
        );
        expect(uniqueBenchmarkIds.size).toBe(1);
        expect(uniqueWatchlistIds.size).toBe(1);
      } finally {
        await closeClientCleanly(container.connection.client, () =>
          container.close(),
        );
      }
    });

    it("evita carreras TOCTOU al crear instrumentos vinculados al mismo vehículo simultáneamente", async () => {
      const dbUrl = createTempDbUrl("concurrent-instruments.db");
      const clock = createFixedClock("2026-06-15T10:00:00.000Z");
      const container = await createContainer({ databaseUrl: dbUrl, clock });

      try {
        const vehicle = await container.useCases.vehicles.create.execute(
          USER_ID,
          {
            name: "MSCI World",
            type: "fund",
            institution: "MyInvestor",
            initialValueCents: 100_000,
            startMonth: "2026-01",
          },
        );

        const results = await Promise.allSettled([
          container.useCases.instruments.create.execute(USER_ID, {
            name: "MSCI Análisis A",
            type: "fund",
            linkedVehicleId: vehicle.id,
            isinOrTicker: null,
            notes: null,
          }),
          container.useCases.instruments.create.execute(USER_ID, {
            name: "MSCI Análisis B",
            type: "fund",
            linkedVehicleId: vehicle.id,
            isinOrTicker: null,
            notes: null,
          }),
        ]);

        const fulfilled = results.filter((r) => r.status === "fulfilled");
        const rejected = results.filter((r) => r.status === "rejected");

        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect(rejected[0]?.reason).toBeInstanceOf(ConflictError);
      } finally {
        await closeClientCleanly(container.connection.client, () =>
          container.close(),
        );
      }
    });

    it("mantiene la invariante Zero-Balance Gate ante archive + flow concurrentes sobre BD de archivo", async () => {
      const dbUrl = createTempDbUrl("concurrent-archive.db");
      const clock = createFixedClock("2026-06-15T10:00:00.000Z");
      const container = await createContainer({ databaseUrl: dbUrl, clock });

      try {
        const account = await container.useCases.accounts.create.execute(
          USER_ID,
          {
            name: "Cuenta Cero",
            institution: "Banco Test",
            type: "checking",
            initialBalanceCents: 0,
            startMonth: "2026-01",
          },
        );

        const [archiveResult, flowResult] = await Promise.allSettled([
          container.useCases.accounts.archive.execute(USER_ID, account.id),
          container.useCases.monthlyFlows.upsert.execute(
            USER_ID,
            account.id,
            "2026-06",
            {
              incomeCents: 50_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ),
        ]);

        // Ninguna debe fallar con error SQLITE_BUSY/TRANSACTION_ACTIVE
        const errors = [archiveResult, flowResult]
          .filter((r): r is PromiseRejectedResult => r.status === "rejected")
          .map((r) => String(r.reason));
        for (const msg of errors) {
          expect(msg).not.toContain("SQLITE_BUSY");
          expect(msg).not.toContain("TRANSACTION_ACTIVE");
        }
      } finally {
        await closeClientCleanly(container.connection.client, () =>
          container.close(),
        );
      }
    });
  });
});
