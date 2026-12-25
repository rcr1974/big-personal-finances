import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  ImportWatchlistCsvUseCase,
  UpsertWatchlistMonthlyReturnsUseCase,
  type ImportWatchlistCsvRepositories,
  type UpsertWatchlistMonthlyReturnsRepositories,
} from "@/application/use-cases/watchlist";
import {
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { watchlistMonthlyReturns } from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s35-a";
const USER_B = "user-s35-b";

describe("Casos de uso Watchlist: Series Mensuales, Detalle y CSV (Spec 15 — S35)", () => {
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

  it("UpsertWatchlistMonthlyReturns guarda, actualiza, borra deletions con rollback real en UnitOfWork; DeleteWatchlistMonthlyReturn elimina y valida 404/aislamiento", async () => {
    const fund = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Vanguard Global Stock Index",
      isin: "IE00B03HD191",
      type: "fund",
    });

    const first =
      await container.useCases.watchlist.upsertMonthlyReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { yearMonth: "2026-10", closePrice: "220.000", returnBps: 92 },
            { yearMonth: "2026-11", closePrice: "224.255", returnBps: 193 },
            { yearMonth: "2026-12", closePrice: "217.572", returnBps: -298 },
          ],
          deletions: [],
        },
      );
    expect(first).toEqual({
      instrumentId: fund.id,
      upsertedCount: 3,
      deletedCount: 0,
    });

    clock.setIso("2026-03-05T12:00:00.000Z");
    const second =
      await container.useCases.watchlist.upsertMonthlyReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { yearMonth: "2026-12", closePrice: "218.000", returnBps: null },
          ],
          deletions: ["2026-10"],
        },
      );
    expect(second).toEqual({
      instrumentId: fund.id,
      upsertedCount: 1,
      deletedCount: 1,
    });

    const stored =
      await container.repositories.watchlistMonthlyReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(stored.map((r) => r.yearMonth)).toEqual(["2026-11", "2026-12"]);
    expect(stored[1]?.closePrice).toBe("218.000");
    expect(stored[1]?.returnBps).toBeNull();
    expect(stored[1]?.source).toBe("manual");

    // Solapamiento entries y deletions -> ValidationError
    await expect(
      container.useCases.watchlist.upsertMonthlyReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { yearMonth: "2026-11", closePrice: "225.000", returnBps: null },
          ],
          deletions: ["2026-11"],
        },
      ),
    ).rejects.toThrow(ValidationError);

    // Aislamiento entre usuarios
    await expect(
      container.useCases.watchlist.upsertMonthlyReturns.execute(
        USER_B,
        fund.id,
        {
          entries: [
            { yearMonth: "2026-11", closePrice: "100.000", returnBps: null },
          ],
          deletions: [],
        },
      ),
    ).rejects.toThrow(NotFoundError);

    // Rollback atómico real en UnitOfWork tras borrar deletions
    const failingUow =
      new DrizzleUnitOfWork<UpsertWatchlistMonthlyReturnsRepositories>(
        container.db,
        (tx) => ({
          watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
          watchlistMonthlyReturns: {
            deleteByInstrumentAndYearMonths: (uid, iid, yms) =>
              new DrizzleWatchlistMonthlyReturnRepository(
                tx,
              ).deleteByInstrumentAndYearMonths(uid, iid, yms),
            upsertMany: async () => {
              throw new Error("Fallo controlado tras deletions mensuales");
            },
          },
        }),
      );
    const failingUpsert = new UpsertWatchlistMonthlyReturnsUseCase(
      failingUow,
      clock,
    );
    await expect(
      failingUpsert.execute(USER_A, fund.id, {
        entries: [
          { yearMonth: "2026-09", closePrice: "215.000", returnBps: null },
        ],
        deletions: ["2026-11"],
      }),
    ).rejects.toThrow("Fallo controlado tras deletions mensuales");

    const afterRollback =
      await container.repositories.watchlistMonthlyReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(afterRollback.map((r) => r.yearMonth)).toEqual([
      "2026-11",
      "2026-12",
    ]);

    // DeleteWatchlistMonthlyReturn
    await container.useCases.watchlist.deleteMonthlyReturn.execute(
      USER_A,
      fund.id,
      "2026-11",
    );
    await expect(
      container.useCases.watchlist.deleteMonthlyReturn.execute(
        USER_A,
        fund.id,
        "2026-11",
      ),
    ).rejects.toThrow(NotFoundError);
    await expect(
      container.useCases.watchlist.deleteMonthlyReturn.execute(
        USER_B,
        fund.id,
        "2026-12",
      ),
    ).rejects.toThrow(NotFoundError);

    // Al eliminar el instrumento también se eliminan sus registros mensuales
    await container.useCases.watchlist.remove.execute(USER_A, fund.id);
    const remainingRows = await container.db
      .select()
      .from(watchlistMonthlyReturns)
      .where(eq(watchlistMonthlyReturns.instrumentId, fund.id));
    expect(remainingRows).toHaveLength(0);
  });

  it("GetWatchlistDetail y GetWatchlistComparison aplican Regla 2B (anual explícito > compuesto 12m > N/D) y reflejan monthlyRecordsCount/firstYear/lastYear", async () => {
    const fund = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Fondo Mensual Regla 2B",
      isin: "LU0996182563",
      type: "fund",
      tags: ["Global"],
    });

    // 2023-12 cierre base 100.00 + 12 meses 2024 subiendo 1% mensual compuesto (por precio y por bps)
    // 2024 sin anual explícito -> debe ser computed_monthly
    // 2025 con 12 meses + anual explícito 999 bps -> debe ganar explicit (999)
    // 2026 con solo 2 meses -> debe ser missing (N/D)
    const entries2024 = [
      { yearMonth: "2023-12", closePrice: "100.000", returnBps: null },
      { yearMonth: "2024-01", closePrice: "101.000", returnBps: null }, // derivado +100 bps
      ...Array.from({ length: 11 }, (_, idx) => ({
        yearMonth: `2024-${String(idx + 2).padStart(2, "0")}`,
        closePrice: null,
        returnBps: 100,
      })),
    ];
    const entries2025 = Array.from({ length: 12 }, (_, idx) => ({
      yearMonth: `2025-${String(idx + 1).padStart(2, "0")}`,
      closePrice: null,
      returnBps: 50,
    }));
    const entries2026 = [
      { yearMonth: "2026-01", closePrice: null, returnBps: 200 },
      { yearMonth: "2026-02", closePrice: null, returnBps: -100 },
    ];

    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      fund.id,
      {
        entries: [...entries2024, ...entries2025, ...entries2026],
        deletions: [],
      },
    );
    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      fund.id,
      {
        entries: [{ year: 2025, returnBps: 999 }],
        deletions: [],
      },
    );

    const detail = await container.useCases.watchlist.getDetail.execute(
      USER_A,
      fund.id,
      { year: 2024 },
    );

    expect(detail.selectedYear).toBe(2024);
    expect(detail.instrument.monthlyRecordsCount).toBe(27);
    expect(detail.instrument.annualYearsCount).toBe(1);
    expect(detail.instrument.firstYear).toBe(2023);
    expect(detail.instrument.lastYear).toBe(2026);
    expect(detail.selectedYearSeries[0]?.returnOrigin).toBe(
      "derived_from_price",
    );
    expect(detail.selectedYearSeries[0]?.effectiveReturnBps).toBe(100);

    const row2024 = detail.yearRows.find((r) => r.year === 2024);
    const row2025 = detail.yearRows.find((r) => r.year === 2025);
    const row2026 = detail.yearRows.find((r) => r.year === 2026);
    // (1.01)^12 - 1 = 0.12682503... -> 1268 bps
    expect(row2024?.annualOrigin).toBe("computed_monthly");
    expect(row2024?.effectiveAnnualReturnBps).toBe(1268);
    expect(row2025?.annualOrigin).toBe("explicit");
    expect(row2025?.effectiveAnnualReturnBps).toBe(999);
    expect(row2026?.annualOrigin).toBe("missing");
    expect(row2026?.effectiveAnnualReturnBps).toBeNull();

    // GetWatchlistComparison aplica exactamente la misma Regla 2B
    const comparison = await container.useCases.watchlist.getComparison.execute(
      USER_A,
      { fromYear: 2024, toYear: 2026 },
    );
    const fundRow = comparison.rows.find((r) => r.instrument.id === fund.id);
    expect(fundRow?.instrument.monthlyRecordsCount).toBe(27);
    expect(fundRow?.cellsByYear["2024"]).toEqual({
      year: 2024,
      returnBps: 1268,
      origin: "computed_monthly",
      source: null,
    });
    expect(fundRow?.cellsByYear["2025"]).toEqual({
      year: 2025,
      returnBps: 999,
      origin: "explicit",
      source: "manual",
    });
    // 2026 no tiene ningún año efectivo en ningún instrumento, así que years llega hasta 2025
    expect(comparison.years).toEqual([2024, 2025]);

    // ListWatchlistInstruments y UpdateWatchlistInstrument también informan monthlyRecordsCount
    const list = await container.useCases.watchlist.list.execute(USER_A);
    const listedFund = list.instruments.find((i) => i.id === fund.id);
    expect(listedFund?.monthlyRecordsCount).toBe(27);
    expect(listedFund?.firstYear).toBe(2023);
    expect(listedFund?.lastYear).toBe(2026);

    const updated = await container.useCases.watchlist.update.execute(
      USER_A,
      fund.id,
      { notes: "Actualizado" },
    );
    expect(updated.monthlyRecordsCount).toBe(27);
  });

  it("PreviewWatchlistCsvImport no escribe en BD; ImportWatchlistCsv importa CSV Yahoo Finance (Adj Close) y anual/mensual con 3 políticas y rollback atómico", async () => {
    const etf = await container.useCases.watchlist.create.execute(USER_A, {
      name: "iShares Core MSCI World UCITS ETF",
      isin: "IE00B4L5Y983",
      ticker: "IWDA.AS",
      type: "etf",
    });

    const yahooCsv = [
      "Date,Open,High,Low,Close,Adj Close,Volume",
      "2024-12-01,100.00,101.00,99.00,100.50,100.000000,10000",
      "2025-01-01,100.00,106.00,99.50,106.00,105.000000,12000",
      "2025-02-01,null,null,null,null,null,null",
    ].join("\n");

    const preview =
      await container.useCases.watchlist.previewCsvImport.execute(
        USER_A,
        etf.id,
        {
          granularity: "auto",
          conflictPolicy: "overwrite_conflicts",
          csvContent: yahooCsv,
        },
      );

    expect(preview.isValid).toBe(true);
    expect(preview.detectedGranularity).toBe("monthly");
    expect(preview.detectedFormat).toBe("generic_monthly");
    expect(preview.newCount).toBe(2);
    expect(preview.ignoredEmptyCount).toBe(1);
    expect(preview.rows[0]?.closePrice).toBe("100.000000");
    expect(preview.rows[1]?.closePrice).toBe("105.000000");

    // Preview jamás escribe en BD
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // Apply mensual Yahoo Finance
    const applied = await container.useCases.watchlist.importCsv.execute(
      USER_A,
      etf.id,
      {
        granularity: "monthly",
        conflictPolicy: "overwrite_conflicts",
        csvContent: yahooCsv,
      },
    );
    expect(applied).toEqual({
      importedCount: 2,
      skippedCount: 0,
      ignoredEmptyCount: 1,
      granularity: "monthly",
    });

    // Comprobar derivación exacta de +500 bps desde Adj Close (100 -> 105)
    const detail = await container.useCases.watchlist.getDetail.execute(
      USER_A,
      etf.id,
      { year: 2025 },
    );
    expect(detail.selectedYearSeries[0]?.closePrice).toBe("105.000000");
    expect(detail.selectedYearSeries[0]?.effectiveReturnBps).toBe(500);
    expect(detail.selectedYearSeries[0]?.returnOrigin).toBe(
      "derived_from_price",
    );

    // Política skip_conflicts sobre 2025-01 (existente) + 2025-03 (nuevo)
    const csvSkip = [
      "Date,Adj Close",
      "2025-01-01,999.00",
      "2025-03-01,110.25",
    ].join("\n");
    const skippedRes = await container.useCases.watchlist.importCsv.execute(
      USER_A,
      etf.id,
      {
        granularity: "monthly",
        conflictPolicy: "skip_conflicts",
        csvContent: csvSkip,
      },
    );
    expect(skippedRes).toEqual({
      importedCount: 1,
      skippedCount: 1,
      ignoredEmptyCount: 0,
      granularity: "monthly",
    });
    const janRow =
      await container.repositories.watchlistMonthlyReturns.findByInstrumentAndYearMonth(
        USER_A,
        etf.id,
        "2025-01",
      );
    expect(janRow?.closePrice).toBe("105.000000");

    // Política replace_all reemplaza completamente la serie mensual
    const csvReplace = ["Date,Adj Close", "2025-06-01,120.00"].join("\n");
    const replacedRes = await container.useCases.watchlist.importCsv.execute(
      USER_A,
      etf.id,
      {
        granularity: "monthly",
        conflictPolicy: "replace_all",
        csvContent: csvReplace,
      },
    );
    expect(replacedRes.importedCount).toBe(1);
    const afterReplace =
      await container.repositories.watchlistMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(afterReplace.map((r) => r.yearMonth)).toEqual(["2025-06"]);

    // Rollback atómico real en replace_all si falla upsertMany
    const failingUow = new DrizzleUnitOfWork<ImportWatchlistCsvRepositories>(
      container.db,
      (tx) => ({
        watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
        watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
        watchlistMonthlyReturns: {
          findByInstrument: (uid, iid) =>
            new DrizzleWatchlistMonthlyReturnRepository(tx).findByInstrument(
              uid,
              iid,
            ),
          deleteByInstrument: (uid, iid) =>
            new DrizzleWatchlistMonthlyReturnRepository(tx).deleteByInstrument(
              uid,
              iid,
            ),
          upsertMany: async () => {
            throw new Error("Fallo controlado en ImportWatchlistCsv");
          },
        },
      }),
    );
    const failingImport = new ImportWatchlistCsvUseCase(failingUow, clock);
    await expect(
      failingImport.execute(USER_A, etf.id, {
        granularity: "monthly",
        conflictPolicy: "replace_all",
        csvContent: "Date,Adj Close\n2025-07-01,125.00",
      }),
    ).rejects.toThrow("Fallo controlado en ImportWatchlistCsv");

    const intactAfterRollback =
      await container.repositories.watchlistMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(intactAfterRollback.map((r) => r.yearMonth)).toEqual(["2025-06"]);
  });
});
