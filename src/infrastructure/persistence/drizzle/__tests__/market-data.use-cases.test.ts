import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ApplyYahooHistoricalRangeUseCase,
  ApplyYahooMonthlyBatchUseCase,
  PreviewYahooHistoricalRangeUseCase,
  PreviewYahooMonthlyBatchUseCase,
  type ApplyYahooMonthlyBatchRepositories,
  type ApplyYahooRangeRepositories,
} from "@/application/use-cases/market-data";
import {
  ExternalMarketDataError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s42-a";
const USER_B = "user-s42-b";

describe("Casos de uso Market Data Yahoo Finance (Spec 17 — S42, SQLite :memory:)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let uow: DrizzleUnitOfWork<
    ApplyYahooRangeRepositories & ApplyYahooMonthlyBatchRepositories
  >;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-20T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
    uow = new DrizzleUnitOfWork<
      ApplyYahooRangeRepositories & ApplyYahooMonthlyBatchRepositories
    >(container.db, (tx) => ({
      analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
      instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
      instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(
        tx,
      ),
      watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
      watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
      watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(tx),
    }));
  });

  afterEach(async () => {
    await container.close();
  });

  async function createVehicleAndAnalysis(
    userId: string,
    name: string,
    isin: string,
    yahooTicker: string | null = null,
  ) {
    const vehicle = await container.useCases.vehicles.create.execute(userId, {
      name,
      isinOrTicker: isin,
      yahooTicker,
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 100_000,
      startMonth: "2025-01",
    });
    const instrument = await container.useCases.instruments.create.execute(
      userId,
      {
        name,
        isinOrTicker: isin,
        yahooTicker,
        type: "etf",
        linkedVehicleId: vehicle.id,
      },
    );
    return { vehicle, instrument };
  }

  describe("PreviewYahooHistoricalRangeUseCase", () => {
    it("previsualiza rango mensual con lookback automático, respaldo de ancla en BD, conflictos, divisa ≠ EUR y cero escrituras en BD", async () => {
      const { instrument } = await createVehicleAndAnalysis(
        USER_A,
        "iShares Core MSCI World",
        "IE00B4L5Y983",
        "IWDA.AS",
      );

      // Guardamos ancla 2025-12 y un conflicto en 2026-02
      await container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        instrument.id,
        {
          entries: [
            { yearMonth: "2025-12", closePrice: "100", returnBps: 50 },
            { yearMonth: "2026-02", closePrice: "105", returnBps: 200 },
          ],
          deletions: [],
        },
      );

      // Serie personalizada sin diciembre 2025 para comprobar respaldo de ancla en BD
      const provider = new FakeMarketDataProvider({
        seriesBySymbol: {
          "CUSTOM.DE": {
            meta: {
              symbol: "CUSTOM.DE",
              shortName: "Custom EUR ETF",
              exchangeName: "GER",
              currency: "EUR",
            },
            quotes: [
              { date: "2026-01-30", closePrice: "104" },
              { date: "2026-02-27", closePrice: "109.2" },
              { date: "2026-06-19", closePrice: "112" },
            ],
          },
        },
      });

      const useCase = new PreviewYahooHistoricalRangeUseCase({
        analysisInstruments: container.repositories.analysisInstruments,
        instrumentAnnualReturns: container.repositories.instrumentAnnualReturns,
        instrumentMonthlyReturns:
          container.repositories.instrumentMonthlyReturns,
        watchlistInstruments: container.repositories.watchlistInstruments,
        watchlistAnnualReturns: container.repositories.watchlistAnnualReturns,
        watchlistMonthlyReturns: container.repositories.watchlistMonthlyReturns,
        marketDataProvider: provider,
        clock,
      });

      const preview = await useCase.execute(USER_A, {
        scope: "analysis",
        instrumentId: instrument.id,
        yahooTicker: "custom.de",
        granularity: "monthly",
        fromMonth: "2026-01",
        toMonth: "2026-06",
      });

      // Lookback automático: desde 2025-12-01 hasta todayIso (2026-06-20)
      expect(provider.calls).toEqual([
        {
          symbol: "CUSTOM.DE",
          fromDate: "2025-12-01",
          toDate: "2026-06-20",
        },
      ]);

      expect(preview.scope).toBe("analysis");
      expect(preview.instrumentId).toBe(instrument.id);
      expect(preview.instrumentName).toBe("iShares Core MSCI World");
      expect(preview.granularity).toBe("monthly");
      expect(preview.meta.isNonEurCurrency).toBe(false);
      expect(preview.conflictCount).toBe(1);
      expect(preview.partialCount).toBe(1);

      const jan = preview.rows.find((r) => r.period === "2026-01");
      expect(jan).toMatchObject({
        lastTradingDate: "2026-01-30",
        closePrice: "104",
        // Derivado desde ancla 100 en BD -> +4,00% (400 bps)
        returnBps: 400,
        status: "new",
        hasConflict: false,
        defaultSelected: true,
        selectable: true,
      });

      const feb = preview.rows.find((r) => r.period === "2026-02");
      expect(feb).toMatchObject({
        lastTradingDate: "2026-02-27",
        closePrice: "109.2",
        returnBps: 500,
        status: "conflict",
        hasConflict: true,
        existingClosePrice: "105",
        existingReturnBps: 200,
        existingSource: "manual",
        defaultSelected: false,
        selectable: true,
      });

      const jun = preview.rows.find((r) => r.period === "2026-06");
      expect(jun?.isPartialPeriod).toBe(true);

      // Aviso divisa ≠ EUR en Watchlist (^GSPC en USD)
      const wl = await container.useCases.watchlist.create.execute(USER_A, {
        name: "S&P 500 Index",
        type: "index",
      });
      const usdPreview = await useCase.execute(USER_A, {
        scope: "watchlist",
        instrumentId: wl.id,
        yahooTicker: "^GSPC",
        granularity: "monthly",
        fromMonth: "2026-01",
        toMonth: "2026-02",
      });

      expect(usdPreview.meta.currency).toBe("USD");
      expect(usdPreview.meta.isNonEurCurrency).toBe(true);
      expect(
        usdPreview.warnings.some((w) => w.includes("USD") && w.includes("EUR")),
      ).toBe(true);
      expect(usdPreview.rows.every((r) => r.defaultSelected === false)).toBe(
        true,
      );

      // Sin escrituras en BD: siguen existiendo exactamente los 2 registros iniciales
      const persisted =
        await container.repositories.instrumentMonthlyReturns.findByInstrument(
          USER_A,
          instrument.id,
        );
      expect(persisted).toHaveLength(2);
    });

    it("previsualiza rango anual protegiendo system_seed y año en curso, rechaza meses/años futuros y aísla userId", async () => {
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        USER_A,
      );
      const list = await container.useCases.instruments.list.execute(USER_A);
      const benchmark = list.instruments.find((i) => i.isBenchmark);
      expect(benchmark).toBeDefined();

      const provider = new FakeMarketDataProvider();
      const useCase = new PreviewYahooHistoricalRangeUseCase({
        analysisInstruments: container.repositories.analysisInstruments,
        instrumentAnnualReturns: container.repositories.instrumentAnnualReturns,
        instrumentMonthlyReturns:
          container.repositories.instrumentMonthlyReturns,
        watchlistInstruments: container.repositories.watchlistInstruments,
        watchlistAnnualReturns: container.repositories.watchlistAnnualReturns,
        watchlistMonthlyReturns: container.repositories.watchlistMonthlyReturns,
        marketDataProvider: provider,
        clock,
      });

      const preview = await useCase.execute(USER_A, {
        scope: "analysis",
        instrumentId: benchmark!.id,
        yahooTicker: "VWCE.DE",
        granularity: "annual",
        fromYear: 2024,
        toYear: 2026,
      });

      expect(provider.calls[0]).toEqual({
        symbol: "VWCE.DE",
        fromDate: "2023-12-01",
        toDate: "2026-06-20",
      });

      const y2024 = preview.rows.find((r) => r.period === "2024");
      expect(y2024?.status).toBe("conflict");
      expect(y2024?.existingSource).toBe("system_seed");
      expect(y2024?.defaultSelected).toBe(false);

      const y2026 = preview.rows.find((r) => r.period === "2026");
      expect(y2026?.isPartialPeriod).toBe(true);
      expect(y2026?.defaultSelected).toBe(false);
      expect(y2026?.selectable).toBe(true);

      // Rechaza periodo futuro
      await expect(
        useCase.execute(USER_A, {
          scope: "analysis",
          instrumentId: benchmark!.id,
          yahooTicker: "VWCE.DE",
          granularity: "monthly",
          fromMonth: "2026-06",
          toMonth: "2026-07",
        }),
      ).rejects.toThrow(ValidationError);

      // Aislamiento userId -> USER_B no puede ver instrumento de USER_A
      await expect(
        useCase.execute(USER_B, {
          scope: "analysis",
          instrumentId: benchmark!.id,
          yahooTicker: "VWCE.DE",
          granularity: "annual",
          fromYear: 2024,
          toYear: 2025,
        }),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe("ApplyYahooHistoricalRangeUseCase", () => {
    it("aplica filas seleccionadas en Análisis y Watchlist con source=yahoo_finance, replaceAll, saveYahooTicker y mantiene patrimonio intacto", async () => {
      const { vehicle, instrument } = await createVehicleAndAnalysis(
        USER_A,
        "Vanguard FTSE All-World",
        "IE00BK5BQT80",
        null,
      );

      // Valoración patrimonial que nunca debe alterarse
      await container.useCases.valuations.upsert.execute(
        USER_A,
        vehicle.id,
        "2026-05",
        {
          totalValueCents: 123_456,
          infoUnits: "10",
          infoUnitPriceCents: 12_345,
        },
      );

      // Datos previos en Análisis (2024 manual y 2025-01 manual)
      await container.useCases.instruments.upsertAnnualReturns.execute(
        USER_A,
        instrument.id,
        {
          entries: [{ year: 2024, returnBps: 1500 }],
          deletions: [],
        },
      );
      await container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        instrument.id,
        {
          entries: [
            { yearMonth: "2025-01", closePrice: "100", returnBps: 100 },
            { yearMonth: "2025-02", closePrice: "102", returnBps: 200 },
          ],
          deletions: [],
        },
      );

      const useCase = new ApplyYahooHistoricalRangeUseCase(uow, clock);

      // 1. Mensual sin replaceAll: sobrescribe 2025-02, añade 2025-03 y guarda yahooTicker
      const monthlyRes = await useCase.execute(USER_A, {
        scope: "analysis",
        instrumentId: instrument.id,
        yahooTicker: "vwce.de",
        saveYahooTicker: true,
        granularity: "monthly",
        replaceAll: false,
        entries: [
          { yearMonth: "2025-02", closePrice: "103.5", returnBps: 350 },
          { yearMonth: "2025-03", closePrice: "105", returnBps: 145 },
        ],
      });

      expect(monthlyRes).toEqual({
        scope: "analysis",
        instrumentId: instrument.id,
        granularity: "monthly",
        importedCount: 2,
        overwrittenCount: 1,
        tickerSaved: true,
      });

      const updatedInstrument =
        await container.repositories.analysisInstruments.findById(
          USER_A,
          instrument.id,
        );
      expect(updatedInstrument?.yahooTicker).toBe("VWCE.DE");

      const monthlyPersisted =
        await container.repositories.instrumentMonthlyReturns.findByInstrument(
          USER_A,
          instrument.id,
        );
      expect(monthlyPersisted).toHaveLength(3);
      const febPersisted = monthlyPersisted.find(
        (m) => m.yearMonth === "2025-02",
      );
      expect(febPersisted?.source).toBe("yahoo_finance");
      expect(febPersisted?.closePrice).toBe("103.5");

      // 2. Anual con replaceAll=true y mismo ticker (tickerSaved=false)
      const annualRes = await useCase.execute(USER_A, {
        scope: "analysis",
        instrumentId: instrument.id,
        yahooTicker: "VWCE.DE",
        saveYahooTicker: true,
        granularity: "annual",
        replaceAll: true,
        entries: [{ year: 2025, returnBps: 980 }],
      });

      expect(annualRes).toEqual({
        scope: "analysis",
        instrumentId: instrument.id,
        granularity: "annual",
        importedCount: 1,
        overwrittenCount: 0,
        tickerSaved: false,
      });

      const annualPersisted =
        await container.repositories.instrumentAnnualReturns.findByInstrument(
          USER_A,
          instrument.id,
        );
      expect(annualPersisted).toHaveLength(1);
      expect(annualPersisted[0]?.year).toBe(2025);
      expect(annualPersisted[0]?.source).toBe("yahoo_finance");

      // Las series mensuales y las valoraciones patrimoniales siguen intactas
      expect(
        await container.repositories.instrumentMonthlyReturns.findByInstrument(
          USER_A,
          instrument.id,
        ),
      ).toHaveLength(3);
      const val =
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_A,
          vehicle.id,
          "2026-05",
        );
      expect(val?.totalValueCents).toBe(123_456);

      // 3. Watchlist con saveYahooTicker=false no modifica yahooTicker
      const wl = await container.useCases.watchlist.create.execute(USER_A, {
        name: "Candidato ETF",
        type: "etf",
      });
      const wlRes = await useCase.execute(USER_A, {
        scope: "watchlist",
        instrumentId: wl.id,
        yahooTicker: "IWDA.AS",
        saveYahooTicker: false,
        granularity: "annual",
        replaceAll: false,
        entries: [{ year: 2025, returnBps: 710 }],
      });
      expect(wlRes.tickerSaved).toBe(false);
      expect(
        (await container.repositories.watchlistInstruments.findById(USER_A, wl.id))
          ?.yahooTicker,
      ).toBeNull();
    });

    it("hace rollback real de UnitOfWork si falla al guardar yahooTicker tras borrar/insertar retornos y aísla userId", async () => {
      const { instrument } = await createVehicleAndAnalysis(
        USER_A,
        "ETF Rollback",
        "IE0000000001",
        null,
      );
      await container.useCases.instruments.upsertAnnualReturns.execute(
        USER_A,
        instrument.id,
        {
          entries: [{ year: 2024, returnBps: 1111 }],
          deletions: [],
        },
      );

      // Inyectamos fallo real en update() dentro de la misma transacción SQLite
      const failingUow = new DrizzleUnitOfWork<ApplyYahooRangeRepositories>(
        container.db,
        (tx) => {
          const analysisRepo = new DrizzleAnalysisInstrumentRepository(tx);
          return {
            analysisInstruments: {
              findById: (uid, id) => analysisRepo.findById(uid, id),
              update: async () => {
                throw new Error("SIMULATED_TICKER_UPDATE_FAILURE");
              },
            },
            instrumentAnnualReturns:
              new DrizzleInstrumentAnnualReturnRepository(tx),
            instrumentMonthlyReturns:
              new DrizzleInstrumentMonthlyReturnRepository(tx),
            watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
            watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(
              tx,
            ),
            watchlistMonthlyReturns:
              new DrizzleWatchlistMonthlyReturnRepository(tx),
          };
        },
      );

      const useCase = new ApplyYahooHistoricalRangeUseCase(failingUow, clock);

      await expect(
        useCase.execute(USER_A, {
          scope: "analysis",
          instrumentId: instrument.id,
          yahooTicker: "VWCE.DE",
          saveYahooTicker: true,
          granularity: "annual",
          replaceAll: true,
          entries: [{ year: 2025, returnBps: 2222 }],
        }),
      ).rejects.toThrow("SIMULATED_TICKER_UPDATE_FAILURE");

      // Rollback verificado: sigue existiendo solo 2024 (1111 bps) y yahooTicker=null
      const afterRollback =
        await container.repositories.instrumentAnnualReturns.findByInstrument(
          USER_A,
          instrument.id,
        );
      expect(afterRollback).toHaveLength(1);
      expect(afterRollback[0]?.year).toBe(2024);
      expect(afterRollback[0]?.returnBps).toBe(1111);
      expect(
        (
          await container.repositories.analysisInstruments.findById(
            USER_A,
            instrument.id,
          )
        )?.yahooTicker,
      ).toBeNull();

      // Aislamiento userId
      const normalUseCase = new ApplyYahooHistoricalRangeUseCase(uow, clock);
      await expect(
        normalUseCase.execute(USER_B, {
          scope: "analysis",
          instrumentId: instrument.id,
          yahooTicker: "VWCE.DE",
          saveYahooTicker: false,
          granularity: "annual",
          replaceAll: false,
          entries: [{ year: 2025, returnBps: 500 }],
        }),
      ).rejects.toThrow(NotFoundError);
    });

    it("rechaza periodos duplicados y periodos futuros en mensual y anual con ValidationError sin escribir en BD", async () => {
      const { instrument } = await createVehicleAndAnalysis(
        USER_A,
        "ETF Validaciones Apply",
        "IE0000000002",
        null,
      );
      const useCase = new ApplyYahooHistoricalRangeUseCase(uow, clock);

      // Meses duplicados
      await expect(
        useCase.execute(USER_A, {
          scope: "analysis",
          instrumentId: instrument.id,
          yahooTicker: "VWCE.DE",
          saveYahooTicker: false,
          granularity: "monthly",
          replaceAll: false,
          entries: [
            { yearMonth: "2026-05", closePrice: "100", returnBps: 100 },
            { yearMonth: "2026-05", closePrice: "101", returnBps: 150 },
          ],
        }),
      ).rejects.toThrow(ValidationError);

      // Años duplicados
      await expect(
        useCase.execute(USER_A, {
          scope: "analysis",
          instrumentId: instrument.id,
          yahooTicker: "VWCE.DE",
          saveYahooTicker: false,
          granularity: "annual",
          replaceAll: false,
          entries: [
            { year: 2025, returnBps: 500 },
            { year: 2025, returnBps: 600 },
          ],
        }),
      ).rejects.toThrow(ValidationError);

      // Mes futuro (clock está en 2026-06-20)
      await expect(
        useCase.execute(USER_A, {
          scope: "analysis",
          instrumentId: instrument.id,
          yahooTicker: "VWCE.DE",
          saveYahooTicker: false,
          granularity: "monthly",
          replaceAll: false,
          entries: [
            { yearMonth: "2026-07", closePrice: "105", returnBps: 200 },
          ],
        }),
      ).rejects.toThrow(ValidationError);

      // Año futuro (clock está en 2026)
      await expect(
        useCase.execute(USER_A, {
          scope: "analysis",
          instrumentId: instrument.id,
          yahooTicker: "VWCE.DE",
          saveYahooTicker: false,
          granularity: "annual",
          replaceAll: false,
          entries: [{ year: 2027, returnBps: 300 }],
        }),
      ).rejects.toThrow(ValidationError);

      // Cero escrituras en BD
      expect(
        await container.repositories.instrumentMonthlyReturns.findByInstrument(
          USER_A,
          instrument.id,
        ),
      ).toHaveLength(0);
      expect(
        await container.repositories.instrumentAnnualReturns.findByInstrument(
          USER_A,
          instrument.id,
        ),
      ).toHaveLength(0);
    });
  });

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
