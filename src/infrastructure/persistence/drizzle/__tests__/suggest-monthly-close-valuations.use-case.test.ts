import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SuggestMonthlyCloseValuationsUseCase } from "@/application/use-cases/monthly-close";
import { createVehicle } from "@/domain/entities/Vehicle";
import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";

const USER_A = "user-s50-mc-a";
const USER_B = "user-s50-mc-b";

describe("SuggestMonthlyCloseValuationsUseCase sobre SQLite :memory: (Spec 19 — S50)", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;
  let clock: FakeClock;
  let useCase: SuggestMonthlyCloseValuationsUseCase;

  beforeEach(async () => {
    clock = new FakeClock("2026-12-10T10:00:00.000Z");
    provider = new FakeMarketDataProvider({
      seriesBySymbol: {
        "VWCE.DE": {
          meta: {
            symbol: "VWCE.DE",
            shortName: "VWCE Adjusted",
            exchangeName: "GER",
            currency: "EUR",
          },
          quotes: [{ date: "2026-11-30", closePrice: "120.00" }],
        },
        "NODATA.DE": {
          meta: {
            symbol: "NODATA.DE",
            shortName: "No Data",
            exchangeName: "GER",
            currency: "EUR",
          },
          quotes: [],
        },
      },
      rawSeriesBySymbol: {
        "VWCE.DE": {
          meta: {
            symbol: "VWCE.DE",
            shortName: "VWCE Raw",
            exchangeName: "GER",
            currency: "EUR",
          },
          quotes: [
            { date: "2026-11-15", closePrice: "134.00" },
            { date: "2026-11-30", closePrice: "136.42" },
            { date: "2026-12-09", closePrice: "138.10" },
          ],
        },
        SPY: {
          meta: {
            symbol: "SPY",
            shortName: "SPY Raw",
            exchangeName: "PCX",
            currency: "USD",
          },
          quotes: [{ date: "2026-11-30", closePrice: "590.00" }],
        },
      },
      errorsBySymbol: {
        "TIMEOUT.DE": new ExternalMarketDataError(
          "MARKET_DATA_TIMEOUT",
          "Yahoo Finance no respondió a tiempo.",
          504,
          { symbol: "TIMEOUT.DE" },
        ),
      },
    });
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
      marketDataProvider: provider,
    });
    useCase = new SuggestMonthlyCloseValuationsUseCase({
      vehicleRepository: container.repositories.vehicles,
      valuationRepository: container.repositories.valuations,
      marketDataProvider: provider,
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("deduplica tickers, solicita priceMode raw, filtra estrictamente EUR, aísla errores y no escribe en BD", async () => {
    const vwce1 = await container.useCases.vehicles.create.execute(USER_A, {
      name: "VWCE DEGIRO",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 600_000,
      startMonth: "2026-01",
      infoUnits: "45.2000",
      infoUnitPriceCents: 13_274,
    });
    const vwce2 = createVehicle({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "VWCE IBKR",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "IBKR",
      initialValueCents: 130_000,
      startMonth: "2026-01",
      infoUnits: "10",
      infoUnitPriceCents: 13_000,
      nowIso: clock.nowIso(),
    });
    await container.repositories.vehicles.save(USER_A, vwce2);
    const spyUsd = await container.useCases.vehicles.create.execute(USER_A, {
      name: "SPY USD",
      yahooTicker: "SPY",
      type: "etf",
      institution: "IBKR",
      initialValueCents: 500_000,
      startMonth: "2026-01",
      infoUnits: "10",
    });
    const noTicker = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Plan Pensiones",
      yahooTicker: null,
      type: "pension_plan",
      institution: "Indexa",
      initialValueCents: 200_000,
      startMonth: "2026-01",
      infoUnits: "50",
    });
    const noUnits = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Sin Unidades",
      yahooTicker: "NOUNITS.DE",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 100_000,
      startMonth: "2026-01",
      infoUnits: null,
    });
    const noData = await container.useCases.vehicles.create.execute(USER_A, {
      name: "ETF Sin Datos Mes",
      yahooTicker: "NODATA.DE",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 80_000,
      startMonth: "2026-01",
      infoUnits: "5",
    });
    const errored = await container.useCases.vehicles.create.execute(USER_A, {
      name: "ETF Timeout",
      yahooTicker: "TIMEOUT.DE",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 90_000,
      startMonth: "2026-01",
      infoUnits: "4",
    });
    // Vehículo archivado no debe aparecer ni en elegibles ni en excluidos
    const archived = await container.useCases.vehicles.create.execute(USER_A, {
      name: "ETF Archivado",
      yahooTicker: "ARCHIVED.DE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: "2026-01",
      infoUnits: "10",
    });
    await container.useCases.vehicles.archive.execute(USER_A, archived.id);

    // Vehículo de otro usuario no debe mezclarse
    await container.useCases.vehicles.create.execute(USER_B, {
      name: "Vehículo Ajeno",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 500_000,
      startMonth: "2026-01",
      infoUnits: "25",
    });

    const valuationsBefore =
      await container.repositories.valuations.findAll(USER_A);
    const vehiclesBefore = await container.repositories.vehicles.findAll(
      USER_A,
      { includeArchived: true },
    );

    const result = await useCase.execute(USER_A, { yearMonth: "2026-11" });

    // Deduplicación: VWCE.DE consultado 1 sola vez pese a 2 vehículos elegibles
    const vwceCalls = provider.calls.filter((c) => c.symbol === "VWCE.DE");
    expect(vwceCalls).toHaveLength(1);
    expect(vwceCalls[0]).toEqual({
      symbol: "VWCE.DE",
      fromDate: "2026-11-01",
      toDate: "2026-11-30",
      priceMode: "raw",
    });
    expect(provider.calls.every((c) => c.priceMode === "raw")).toBe(true);

    // Usa closePrice raw (136.42) en lugar del ajustado (120.00)
    expect(result.priceMode).toBe("raw");
    expect(result.isPartialMonth).toBe(false);
    expect(result.eligibleCount).toBe(2);
    expect(result.excludedCount).toBe(5);

    const suggestionsById = new Map(
      result.suggestions.map((s) => [s.vehicleId, s]),
    );
    expect(suggestionsById.get(vwce1.id)).toMatchObject({
      closePrice: "136.42",
      lastTradingDate: "2026-11-30",
      suggestedUnitPriceCents: 13_642,
      suggestedTotalValueCents: 616_618,
      previousValueCents: 600_000,
      deltaVsPreviousBps: 277,
    });
    expect(suggestionsById.get(vwce2.id)).toMatchObject({
      closePrice: "136.42",
      suggestedTotalValueCents: 136_420,
      previousValueCents: 130_000,
    });

    const excludedById = new Map(result.excluded.map((e) => [e.vehicleId, e]));
    expect(excludedById.get(spyUsd.id)?.reason).toBe("non_eur_currency");
    expect(excludedById.get(noTicker.id)?.reason).toBe("missing_yahoo_ticker");
    expect(excludedById.get(noUnits.id)?.reason).toBe("missing_info_units");
    expect(excludedById.get(noData.id)?.reason).toBe("no_market_data");
    expect(excludedById.get(errored.id)?.reason).toBe("provider_error");
    expect(excludedById.has(archived.id)).toBe(false);

    // Garantía estricta de solo lectura: cero cambios en valuations y vehicles
    const valuationsAfter =
      await container.repositories.valuations.findAll(USER_A);
    const vehiclesAfter = await container.repositories.vehicles.findAll(
      USER_A,
      { includeArchived: true },
    );
    expect(valuationsAfter).toEqual(valuationsBefore);
    expect(vehiclesAfter).toEqual(vehiclesBefore);
  });

  it("acota el mes actual parcial a clock.todayIso() y rechaza meses futuros", async () => {
    await container.useCases.vehicles.create.execute(USER_A, {
      name: "VWCE Parcial",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 100_000,
      startMonth: "2026-01",
      infoUnits: "10",
    });

    const partial = await useCase.execute(USER_A, { yearMonth: "2026-12" });
    expect(partial.isPartialMonth).toBe(true);
    expect(provider.calls[0]).toEqual({
      symbol: "VWCE.DE",
      fromDate: "2026-12-01",
      toDate: "2026-12-10",
      priceMode: "raw",
    });
    expect(partial.suggestions[0]).toMatchObject({
      lastTradingDate: "2026-12-09",
      closePrice: "138.10",
      suggestedTotalValueCents: 138_100,
    });

    await expect(
      useCase.execute(USER_A, { yearMonth: "2027-01" }),
    ).rejects.toThrow(ValidationError);
  });
});
