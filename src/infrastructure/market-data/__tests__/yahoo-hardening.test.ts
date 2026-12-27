import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  MAX_DAILY_SERIES_SPAN_YEARS,
  MAX_QUOTES,
  mapChartQuotes,
  normalizeOptionalString,
  validateDailySeriesQuery,
} from "@/infrastructure/market-data/yahoo-chart.helpers";
import {
  MAX_DIVIDEND_EVENTS,
  MAX_SPLIT_EVENTS,
  mapChartDividends,
  mapChartSplits,
} from "@/infrastructure/market-data/yahoo-events.helpers";
import { mapQuoteSummaryToProfile } from "@/infrastructure/market-data/yahoo-summary-profile.helpers";
import {
  MAX_RAW_HOLDINGS,
  MAX_RAW_SECTORS,
  mapQuoteSummaryToXRay,
} from "@/infrastructure/market-data/yahoo-summary-xray.helpers";

describe("Hardening de helpers de Yahoo Finance (SEC-08 / SEC-22)", () => {
  it("limpia caracteres de control C0, DEL, C1 y BiDi overrides en normalizeOptionalString", () => {
    const raw = "  \u0000Vanguard\u001F \u0085FTSE\u009F \u202EAll-World\u2066\u2069\u007F  ";
    expect(normalizeOptionalString(raw, 120)).toBe("Vanguard FTSE All-World");
    expect(normalizeOptionalString("\u0000\u202E\u0085   ", 120)).toBeNull();
  });

  it("rechaza consultas diarias con rango superior a 50 años en validateDailySeriesQuery", () => {
    expect(MAX_DAILY_SERIES_SPAN_YEARS).toBe(50);
    expect(() =>
      validateDailySeriesQuery({
        symbol: "VWCE.DE",
        fromDate: "1970-01-01",
        toDate: "2025-12-31",
      }),
    ).toThrow(ValidationError);

    expect(
      validateDailySeriesQuery({
        symbol: "VWCE.DE",
        fromDate: "1976-01-01",
        toDate: "2025-12-31",
      }).symbol,
    ).toBe("VWCE.DE");
  });

  it("impone tope duro MAX_QUOTES en mapChartQuotes", () => {
    expect(MAX_QUOTES).toBe(20_000);
    const oversized = Array.from({ length: MAX_QUOTES + 50 }, (_, index) => ({
      date: new Date(Date.UTC(2020, 0, 1 + (index % 365))),
      adjclose: 100 + (index % 10),
    }));
    const mapped = mapChartQuotes(oversized);
    expect(mapped).toHaveLength(MAX_QUOTES);
  });

  it("impone topes duros MAX_DIVIDEND_EVENTS y MAX_SPLIT_EVENTS en mapChartDividends y mapChartSplits", () => {
    expect(MAX_DIVIDEND_EVENTS).toBe(2_000);
    expect(MAX_SPLIT_EVENTS).toBe(200);

    const rawDividends = Array.from(
      { length: MAX_DIVIDEND_EVENTS + 25 },
      () => ({
        date: new Date("2025-06-15T00:00:00.000Z"),
        amount: 0.5,
      }),
    );
    expect(
      mapChartDividends(rawDividends, "2025-01-01", "2025-12-31"),
    ).toHaveLength(MAX_DIVIDEND_EVENTS);

    const rawSplits = Array.from({ length: MAX_SPLIT_EVENTS + 25 }, () => ({
      date: new Date("2025-06-15T00:00:00.000Z"),
      numerator: 2,
      denominator: 1,
      splitRatio: "2:1",
    }));
    expect(
      mapChartSplits(rawSplits, "2025-01-01", "2025-12-31"),
    ).toHaveLength(MAX_SPLIT_EVENTS);
  });

  it("limpia caracteres C1 y BiDi y acota escaneo en sanitizeDescription (mapQuoteSummaryToProfile)", () => {
    const hugeDescription =
      "Inicio\tOK\nLínea 2\u0085\u202E\u2066texto\u2069 " + "A".repeat(100_000);
    const profile = mapQuoteSummaryToProfile({
      summaryProfile: {
        longBusinessSummary: hugeDescription,
      },
    });
    expect(profile.description).not.toBeNull();
    expect(profile.description?.length).toBeLessThanOrEqual(2000);
    expect(profile.description).toContain("Inicio\tOK\nLínea 2texto");
    expect(profile.description).not.toContain("\u202E");
    expect(profile.description).not.toContain("\u0085");
  });

  it("impone topes MAX_RAW_HOLDINGS y MAX_RAW_SECTORS en mapQuoteSummaryToXRay", () => {
    expect(MAX_RAW_HOLDINGS).toBe(100);
    expect(MAX_RAW_SECTORS).toBe(50);

    const rawHoldings = Array.from({ length: MAX_RAW_HOLDINGS + 20 }, (_, i) => ({
      symbol: `S${i}`,
      holdingName: `Holding ${i}`,
      // Los primeros 100 tienen peso menor; los 20 últimos (más allá del tope) tienen peso mayor y NO deben procesarse
      holdingPercent: i < MAX_RAW_HOLDINGS ? 0.005 : 0.5,
    }));

    const rawSectorWeightings = Array.from(
      { length: MAX_RAW_SECTORS + 10 },
      (_, i) => (i < MAX_RAW_SECTORS ? { technology: 0.01 } : { energy: 0.9 }),
    );

    const xray = mapQuoteSummaryToXRay({
      topHoldings: {
        holdings: rawHoldings,
        sectorWeightings: rawSectorWeightings,
      },
    });

    expect(xray.topHoldings).toHaveLength(10);
    expect(xray.topHoldings.every((h) => h.weightBps === 50)).toBe(true);
    expect(xray.sectorWeights).toEqual([{ sector: "technology", weightBps: 5000 }]);
  });
});
