import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CopyWatchlistToAnalysisUseCase,
  ImportWatchlistCsvUseCase,
  UpsertWatchlistMonthlyReturnsUseCase,
  type CopyWatchlistToAnalysisRepositories,
  type ImportWatchlistCsvRepositories,
  type UpsertWatchlistMonthlyReturnsRepositories,
} from "@/application/use-cases/watchlist";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import {
  analysisInstruments,
  instrumentAnnualReturns,
  instrumentMonthlyReturns,
  watchlistMonthlyReturns,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s35-a";
const USER_B = "user-s35-b";

describe("Casos de uso Watchlist mensual, CSV Yahoo/Investing y Copia Atómica a Análisis (Spec 15 — S35, SQLite :memory:)", () => {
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

  it("CopyWatchlistToAnalysis crea/reutiliza analysis_instruments, aplica las 3 políticas, vincula opcionalmente, bloquea índices (409), valida 404, nunca borra Watchlist y hace rollback atómico", async () => {
    const msciBenchmark =
      await container.useCases.watchlist.ensureBenchmark.execute(USER_A);

    const customIndex = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "S&P 500 EUR",
        type: "index",
      },
    );

    const vehicleA = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard Global Stock en Cartera",
      isinOrTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2024-01",
    });

    const vehicleOtherUser = await container.useCases.vehicles.create.execute(
      USER_B,
      {
        name: "Vehículo Usuario B",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "Banco B",
        initialValueCents: 0,
        startMonth: "2024-01",
      },
    );

    const watchlistFund = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Vanguard Global Stock Index",
        isin: "IE00B03HD191",
        ticker: "VGSI",
        type: "fund",
        tags: ["Indexado"],
        links: [
          {
            provider: "morningstar",
            label: "Morningstar",
            url: "https://www.morningstar.es/es/",
          },
        ],
      },
    );

    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      watchlistFund.id,
      {
        entries: [
          { year: 2023, returnBps: 1960 },
          { year: 2024, returnBps: 2660 },
        ],
        deletions: [],
      },
    );
    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      watchlistFund.id,
      {
        entries: [
          { yearMonth: "2025-01", closePrice: "100.00", returnBps: 120 },
          { yearMonth: "2025-02", closePrice: "102.50", returnBps: 250 },
        ],
        deletions: [],
      },
    );

    // 1. Bloqueo 409 si es benchmark MSCI World o tipo index
    await expect(
      container.useCases.watchlist.copyToAnalysis.execute(
        USER_A,
        msciBenchmark.id,
        { targetVehicleId: vehicleA.id },
      ),
    ).rejects.toThrow(ConflictError);
    await expect(
      container.useCases.watchlist.copyToAnalysis.execute(
        USER_A,
        customIndex.id,
        { targetVehicleId: vehicleA.id },
      ),
    ).rejects.toThrow(ConflictError);

    // 2. 404 si no existe Watchlist o vehículo (o pertenece a otro usuario)
    await expect(
      container.useCases.watchlist.copyToAnalysis.execute(
        USER_A,
        "00000000-0000-4000-8000-000000000000",
        { targetVehicleId: vehicleA.id },
      ),
    ).rejects.toThrow(NotFoundError);
    await expect(
      container.useCases.watchlist.copyToAnalysis.execute(
        USER_A,
        watchlistFund.id,
        { targetVehicleId: vehicleOtherUser.id },
      ),
    ).rejects.toThrow(NotFoundError);

    // 3. Primera copia (crea analysis_instruments automáticamente, usa fallback watchlist.isin, linkVehicle: false)
    const firstCopy = await container.useCases.watchlist.copyToAnalysis.execute(
      USER_A,
      watchlistFund.id,
      {
        targetVehicleId: vehicleA.id,
        conflictPolicy: "overwrite_conflicts",
        linkVehicle: false,
      },
    );
    expect(firstCopy).toEqual({
      analysisInstrumentId: expect.any(String),
      analysisInstrumentCreated: true,
      annualCopiedCount: 2,
      annualSkippedCount: 0,
      monthlyCopiedCount: 2,
      monthlySkippedCount: 0,
    });

    const createdAnalysis =
      await container.repositories.analysisInstruments.findById(
        USER_A,
        firstCopy.analysisInstrumentId,
      );
    expect(createdAnalysis?.name).toBe(vehicleA.name);
    expect(createdAnalysis?.isinOrTicker).toBe("IE00B03HD191");
    expect(createdAnalysis?.type).toBe(vehicleA.type);
    expect(createdAnalysis?.linkedVehicleId).toBe(vehicleA.id);
    expect(createdAnalysis?.isBenchmark).toBe(false);
    expect(createdAnalysis?.benchmarkKey).toBeNull();

    // linkVehicle: false no modificó linkedVehicleId en Watchlist
    const wlAfterFalseLink =
      await container.repositories.watchlistInstruments.findById(
        USER_A,
        watchlistFund.id,
      );
    expect(wlAfterFalseLink?.linkedVehicleId).toBeNull();

    // 4. Modificar Watchlist (2024 cambia + añadimos 2025; 2025-02 cambia + añadimos 2025-03) y probar skip_conflicts con linkVehicle: true
    await container.useCases.watchlist.upsertAnnualReturns.execute(
      USER_A,
      watchlistFund.id,
      {
        entries: [
          { year: 2024, returnBps: 3000 },
          { year: 2025, returnBps: 800 },
        ],
        deletions: [],
      },
    );
    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      watchlistFund.id,
      {
        entries: [
          { yearMonth: "2025-02", closePrice: "105.00", returnBps: 500 },
          { yearMonth: "2025-03", closePrice: "106.00", returnBps: 95 },
        ],
        deletions: [],
      },
    );

    const secondCopy =
      await container.useCases.watchlist.copyToAnalysis.execute(
        USER_A,
        watchlistFund.id,
        {
          targetVehicleId: vehicleA.id,
          conflictPolicy: "skip_conflicts",
          linkVehicle: true,
        },
      );
    expect(secondCopy).toEqual({
      analysisInstrumentId: firstCopy.analysisInstrumentId,
      analysisInstrumentCreated: false,
      annualCopiedCount: 1,
      annualSkippedCount: 2,
      monthlyCopiedCount: 1,
      monthlySkippedCount: 2,
    });

    // Comprobar que los existentes NO se sobrescribieron y linkedVehicleId ahora sí se actualizó
    const analysisAnnual2024 =
      await container.repositories.instrumentAnnualReturns.findByInstrumentAndYear(
        USER_A,
        firstCopy.analysisInstrumentId,
        2024,
      );
    expect(analysisAnnual2024?.returnBps).toBe(2660);
    const analysisMonthlyFeb =
      await container.repositories.instrumentMonthlyReturns.findByInstrumentAndYearMonth(
        USER_A,
        firstCopy.analysisInstrumentId,
        "2025-02",
      );
    expect(analysisMonthlyFeb?.returnBps).toBe(250);

    const wlAfterTrueLink =
      await container.repositories.watchlistInstruments.findById(
        USER_A,
        watchlistFund.id,
      );
    expect(wlAfterTrueLink?.linkedVehicleId).toBe(vehicleA.id);

    // 5. Política overwrite_conflicts sobrescribe 2024 y 2025-02
    const thirdCopy = await container.useCases.watchlist.copyToAnalysis.execute(
      USER_A,
      watchlistFund.id,
      {
        targetVehicleId: vehicleA.id,
        conflictPolicy: "overwrite_conflicts",
      },
    );
    expect(thirdCopy.analysisInstrumentCreated).toBe(false);
    expect(thirdCopy.annualCopiedCount).toBe(3);
    expect(thirdCopy.monthlyCopiedCount).toBe(3);
    expect(
      (
        await container.repositories.instrumentAnnualReturns.findByInstrumentAndYear(
          USER_A,
          firstCopy.analysisInstrumentId,
          2024,
        )
      )?.returnBps,
    ).toBe(3000);

    // 6. Añadir un año extra en Análisis (2020) y probar replace_all (debe eliminarlo y dejar solo lo de Watchlist)
    await container.useCases.instruments.upsertAnnualReturns.execute(
      USER_A,
      firstCopy.analysisInstrumentId,
      {
        entries: [{ year: 2020, returnBps: 500 }],
        deletions: [],
      },
    );
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      firstCopy.analysisInstrumentId,
      {
        entries: [{ yearMonth: "2020-01", closePrice: "80.00", returnBps: 10 }],
        deletions: [],
      },
    );

    const fourthCopy =
      await container.useCases.watchlist.copyToAnalysis.execute(
        USER_A,
        watchlistFund.id,
        {
          targetVehicleId: vehicleA.id,
          conflictPolicy: "replace_all",
        },
      );
    expect(fourthCopy.annualCopiedCount).toBe(3);
    expect(fourthCopy.monthlyCopiedCount).toBe(3);

    const finalAnalysisAnnuals =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        firstCopy.analysisInstrumentId,
      );
    expect(finalAnalysisAnnuals.map((a) => a.year)).toEqual([2023, 2024, 2025]);
    const finalAnalysisMonthlies =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        firstCopy.analysisInstrumentId,
      );
    expect(finalAnalysisMonthlies.map((m) => m.yearMonth)).toEqual([
      "2025-01",
      "2025-02",
      "2025-03",
    ]);

    // 7. Preservación estricta en Watchlist: instrumento, enlaces, etiquetas, anuales y mensuales siguen intactos
    const wlDetail = await container.useCases.watchlist.getDetail.execute(
      USER_A,
      watchlistFund.id,
    );
    expect(wlDetail.instrument.id).toBe(watchlistFund.id);
    expect(wlDetail.instrument.links).toHaveLength(1);
    expect(wlDetail.instrument.tags).toEqual(["Indexado"]);
    expect(wlDetail.instrument.annualYearsCount).toBe(3);
    expect(wlDetail.instrument.monthlyRecordsCount).toBe(3);

    // 8. Rollback atómico real en UnitOfWork sobre un segundo vehículo sin análisis previo
    const vehicleB = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Segundo Vehículo Rollback",
      isinOrTicker: null,
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: "2024-01",
    });

    const failingCopyUow =
      new DrizzleUnitOfWork<CopyWatchlistToAnalysisRepositories>(
        container.db,
        (tx) => ({
          watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
          watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(
            tx,
          ),
          watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(
            tx,
          ),
          vehicles: new DrizzleVehicleRepository(tx),
          analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
          instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(
            tx,
          ),
          instrumentMonthlyReturns: {
            findByInstrument: (uid, iid) =>
              new DrizzleInstrumentMonthlyReturnRepository(tx).findByInstrument(
                uid,
                iid,
              ),
            deleteByInstrument: (uid, iid) =>
              new DrizzleInstrumentMonthlyReturnRepository(
                tx,
              ).deleteByInstrument(uid, iid),
            upsertMany: async () => {
              throw new Error("Fallo controlado al copiar mensuales");
            },
          },
        }),
      );
    const failingCopy = new CopyWatchlistToAnalysisUseCase(
      failingCopyUow,
      clock,
    );

    await expect(
      failingCopy.execute(USER_A, watchlistFund.id, {
        targetVehicleId: vehicleB.id,
        conflictPolicy: "overwrite_conflicts",
        linkVehicle: true,
      }),
    ).rejects.toThrow("Fallo controlado al copiar mensuales");

    // Ni analysis_instruments, ni anuales, ni mensuales, ni linkedVehicleId debieron cambiar
    const rollbackAnalysis = await container.db
      .select()
      .from(analysisInstruments)
      .where(eq(analysisInstruments.linkedVehicleId, vehicleB.id));
    expect(rollbackAnalysis).toHaveLength(0);

    const allAnalysisAnnuals = await container.db
      .select()
      .from(instrumentAnnualReturns)
      .where(eq(instrumentAnnualReturns.userId, USER_A));
    // Solo los 25 de MSCI World (si se sembró) o 0 + los 3 del primer vehículo
    expect(
      allAnalysisAnnuals.filter(
        (r) => r.instrumentId !== firstCopy.analysisInstrumentId,
      ),
    ).toHaveLength(0);

    const allAnalysisMonthlies = await container.db
      .select()
      .from(instrumentMonthlyReturns)
      .where(eq(instrumentMonthlyReturns.userId, USER_A));
    expect(allAnalysisMonthlies).toHaveLength(3);

    const wlAfterRollback =
      await container.repositories.watchlistInstruments.findById(
        USER_A,
        watchlistFund.id,
      );
    expect(wlAfterRollback?.linkedVehicleId).toBe(vehicleA.id);
  });

  it("CopyWatchlistToAnalysis propaga yahooTicker del vehículo o de Watchlist al crear analysis_instruments (Spec 17 — S41)", async () => {
    const vehicleWithoutTicker =
      await container.useCases.vehicles.create.execute(USER_A, {
        name: "Fondo Sin Ticker",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
      });
    const vehicleWithTicker = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "ETF Con Ticker",
        isinOrTicker: "IE00BK5BQT80",
        yahooTicker: "VWCE.DE",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
      },
    );

    const wl = await container.useCases.watchlist.create.execute(USER_A, {
      name: "Vanguard Global Stock",
      isin: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
    });

    // Vehículo sin yahooTicker -> hereda de Watchlist
    const copy1 = await container.useCases.watchlist.copyToAnalysis.execute(
      USER_A,
      wl.id,
      { targetVehicleId: vehicleWithoutTicker.id, linkVehicle: false },
    );
    const created1 = await container.repositories.analysisInstruments.findById(
      USER_A,
      copy1.analysisInstrumentId,
    );
    expect(created1?.yahooTicker).toBe("0P00000RQC.F");

    // Vehículo con yahooTicker propio -> prioriza el del vehículo
    const copy2 = await container.useCases.watchlist.copyToAnalysis.execute(
      USER_A,
      wl.id,
      { targetVehicleId: vehicleWithTicker.id, linkVehicle: false },
    );
    const created2 = await container.repositories.analysisInstruments.findById(
      USER_A,
      copy2.analysisInstrumentId,
    );
    expect(created2?.yahooTicker).toBe("VWCE.DE");
  });
});
