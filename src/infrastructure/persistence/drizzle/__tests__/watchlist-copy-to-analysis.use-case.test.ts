import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  CopyWatchlistToAnalysisUseCase,
  type CopyWatchlistToAnalysisRepositories,
} from "@/application/use-cases/watchlist";
import {
  ConflictError,
  NotFoundError,
} from "@/domain/errors/DomainError";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentDividendSnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentDividendSnapshotRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import {
  analysisInstruments,
  instrumentAnnualReturns,
  instrumentMonthlyReturns,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s35-a";
const USER_B = "user-s35-b";

describe("Casos de uso Watchlist: Copia Atómica a Análisis (Spec 15 — S35)", () => {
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
          instrumentXraySnapshots: new DrizzleInstrumentXRaySnapshotRepository(
            tx,
          ),
          instrumentDividendSnapshots:
            new DrizzleInstrumentDividendSnapshotRepository(tx),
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
