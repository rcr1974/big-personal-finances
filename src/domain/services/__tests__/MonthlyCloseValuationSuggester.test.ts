import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  MonthlyCloseValuationSuggester,
  type MonthlyCloseVehicleCandidate,
  type VehicleTickerFetchOutcome,
} from "@/domain/services/MonthlyCloseValuationSuggester";
import { SuggestMonthlyCloseValuationsResponseSchema } from "@/shared/contracts/monthly-close.contract";

const VEHICLE_EUR_1 = "11111111-1111-4111-8111-111111111111";
const VEHICLE_EUR_2 = "22222222-2222-4222-8222-222222222222";
const VEHICLE_USD = "33333333-3333-4333-8333-333333333333";
const VEHICLE_NO_TICKER = "44444444-4444-4444-8444-444444444444";
const VEHICLE_NO_UNITS = "55555555-5555-4555-8555-555555555555";
const VEHICLE_ZERO_UNITS = "66666666-6666-4666-8666-666666666666";
const VEHICLE_NO_DATA = "77777777-7777-4777-8777-777777777777";
const VEHICLE_ERROR = "88888888-8888-4888-8888-888888888888";

describe("MonthlyCloseValuationSuggester (Spec 19 — S50)", () => {
  it("calcula exactamente infoUnits × closePrice en BigInt con redondeo mitad-arriba y deltaVsPreviousBps", () => {
    const exact = MonthlyCloseValuationSuggester.calculateValuation({
      infoUnits: "45.2000",
      closePrice: "136.42",
      previousValueCents: 600_000,
    });
    expect(exact).toEqual({
      suggestedUnitPriceCents: 13_642,
      suggestedTotalValueCents: 616_618,
      deltaVsPreviousBps: 277,
    });

    // Redondeo mitad-arriba exacto en 0,005 €
    const halfUp = MonthlyCloseValuationSuggester.calculateValuation({
      infoUnits: "1",
      closePrice: "0.005",
      previousValueCents: 0,
    });
    expect(halfUp).toEqual({
      suggestedUnitPriceCents: 1,
      suggestedTotalValueCents: 1,
      deltaVsPreviousBps: null,
    });

    // Justo por debajo de 0,005 € redondea abajo
    const belowHalf = MonthlyCloseValuationSuggester.calculateValuation({
      infoUnits: "1",
      closePrice: "0.004999",
      previousValueCents: 100,
    });
    expect(belowHalf).toEqual({
      suggestedUnitPriceCents: 0,
      suggestedTotalValueCents: 0,
      deltaVsPreviousBps: -10_000,
    });

    // Alta precisión (8 decimales en unidades × 3 decimales en precio con redondeo unitario)
    const highPrecision = MonthlyCloseValuationSuggester.calculateValuation({
      infoUnits: "10.12345678",
      closePrice: "136.425",
      previousValueCents: 150_000,
    });
    expect(highPrecision).toEqual({
      suggestedUnitPriceCents: 13_643,
      suggestedTotalValueCents: 138_109,
      deltaVsPreviousBps: -793,
    });
  });

  it("lanza ValidationError si el producto desborda Number.MAX_SAFE_INTEGER", () => {
    expect(() =>
      MonthlyCloseValuationSuggester.calculateValuation({
        infoUnits: "999999999999",
        closePrice: "999999999",
        previousValueCents: 100_000,
      }),
    ).toThrow(ValidationError);
  });

  it("particiona vehículos deduplicando tickers y excluyendo sin ticker o sin participaciones positivas", () => {
    const vehicles: MonthlyCloseVehicleCandidate[] = [
      {
        vehicleId: VEHICLE_EUR_1,
        vehicleName: "VWCE Broker A",
        institution: "DEGIRO",
        yahooTicker: "vwce.de",
        infoUnits: "45.2000",
        previousValueCents: 600_000,
      },
      {
        vehicleId: VEHICLE_EUR_2,
        vehicleName: "VWCE Broker B",
        institution: "IBKR",
        yahooTicker: "VWCE.DE",
        infoUnits: "10",
        previousValueCents: 130_000,
      },
      {
        vehicleId: VEHICLE_NO_TICKER,
        vehicleName: "Fondo Sin Ticker",
        institution: "MyInvestor",
        yahooTicker: null,
        infoUnits: "20",
        previousValueCents: 100_000,
      },
      {
        vehicleId: VEHICLE_NO_UNITS,
        vehicleName: "ETF Sin Participaciones",
        institution: "MyInvestor",
        yahooTicker: "IWDA.AS",
        infoUnits: null,
        previousValueCents: 100_000,
      },
      {
        vehicleId: VEHICLE_ZERO_UNITS,
        vehicleName: "ETF Con Cero Participaciones",
        institution: "MyInvestor",
        yahooTicker: "IWDA.AS",
        infoUnits: "0.0000",
        previousValueCents: 0,
      },
    ];

    const partitioned =
      MonthlyCloseValuationSuggester.partitionVehicles(vehicles);

    expect(partitioned.uniqueTickers).toEqual(["VWCE.DE"]);
    expect(partitioned.fetchCandidates).toHaveLength(2);
    expect(partitioned.immediateExclusions).toHaveLength(3);
    expect(partitioned.immediateExclusions.map((e) => e.reason)).toEqual([
      "missing_yahoo_ticker",
      "missing_info_units",
      "missing_info_units",
    ]);
  });

  it("aplica filtro estricto EUR, selecciona el último día hábil del rango y aísla errores por ticker", () => {
    const vehicles: MonthlyCloseVehicleCandidate[] = [
      {
        vehicleId: VEHICLE_EUR_1,
        vehicleName: "Vanguard All-World",
        institution: "DEGIRO",
        yahooTicker: "VWCE.DE",
        infoUnits: "45.2000",
        previousValueCents: 600_000,
      },
      {
        vehicleId: VEHICLE_USD,
        vehicleName: "SPDR S&P 500",
        institution: "IBKR",
        yahooTicker: "SPY",
        infoUnits: "12.5",
        previousValueCents: 500_000,
      },
      {
        vehicleId: VEHICLE_NO_DATA,
        vehicleName: "Fondo Sin Cotización",
        institution: "MyInvestor",
        yahooTicker: "NODATA.DE",
        infoUnits: "5",
        previousValueCents: 50_000,
      },
      {
        vehicleId: VEHICLE_ERROR,
        vehicleName: "ETF Error Yahoo",
        institution: "DEGIRO",
        yahooTicker: "BROKEN.DE",
        infoUnits: "3",
        previousValueCents: 30_000,
      },
      {
        vehicleId: VEHICLE_NO_TICKER,
        vehicleName: "Plan Pensiones",
        institution: "Indexa",
        yahooTicker: null,
        infoUnits: "100",
        previousValueCents: 200_000,
      },
    ];

    const outcomesByTicker = new Map<string, VehicleTickerFetchOutcome>([
      [
        "VWCE.DE",
        {
          ok: true,
          series: {
            meta: {
              symbol: "VWCE.DE",
              shortName: "VWCE",
              exchangeName: "GER",
              currency: "EUR",
            },
            quotes: [
              { date: "2026-10-30", closePrice: "129.00" },
              { date: "2026-11-15", closePrice: "134.10" },
              { date: "2026-11-30", closePrice: "136.42" },
              { date: "2026-12-01", closePrice: "140.00" },
            ],
          },
        },
      ],
      [
        "SPY",
        {
          ok: true,
          series: {
            meta: {
              symbol: "SPY",
              shortName: "SPY",
              exchangeName: "PCX",
              currency: "USD",
            },
            quotes: [{ date: "2026-11-30", closePrice: "590.50" }],
          },
        },
      ],
      [
        "NODATA.DE",
        {
          ok: true,
          series: {
            meta: {
              symbol: "NODATA.DE",
              shortName: "No Data",
              exchangeName: "GER",
              currency: "EUR",
            },
            quotes: [{ date: "2026-10-30", closePrice: "100.00" }],
          },
        },
      ],
      [
        "BROKEN.DE",
        {
          ok: false,
          errorMessage: "Yahoo Finance no respondió a tiempo.",
        },
      ],
    ]);

    const response = MonthlyCloseValuationSuggester.buildResponse({
      yearMonth: "2026-11",
      isPartialMonth: false,
      fromDate: "2026-11-01",
      toDate: "2026-11-30",
      vehicles,
      outcomesByTicker,
    });

    const validated =
      SuggestMonthlyCloseValuationsResponseSchema.parse(response);
    expect(validated.priceMode).toBe("raw");
    expect(validated.eligibleCount).toBe(1);
    expect(validated.excludedCount).toBe(4);
    expect(validated.suggestions).toEqual([
      {
        vehicleId: VEHICLE_EUR_1,
        vehicleName: "Vanguard All-World",
        institution: "DEGIRO",
        yahooTicker: "VWCE.DE",
        currency: "EUR",
        lastTradingDate: "2026-11-30",
        infoUnits: "45.2000",
        closePrice: "136.42",
        suggestedUnitPriceCents: 13_642,
        suggestedTotalValueCents: 616_618,
        previousValueCents: 600_000,
        deltaVsPreviousBps: 277,
      },
    ]);

    const excludedById = new Map(
      validated.excluded.map((item) => [item.vehicleId, item]),
    );
    expect(excludedById.get(VEHICLE_USD)).toMatchObject({
      reason: "non_eur_currency",
      currency: "USD",
      message: "Excluido: cotiza en USD",
    });
    expect(excludedById.get(VEHICLE_NO_DATA)).toMatchObject({
      reason: "no_market_data",
      currency: "EUR",
    });
    expect(excludedById.get(VEHICLE_ERROR)).toMatchObject({
      reason: "provider_error",
      message: "Yahoo Finance no respondió a tiempo.",
    });
    expect(excludedById.get(VEHICLE_NO_TICKER)).toMatchObject({
      reason: "missing_yahoo_ticker",
      yahooTicker: null,
    });
  });
});
