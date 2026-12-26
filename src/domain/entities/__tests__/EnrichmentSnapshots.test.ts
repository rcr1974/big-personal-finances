import { describe, expect, it } from "vitest";
import { createInstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import { createInstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import {
  createWatchlistInstrument,
  updateWatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";
import { ValidationError } from "@/domain/errors/DomainError";

const USER_ID = "local-user";
const INST_ID = "11111111-1111-4111-8111-111111111111";
const SNAP_ID = "22222222-2222-4222-8222-222222222222";
const NOW_ISO = "2026-11-15T10:00:00.000Z";

describe("Entidades Spec 19 (S49): WatchlistInstrument +4, XRaySnapshot y DividendSnapshot", () => {
  it("WatchlistInstrument crea y actualiza category, aumMillions, aumCurrency y dividendYieldBps con invariantes", () => {
    const created = createWatchlistInstrument({
      id: INST_ID,
      userId: USER_ID,
      name: "Vanguard FTSE All-World",
      type: "etf",
      category: "  Renta Variable Global  ",
      aumMillions: 29450,
      aumCurrency: " eur ",
      dividendYieldBps: 165,
      nowIso: NOW_ISO,
    });

    expect(created.category).toBe("Renta Variable Global");
    expect(created.aumMillions).toBe(29450);
    expect(created.aumCurrency).toBe("EUR");
    expect(created.dividendYieldBps).toBe(165);

    const updated = updateWatchlistInstrument(
      created,
      {
        category: "Global Large-Cap Blend",
        aumMillions: 31200,
        aumCurrency: "usd",
        dividendYieldBps: 0,
      },
      "2026-11-16T10:00:00.000Z",
    );
    expect(updated.category).toBe("Global Large-Cap Blend");
    expect(updated.aumMillions).toBe(31200);
    expect(updated.aumCurrency).toBe("USD");
    expect(updated.dividendYieldBps).toBe(0);

    expect(() =>
      createWatchlistInstrument({
        id: INST_ID,
        userId: USER_ID,
        name: "Negativo",
        type: "etf",
        aumMillions: -5,
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createWatchlistInstrument({
        id: INST_ID,
        userId: USER_ID,
        name: "Yield fuera rango",
        type: "etf",
        dividendYieldBps: 100_001,
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });

  it("InstrumentXRaySnapshot exige XOR estricto entre scope y FKs, normaliza ticker y ordena holdings/sectores", () => {
    const snapshot = createInstrumentXRaySnapshot({
      id: SNAP_ID,
      userId: USER_ID,
      scope: "analysis",
      analysisInstrumentId: INST_ID,
      watchlistInstrumentId: null,
      yahooTicker: " vwce.de ",
      coverageStatus: "full",
      stockBps: 9840,
      bondBps: 0,
      cashBps: 120,
      otherBps: 40,
      peHundredths: 2145,
      pbHundredths: 320,
      peCategoryHundredths: 2010,
      pbCategoryHundredths: 295,
      topHoldings: [
        { symbol: "msft", name: "Microsoft Corp.", weightBps: 380 },
        { symbol: "aapl", name: "Apple Inc.", weightBps: 425 },
      ],
      sectorWeights: [
        { sector: "healthcare", weightBps: 1120 },
        { sector: "technology", weightBps: 2450 },
      ],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });

    expect(snapshot.yahooTicker).toBe("VWCE.DE");
    expect(snapshot.topHoldings[0]?.symbol).toBe("AAPL");
    expect(snapshot.sectorWeights[0]?.sector).toBe("technology");

    // Invariante XOR violado: scope analysis sin analysisInstrumentId o con ambos
    expect(() =>
      createInstrumentXRaySnapshot({
        id: SNAP_ID,
        userId: USER_ID,
        scope: "analysis",
        analysisInstrumentId: INST_ID,
        watchlistInstrumentId: INST_ID,
        yahooTicker: "VWCE.DE",
        coverageStatus: "unavailable",
        topHoldings: [],
        sectorWeights: [],
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createInstrumentXRaySnapshot({
        id: SNAP_ID,
        userId: USER_ID,
        scope: "watchlist",
        analysisInstrumentId: INST_ID,
        watchlistInstrumentId: null,
        yahooTicker: "VWCE.DE",
        coverageStatus: "unavailable",
        topHoldings: [],
        sectorWeights: [],
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    // Sectores duplicados
    expect(() =>
      createInstrumentXRaySnapshot({
        id: SNAP_ID,
        userId: USER_ID,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: INST_ID,
        yahooTicker: "VWCE.DE",
        coverageStatus: "partial",
        topHoldings: [],
        sectorWeights: [
          { sector: "technology", weightBps: 1000 },
          { sector: "technology", weightBps: 500 },
        ],
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });

  it("InstrumentDividendSnapshot exige XOR estricto, fromDate <= toDate y valida importes decimales exactos y splits", () => {
    const snapshot = createInstrumentDividendSnapshot({
      id: SNAP_ID,
      userId: USER_ID,
      scope: "watchlist",
      analysisInstrumentId: null,
      watchlistInstrumentId: INST_ID,
      yahooTicker: " vusa.as ",
      currency: " eur ",
      fromDate: "2020-01-01",
      toDate: "2026-11-15",
      dividends: [
        { date: "2025-09-18", amount: "0.312" },
        { date: "2025-03-20", amount: "0.285" },
      ],
      splits: [
        {
          date: "2022-06-06",
          numerator: 2,
          denominator: 1,
          splitRatio: "2:1",
        },
      ],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });

    expect(snapshot.yahooTicker).toBe("VUSA.AS");
    expect(snapshot.currency).toBe("EUR");
    expect(snapshot.dividends[0]?.date).toBe("2025-03-20");

    // Rango de fechas invertido
    expect(() =>
      createInstrumentDividendSnapshot({
        id: SNAP_ID,
        userId: USER_ID,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: INST_ID,
        yahooTicker: "VUSA.AS",
        currency: "EUR",
        fromDate: "2026-01-01",
        toDate: "2025-01-01",
        dividends: [],
        splits: [],
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    // Importe inválido
    expect(() =>
      createInstrumentDividendSnapshot({
        id: SNAP_ID,
        userId: USER_ID,
        scope: "analysis",
        analysisInstrumentId: INST_ID,
        watchlistInstrumentId: null,
        yahooTicker: "VUSA.AS",
        currency: "EUR",
        fromDate: "2020-01-01",
        toDate: "2026-11-15",
        dividends: [{ date: "2025-03-20", amount: "-0.5" }],
        splits: [],
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });
});
