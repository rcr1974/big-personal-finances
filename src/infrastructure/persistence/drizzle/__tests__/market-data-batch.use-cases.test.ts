import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  ApplyYahooMonthlyBatchUseCase,
  PreviewYahooMonthlyBatchUseCase,
  type ApplyYahooMonthlyBatchRepositories,
} from "@/application/use-cases/market-data";
import {
  ExternalMarketDataError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import {
  USER_A,
  USER_B,
  createMarketDataUow,
  createVehicleAndAnalysis as createVehicleAndAnalysisWithContainer,
  type MarketDataTestUow,
} from "./fixtures/market-data.fixtures";

describe("Casos de uso Market Data Yahoo Finance — Lote Mensual (Spec 17 — S42)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let uow: MarketDataTestUow;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-20T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
    uow = createMarketDataUow(container.db);
  });

  afterEach(async () => {
    await container.close();
  });

  const createVehicleAndAnalysis = (
    userId: string,
    name: string,
    isin: string,
    yahooTicker: string | null = null,
  ) =>
    createVehicleAndAnalysisWithContainer(
      container,
      userId,
      name,
      isin,
      yahooTicker,
    );

  describe("PreviewYahooMonthlyBatchUseCase", () => {
    it("deduplica consultas por ticker entre Análisis y Watchlist, aísla errores por símbolo y usa ancla en BD", async () => {
      const { instrument: aiFund } = await createVehicleAndAnalysis(
        USER_A,
        "Vanguard Global Análisis",
        "IE00B03HD191",
        "0P00000RQC.F",
      );
      const wlFund = await container.useCases.watchlist.create.execute(USER_A, {
        name: "Vanguard Global Watchlist",
        isin: "IE00B03HD191",
        yahooTicker: "OLD.F",
        type: "fund",
      });
      const wlUsd = await container.useCases.watchlist.create.execute(USER_A, {
        name: "S&P 500 USD",
        yahooTicker: "^GSPC",
        type: "index",
      });
      const wlBroken = await container.useCases.watchlist.create.execute(
        USER_A,
        {
          name: "Ticker Erróneo",
          yahooTicker: "BROKEN.XX",
          type: "etf",
        },
      );

      // Conflicto en Análisis para 2026-05 + ancla en BD para 2026-04 en Watchlist
      await container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        aiFund.id,
        {
          entries: [{ yearMonth: "2026-05", closePrice: "40", returnBps: 100 }],
          deletions: [],
        },
      );
      await container.useCases.watchlist.upsertMonthlyReturns.execute(
        USER_A,
        wlFund.id,
        {
          entries: [{ yearMonth: "2026-04", closePrice: "50", returnBps: 50 }],
          deletions: [],
        },
      );

      const provider = new FakeMarketDataProvider({
        seriesBySymbol: {
          // Solo mayo (sin abril) para comprobar respaldo del ancla 50 en BD de wlFund
          "0P00000RQC.F": {
            meta: {
              symbol: "0P00000RQC.F",
              shortName: "Vanguard Global Stock",
              exchangeName: "FRA",
              currency: "EUR",
            },
            quotes: [{ date: "2026-05-29", closePrice: "55" }],
          },
        },
        errorsBySymbol: {
          "BROKEN.XX": new ExternalMarketDataError(
            "MARKET_DATA_NOT_FOUND",
            "No se ha encontrado el ticker indicado en Yahoo Finance.",
            404,
            { symbol: "BROKEN.XX" },
          ),
        },
      });

      const useCase = new PreviewYahooMonthlyBatchUseCase({
        analysisInstruments: container.repositories.analysisInstruments,
        instrumentMonthlyReturns:
          container.repositories.instrumentMonthlyReturns,
        watchlistInstruments: container.repositories.watchlistInstruments,
        watchlistMonthlyReturns: container.repositories.watchlistMonthlyReturns,
        marketDataProvider: provider,
        clock,
      });

      const res = await useCase.execute(USER_A, {
        yearMonth: "2026-05",
        items: [
          {
            scope: "analysis",
            instrumentId: aiFund.id,
            yahooTicker: "0P00000RQC.F",
          },
          {
            scope: "watchlist",
            instrumentId: wlFund.id,
            yahooTicker: "0P00000RQC.F",
          },
          {
            scope: "watchlist",
            instrumentId: wlUsd.id,
            yahooTicker: "^GSPC",
          },
          {
            scope: "watchlist",
            instrumentId: wlBroken.id,
            yahooTicker: "BROKEN.XX",
          },
        ],
      });

      // Deduplicación estricta: 4 ítems pero solo 3 tickers únicos -> 3 llamadas exactas
      expect(provider.calls.map((c) => c.symbol)).toEqual([
        "0P00000RQC.F",
        "^GSPC",
        "BROKEN.XX",
      ]);

      expect(res.yearMonth).toBe("2026-05");
      expect(res.isPartialPeriod).toBe(false);
      expect(res.newCount).toBe(2); // wlFund y wlUsd
      expect(res.conflictCount).toBe(1); // aiFund
      expect(res.nonEurCount).toBe(1); // wlUsd
      expect(res.errorCount).toBe(1); // wlBroken

      const [rowAi, rowWl, rowUsd, rowBroken] = res.rows;
      expect(rowAi).toMatchObject({
        scope: "analysis",
        instrumentId: aiFund.id,
        tickerChanged: false,
        status: "conflict",
        hasConflict: true,
        existingClosePrice: "40",
        defaultSelected: false,
        selectable: true,
      });
      expect(rowWl).toMatchObject({
        scope: "watchlist",
        instrumentId: wlFund.id,
        tickerChanged: true,
        closePrice: "55",
        // Derivado desde ancla BD 50 -> +10,00% (1000 bps)
        returnBps: 1000,
        status: "new",
        defaultSelected: true,
        selectable: true,
      });
      expect(rowUsd).toMatchObject({
        currency: "USD",
        isNonEurCurrency: true,
        status: "new",
        defaultSelected: false,
        selectable: true,
      });
      expect(rowBroken).toMatchObject({
        status: "error",
        defaultSelected: false,
        selectable: false,
        errorMessage:
          "No se ha encontrado el ticker indicado en Yahoo Finance.",
      });

      // Aislamiento userId
      await expect(
        useCase.execute(USER_B, {
          yearMonth: "2026-05",
          items: [
            {
              scope: "analysis",
              instrumentId: aiFund.id,
              yahooTicker: "0P00000RQC.F",
            },
          ],
        }),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe("ApplyYahooMonthlyBatchUseCase", () => {
    it("persiste atómicamente Análisis y Watchlist en un único UnitOfWork con tickers modificados y hace rollback completo si falla a mitad", async () => {
      const { instrument: aiFund } = await createVehicleAndAnalysis(
        USER_A,
        "Vanguard Análisis",
        "IE00B03HD191",
        "0P00000RQC.F",
      );
      const wlFund = await container.useCases.watchlist.create.execute(USER_A, {
        name: "Vanguard Watchlist",
        isin: "IE00B03HD191",
        yahooTicker: null,
        type: "fund",
      });

      // Registro previo en Análisis para comprobar overwrittenCount=1
      await container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        aiFund.id,
        {
          entries: [{ yearMonth: "2026-05", closePrice: "40", returnBps: 100 }],
          deletions: [],
        },
      );

      // 1. Rollback real de UnitOfWork: falla al escribir watchlistMonthlyReturns tras escribir Análisis
      const failingUow =
        new DrizzleUnitOfWork<ApplyYahooMonthlyBatchRepositories>(
          container.db,
          (tx) => {
            const wlMonthlyRepo = new DrizzleWatchlistMonthlyReturnRepository(
              tx,
            );
            return {
              analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
              instrumentMonthlyReturns:
                new DrizzleInstrumentMonthlyReturnRepository(tx),
              watchlistInstruments: new DrizzleWatchlistInstrumentRepository(
                tx,
              ),
              watchlistMonthlyReturns: {
                findByInstrumentAndYearMonth: (uid, id, ym) =>
                  wlMonthlyRepo.findByInstrumentAndYearMonth(uid, id, ym),
                upsertMany: async () => {
                  throw new Error("SIMULATED_BATCH_FAILURE");
                },
              },
            };
          },
        );

      const failingUseCase = new ApplyYahooMonthlyBatchUseCase(
        failingUow,
        clock,
      );

      await expect(
        failingUseCase.execute(USER_A, {
          yearMonth: "2026-05",
          saveYahooTickers: true,
          items: [
            {
              scope: "analysis",
              instrumentId: aiFund.id,
              yahooTicker: "0P00000RQC.F",
              closePrice: "55",
              returnBps: 1000,
            },
            {
              scope: "watchlist",
              instrumentId: wlFund.id,
              yahooTicker: "0P00000RQC.F",
              closePrice: "55",
              returnBps: 1000,
            },
          ],
        }),
      ).rejects.toThrow("SIMULATED_BATCH_FAILURE");

      // Rollback verificado: Análisis sigue con closePrice=40 manual y Watchlist sin registro ni ticker
      const aiAfterFail =
        await container.repositories.instrumentMonthlyReturns.findByInstrumentAndYearMonth(
          USER_A,
          aiFund.id,
          "2026-05",
        );
      expect(aiAfterFail?.closePrice).toBe("40");
      expect(aiAfterFail?.source).toBe("manual");
      expect(
        await container.repositories.watchlistMonthlyReturns.findByInstrumentAndYearMonth(
          USER_A,
          wlFund.id,
          "2026-05",
        ),
      ).toBeNull();
      expect(
        (
          await container.repositories.watchlistInstruments.findById(
            USER_A,
            wlFund.id,
          )
        )?.yahooTicker,
      ).toBeNull();

      // 2. Ejecución correcta atómica
      const useCase = new ApplyYahooMonthlyBatchUseCase(uow, clock);
      const res = await useCase.execute(USER_A, {
        yearMonth: "2026-05",
        saveYahooTickers: true,
        items: [
          {
            scope: "analysis",
            instrumentId: aiFund.id,
            yahooTicker: "0P00000RQC.F",
            closePrice: "55",
            returnBps: 1000,
          },
          {
            scope: "watchlist",
            instrumentId: wlFund.id,
            yahooTicker: "0P00000RQC.F",
            closePrice: "55",
            returnBps: 1000,
          },
        ],
      });

      expect(res).toEqual({
        yearMonth: "2026-05",
        analysisImportedCount: 1,
        watchlistImportedCount: 1,
        overwrittenCount: 1,
        tickersSavedCount: 1, // Solo cambió wlFund (aiFund ya tenía 0P00000RQC.F)
      });

      const aiAfter =
        await container.repositories.instrumentMonthlyReturns.findByInstrumentAndYearMonth(
          USER_A,
          aiFund.id,
          "2026-05",
        );
      const wlAfter =
        await container.repositories.watchlistMonthlyReturns.findByInstrumentAndYearMonth(
          USER_A,
          wlFund.id,
          "2026-05",
        );
      expect(aiAfter?.source).toBe("yahoo_finance");
      expect(aiAfter?.closePrice).toBe("55");
      expect(wlAfter?.source).toBe("yahoo_finance");
      expect(wlAfter?.closePrice).toBe("55");
      expect(
        (
          await container.repositories.watchlistInstruments.findById(
            USER_A,
            wlFund.id,
          )
        )?.yahooTicker,
      ).toBe("0P00000RQC.F");
    });

    it("impone aislamiento userId (NotFoundError) y rechaza instrumentos duplicados o meses futuros con ValidationError", async () => {
      const { instrument: aiFund } = await createVehicleAndAnalysis(
        USER_A,
        "ETF Aislamiento Batch",
        "IE0000000003",
        "VWCE.DE",
      );
      const wlFund = await container.useCases.watchlist.create.execute(USER_A, {
        name: "Watchlist Aislamiento Batch",
        isin: "IE0000000003",
        yahooTicker: "VWCE.DE",
        type: "etf",
      });

      const useCase = new ApplyYahooMonthlyBatchUseCase(uow, clock);

      // Aislamiento userId: USER_B no puede escribir sobre instrumentos de USER_A
      await expect(
        useCase.execute(USER_B, {
          yearMonth: "2026-05",
          saveYahooTickers: true,
          items: [
            {
              scope: "analysis",
              instrumentId: aiFund.id,
              yahooTicker: "IWDA.AS",
              closePrice: "99",
              returnBps: 100,
            },
          ],
        }),
      ).rejects.toThrow(NotFoundError);

      await expect(
        useCase.execute(USER_B, {
          yearMonth: "2026-05",
          saveYahooTickers: true,
          items: [
            {
              scope: "watchlist",
              instrumentId: wlFund.id,
              yahooTicker: "IWDA.AS",
              closePrice: "99",
              returnBps: 100,
            },
          ],
        }),
      ).rejects.toThrow(NotFoundError);

      // Instrumento duplicado en el mismo lote
      await expect(
        useCase.execute(USER_A, {
          yearMonth: "2026-05",
          saveYahooTickers: false,
          items: [
            {
              scope: "analysis",
              instrumentId: aiFund.id,
              yahooTicker: "VWCE.DE",
              closePrice: "100",
              returnBps: 100,
            },
            {
              scope: "analysis",
              instrumentId: aiFund.id,
              yahooTicker: "VWCE.DE",
              closePrice: "101",
              returnBps: 150,
            },
          ],
        }),
      ).rejects.toThrow(ValidationError);

      // Mes futuro (clock está en 2026-06-20)
      await expect(
        useCase.execute(USER_A, {
          yearMonth: "2026-07",
          saveYahooTickers: false,
          items: [
            {
              scope: "watchlist",
              instrumentId: wlFund.id,
              yahooTicker: "VWCE.DE",
              closePrice: "105",
              returnBps: 200,
            },
          ],
        }),
      ).rejects.toThrow(ValidationError);

      // BD de USER_A intacta
      expect(
        await container.repositories.instrumentMonthlyReturns.findByInstrument(
          USER_A,
          aiFund.id,
        ),
      ).toHaveLength(0);
      expect(
        await container.repositories.watchlistMonthlyReturns.findByInstrument(
          USER_A,
          wlFund.id,
        ),
      ).toHaveLength(0);
      expect(
        (
          await container.repositories.analysisInstruments.findById(
            USER_A,
            aiFund.id,
          )
        )?.yahooTicker,
      ).toBe("VWCE.DE");
    });
  });
});
