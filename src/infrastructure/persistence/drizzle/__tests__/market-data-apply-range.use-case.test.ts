import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ApplyYahooHistoricalRangeUseCase,
  type ApplyYahooRangeRepositories,
} from "@/application/use-cases/market-data";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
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

describe("ApplyYahooHistoricalRangeUseCase (Spec 17 — S42)", () => {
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
});
