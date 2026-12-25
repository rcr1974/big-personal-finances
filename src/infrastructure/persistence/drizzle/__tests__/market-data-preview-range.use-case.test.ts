import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PreviewYahooHistoricalRangeUseCase } from "@/application/use-cases/market-data";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import {
  USER_A,
  USER_B,
  createVehicleAndAnalysis as createVehicleAndAnalysisWithContainer,
} from "./fixtures/market-data.fixtures";

describe("PreviewYahooHistoricalRangeUseCase (Spec 17 — S42)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-20T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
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

});
