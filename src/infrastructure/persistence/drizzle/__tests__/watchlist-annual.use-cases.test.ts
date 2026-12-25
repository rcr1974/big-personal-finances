import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { ZodError } from "zod";
import {
  UpsertWatchlistAnnualReturnsByYearUseCase,
  UpsertWatchlistAnnualReturnsUseCase,
  type UpsertWatchlistAnnualReturnsByYearRepositories,
  type UpsertWatchlistAnnualReturnsRepositories,
} from "@/application/use-cases/watchlist";
import {
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s32-a";
const USER_B = "user-s32-b";

describe("Casos de uso Watchlist: Rentabilidades Anuales (Spec 14 — S32)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("UpsertWatchlistAnnualReturns guarda manuales, sobrescribe semilla pasando source a manual, elimina deletions atómicamente y hace rollback en fallo", async () => {
    const benchmark =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);
    const fund = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Vanguard Global Stock Index",
      isin: "IE00B03HD191",
      type: "fund",
      terBps: 18,
    });

    // 1. Insertar años en instrumento propio
    const firstSave =
      await container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { year: 2023, returnBps: 1948 },
            { year: 2024, returnBps: 2641 },
            { year: 2025, returnBps: 662 },
          ],
          deletions: [],
        },
      );
    expect(firstSave).toEqual({
      instrumentId: fund.id,
      upsertedCount: 3,
      deletedCount: 0,
    });

    // 2. Actualizar 2025 y eliminar 2023 en la misma operación atómica
    clock.setIso("2026-03-05T09:00:00.000Z");
    const secondSave =
      await container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [{ year: 2025, returnBps: 700 }],
          deletions: [2023],
        },
      );
    expect(secondSave).toEqual({
      instrumentId: fund.id,
      upsertedCount: 1,
      deletedCount: 1,
    });

    const fundAnnuals =
      await container.repositories.watchlistAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(fundAnnuals.map((r) => [r.year, r.returnBps, r.source])).toEqual([
      [2024, 2641, "manual"],
      [2025, 700, "manual"],
    ]);

    // 3. Sobrescribir año de semilla en MSCI World cambia source a "manual"
    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      benchmark.id,
      {
        entries: [{ year: 2025, returnBps: 680 }],
        deletions: [],
      },
    );
    const msci2025 =
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2025,
      );
    expect(msci2025?.returnBps).toBe(680);
    expect(msci2025?.source).toBe("manual");
    expect(msci2025?.updatedAt).toBe("2026-03-05T09:00:00.000Z");

    // 4. BOLA, duplicados, solapamiento y límite Zod > 200
    await expect(
      container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_B,
        fund.id,
        { entries: [{ year: 2025, returnBps: 100 }], deletions: [] },
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { year: 2025, returnBps: 100 },
            { year: 2025, returnBps: 200 },
          ],
          deletions: [],
        },
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [{ year: 2024, returnBps: 100 }],
          deletions: [2024],
        },
      ),
    ).rejects.toThrow(ValidationError);

    const tooManyEntries = Array.from({ length: 201 }, (_, idx) => ({
      year: 1900 + idx,
      returnBps: 100,
    }));
    await expect(
      container.useCases.watchlist.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        { entries: tooManyEntries, deletions: [] },
      ),
    ).rejects.toThrow(ZodError);

    // 5. Rollback real en UnitOfWork si falla upsertMany tras deleteByInstrumentAndYears
    const failingUow =
      new DrizzleUnitOfWork<UpsertWatchlistAnnualReturnsRepositories>(
        container.db,
        (tx) => {
          const realReturns = new DrizzleWatchlistAnnualReturnRepository(tx);
          return {
            watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
            watchlistAnnualReturns: {
              deleteByInstrumentAndYears: (uId, instId, years) =>
                realReturns.deleteByInstrumentAndYears(uId, instId, years),
              upsertMany: async () => {
                throw new Error("Fallo controlado en upsertMany Watchlist");
              },
            },
          };
        },
      );
    const failingUseCase = new UpsertWatchlistAnnualReturnsUseCase(
      failingUow,
      clock,
    );
    await expect(
      failingUseCase.execute(USER_A, fund.id, {
        entries: [{ year: 2026, returnBps: 500 }],
        deletions: [2024],
      }),
    ).rejects.toThrow("Fallo controlado en upsertMany Watchlist");

    const afterRollback =
      await container.repositories.watchlistAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(afterRollback.map((r) => r.year)).toEqual([2024, 2025]);
  });

  it("UpsertWatchlistAnnualReturnsByYear guarda un año multi-instrumento atómicamente y evita escrituras parciales en error o rollback", async () => {
    const benchmark =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);
    const fundA = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Fondo Watchlist A",
      type: "fund",
    });
    const fundB = await container.useCases.watchlist.create.execute(USER_B, {
      name: "Fondo Watchlist B",
      type: "fund",
    });

    // 1. Instrumento inexistente -> NotFoundError y 0 escrituras parciales
    await expect(
      container.useCases.watchlist.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: benchmark.id, returnBps: 1120 },
          {
            instrumentId: "99999999-9999-4999-8999-999999999999",
            returnBps: 900,
          },
        ],
      }),
    ).rejects.toThrow(NotFoundError);

    expect(
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2026,
      ),
    ).toBeNull();

    // 2. Instrumento de otro usuario (BOLA) -> NotFoundError y 0 escrituras parciales
    await expect(
      container.useCases.watchlist.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: fundA.id, returnBps: 1050 },
          { instrumentId: fundB.id, returnBps: 900 },
        ],
      }),
    ).rejects.toThrow(NotFoundError);

    expect(
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        USER_A,
        fundA.id,
        2026,
      ),
    ).toBeNull();

    // 3. Duplicado de instrumentId -> ValidationError; UUID inválido -> ZodError
    await expect(
      container.useCases.watchlist.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: fundA.id, returnBps: 1000 },
          { instrumentId: fundA.id, returnBps: 1100 },
        ],
      }),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.watchlist.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [{ instrumentId: "no-es-uuid", returnBps: 100 }],
      }),
    ).rejects.toThrow(ZodError);

    // 4. Batch válido -> guarda todos los instrumentos en el mismo año
    const saved =
      await container.useCases.watchlist.upsertAnnualReturnsByYear.execute(
        USER_A,
        {
          year: 2026,
          entries: [
            { instrumentId: benchmark.id, returnBps: 1120 },
            { instrumentId: fundA.id, returnBps: 1085 },
          ],
        },
      );
    expect(saved).toEqual({ year: 2026, upsertedCount: 2 });

    expect(
      (
        await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
          USER_A,
          benchmark.id,
          2026,
        )
      )?.returnBps,
    ).toBe(1120);
    expect(
      (
        await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
          USER_A,
          fundA.id,
          2026,
        )
      )?.returnBps,
    ).toBe(1085);

    // 5. Rollback real en UnitOfWork ante error a mitad de upsertMany
    const failingUow =
      new DrizzleUnitOfWork<UpsertWatchlistAnnualReturnsByYearRepositories>(
        container.db,
        (tx) => {
          const realReturns = new DrizzleWatchlistAnnualReturnRepository(tx);
          return {
            watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
            watchlistAnnualReturns: {
              upsertMany: async (uId, entries) => {
                const first = entries[0];
                if (first !== undefined) {
                  await realReturns.upsert(uId, first);
                }
                throw new Error("Fallo controlado a mitad de batch Watchlist");
              },
            },
          };
        },
      );
    const failingBatch = new UpsertWatchlistAnnualReturnsByYearUseCase(
      failingUow,
      clock,
    );
    await expect(
      failingBatch.execute(USER_A, {
        year: 2027,
        entries: [
          { instrumentId: benchmark.id, returnBps: 500 },
          { instrumentId: fundA.id, returnBps: 600 },
        ],
      }),
    ).rejects.toThrow("Fallo controlado a mitad de batch Watchlist");

    expect(
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2027,
      ),
    ).toBeNull();
  });

  it("DeleteWatchlistAnnualReturn elimina un año existente y lanza 400/404 ante año inválido, instrumento ajeno o dato ausente", async () => {
    const fund = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Fondo Watchlist Borrable",
      type: "fund",
    });

    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      fund.id,
      {
        entries: [
          { year: 2024, returnBps: 1500 },
          { year: 2025, returnBps: 800 },
        ],
        deletions: [],
      },
    );

    await expect(
      container.useCases.watchlist.deleteAnnualReturn.execute(
        USER_A,
        fund.id,
        1899,
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.watchlist.deleteAnnualReturn.execute(
        USER_B,
        fund.id,
        2024,
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.deleteAnnualReturn.execute(
        USER_A,
        "99999999-9999-4999-8999-999999999999",
        2024,
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.deleteAnnualReturn.execute(
        USER_A,
        fund.id,
        2020,
      ),
    ).rejects.toThrow(NotFoundError);

    await container.useCases.watchlist.deleteAnnualReturn.execute(
      USER_A,
      fund.id,
      2024,
    );

    const remaining =
      await container.repositories.watchlistAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(remaining.map((r) => r.year)).toEqual([2025]);
  });
});
