import { describe, expect, it } from "vitest";
import { BackupFileV6Schema } from "@/shared/contracts/backup.contract";
import { BucketAnnualPerformanceRowSchema } from "@/shared/contracts/buckets.contract";
import {
  CentsSchema,
  IsoDateSchema,
  YearMonthSchema,
} from "@/shared/contracts/common.contract";
import { SplitEventSchema } from "@/shared/contracts/dividends.contract";
import { UpdateGoalInputSchema } from "@/shared/contracts/goals.contract";
import {
  PreviewYahooRangeInputSchema,
  YahooSearchQuerySchema,
} from "@/shared/contracts/market-data.contract";
import { MonthlyClosePayloadSchema } from "@/shared/contracts/monthly-close.contract";
import {
  InfoUnitsSchema,
  ListVehiclesQuerySchema,
} from "@/shared/contracts/vehicles.contract";
import {
  SafeHttpsUrlSchema,
  isSafeHttpsUrl,
} from "@/shared/contracts/watchlist-fields.contract";
import { XRayOverlapQuerySchema } from "@/shared/contracts/xray.contract";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const ISO_NOW = "2026-11-15T10:00:00.000Z";

function buildEmptyV6Backup() {
  return {
    schemaVersion: 6 as const,
    exportedAt: ISO_NOW,
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR" as const,
        anomalyThresholdPct: 25,
        anomalyAlertsEnabled: true,
      },
      accounts: [],
      monthlyFlows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      goals: [],
      analysisInstruments: [],
      instrumentAnnualReturns: [],
      instrumentMonthlyReturns: [],
      watchlistInstruments: [],
      watchlistLinks: [],
      watchlistTags: [],
      watchlistAnnualReturns: [],
      watchlistMonthlyReturns: [],
      bucketTargets: [],
      instrumentXraySnapshots: [],
      instrumentDividendSnapshots: [],
    },
  };
}

describe("Contratos Zod — Límites anti-DoS y validación estricta (Bloque 3)", () => {
  it("acota YearMonthSchema e IsoDateSchema a los años 1970..2100", () => {
    expect(YearMonthSchema.safeParse("1970-01").success).toBe(true);
    expect(YearMonthSchema.safeParse("2100-12").success).toBe(true);
    expect(YearMonthSchema.safeParse("0001-01").success).toBe(false);
    expect(YearMonthSchema.safeParse("1969-12").success).toBe(false);
    expect(YearMonthSchema.safeParse("2101-01").success).toBe(false);
    expect(YearMonthSchema.safeParse("9999-12").success).toBe(false);

    expect(IsoDateSchema.safeParse("1970-01-01").success).toBe(true);
    expect(IsoDateSchema.safeParse("2100-12-31").success).toBe(true);
    expect(IsoDateSchema.safeParse("0001-01-01").success).toBe(false);
    expect(IsoDateSchema.safeParse("1969-12-31").success).toBe(false);
    expect(IsoDateSchema.safeParse("2101-01-01").success).toBe(false);
    expect(IsoDateSchema.safeParse("9999-12-31").success).toBe(false);
  });

  it("acota CentsSchema a ±100_000_000_000_000 para evitar desbordamiento al sumar", () => {
    expect(CentsSchema.safeParse(100_000_000_000_000).success).toBe(true);
    expect(CentsSchema.safeParse(-100_000_000_000_000).success).toBe(true);
    expect(CentsSchema.safeParse(100_000_000_000_001).success).toBe(false);
    expect(CentsSchema.safeParse(-100_000_000_000_001).success).toBe(false);
    expect(CentsSchema.safeParse(Number.MAX_SAFE_INTEGER).success).toBe(false);
  });

  it("acota InfoUnitsSchema (<=24 chars, <=15 enteros) y filtros de búsqueda de vehículos (<=100 chars)", () => {
    expect(InfoUnitsSchema.safeParse("123456789012345.12345678").success).toBe(
      true,
    );
    expect(InfoUnitsSchema.safeParse("1".repeat(16)).success).toBe(false);
    expect(InfoUnitsSchema.safeParse("9".repeat(30)).success).toBe(false);

    expect(
      ListVehiclesQuerySchema.safeParse({ search: "a".repeat(100) }).success,
    ).toBe(true);
    expect(
      ListVehiclesQuerySchema.safeParse({ search: "a".repeat(101) }).success,
    ).toBe(false);
    expect(
      ListVehiclesQuerySchema.safeParse({ institution: "b".repeat(101) })
        .success,
    ).toBe(false);
  });

  it("impone límites máximos en BackupFileV6Schema y recorta cadenas obligatorias", () => {
    const base = buildEmptyV6Backup();
    expect(BackupFileV6Schema.safeParse(base).success).toBe(true);

    // appVersion > 32 o solo espacios
    expect(
      BackupFileV6Schema.safeParse({ ...base, appVersion: "1".repeat(33) })
        .success,
    ).toBe(false);
    expect(
      BackupFileV6Schema.safeParse({ ...base, appVersion: "   " }).success,
    ).toBe(false);

    // accounts > 500
    const account = {
      id: UUID_1,
      name: "Cuenta",
      institution: "BBVA",
      type: "checking" as const,
      initialBalanceCents: 0,
      startMonth: "2026-01",
      bucketKey: null,
      kidRiskLevel: null,
      archivedAt: null,
      createdAt: ISO_NOW,
      updatedAt: ISO_NOW,
    };
    expect(
      BackupFileV6Schema.safeParse({
        ...base,
        data: {
          ...base.data,
          accounts: Array.from({ length: 501 }, () => account),
        },
      }).success,
    ).toBe(false);

    // name solo espacios en backup account
    expect(
      BackupFileV6Schema.safeParse({
        ...base,
        data: {
          ...base.data,
          accounts: [{ ...account, name: "   " }],
        },
      }).success,
    ).toBe(false);

    // goal scopeIds > 100 o elemento > 64 chars
    const goal = {
      id: UUID_1,
      year: 2026,
      name: "Meta",
      type: "annual_savings" as const,
      scope: "accounts" as const,
      scopeIds: Array.from({ length: 101 }, () => UUID_1),
      targetCents: 100_000,
      priorAccumulatedCents: 0,
      createdAt: ISO_NOW,
      updatedAt: ISO_NOW,
    };
    expect(
      BackupFileV6Schema.safeParse({
        ...base,
        data: { ...base.data, goals: [goal] },
      }).success,
    ).toBe(false);

    expect(
      BackupFileV6Schema.safeParse({
        ...base,
        data: {
          ...base.data,
          goals: [{ ...goal, scopeIds: ["x".repeat(65)] }],
        },
      }).success,
    ).toBe(false);

    // dividends > 2000 y splits > 200
    const divSnapshot = {
      id: UUID_1,
      scope: "analysis" as const,
      analysisInstrumentId: UUID_1,
      watchlistInstrumentId: null,
      yahooTicker: "VWCE.DE",
      currency: "EUR",
      fromDate: "2020-01-01",
      toDate: "2026-01-01",
      dividends: Array.from({ length: 2001 }, () => ({
        date: "2025-06-01",
        amount: "1.25",
      })),
      splits: [],
      fetchedAt: ISO_NOW,
      updatedAt: ISO_NOW,
    };
    expect(
      BackupFileV6Schema.safeParse({
        ...base,
        data: { ...base.data, instrumentDividendSnapshots: [divSnapshot] },
      }).success,
    ).toBe(false);

    expect(
      BackupFileV6Schema.safeParse({
        ...base,
        data: {
          ...base.data,
          instrumentDividendSnapshots: [
            {
              ...divSnapshot,
              dividends: [],
              splits: Array.from({ length: 201 }, () => ({
                date: "2024-01-01",
                numerator: 2,
                denominator: 1,
                splitRatio: "2:1",
              })),
            },
          ],
        },
      }).success,
    ).toBe(false);
  });

  it("acota MonthlyClosePayloadSchema (<=500), XRayOverlapQuerySchema (<=50), PreviewYahooRange mensual (<=600 meses), GoalScopeIds y SplitEvent", () => {
    const flow = {
      accountId: UUID_1,
      incomeCents: 0,
      expenseCents: 0,
      adjustmentCents: 0,
    };
    expect(
      MonthlyClosePayloadSchema.safeParse({
        yearMonth: "2026-01",
        flows: Array.from({ length: 501 }, () => flow),
        valuations: [],
      }).success,
    ).toBe(false);

    const val = { vehicleId: UUID_1, totalValueCents: 0 };
    expect(
      MonthlyClosePayloadSchema.safeParse({
        yearMonth: "2026-01",
        flows: [],
        valuations: Array.from({ length: 501 }, () => val),
      }).success,
    ).toBe(false);

    // XRayOverlap > 50 instrumentIds
    const fiftyOne = Array.from({ length: 51 }, () => UUID_1).join(",");
    expect(
      XRayOverlapQuerySchema.safeParse({ instrumentIds: fiftyOne }).success,
    ).toBe(false);

    // PreviewYahooRange mensual > 600 meses (1970-01..2020-01 = 601 meses)
    expect(
      PreviewYahooRangeInputSchema.safeParse({
        scope: "analysis",
        instrumentId: UUID_1,
        yahooTicker: "VWCE.DE",
        granularity: "monthly",
        fromMonth: "1970-01",
        toMonth: "2020-01",
      }).success,
    ).toBe(false);

    expect(
      PreviewYahooRangeInputSchema.safeParse({
        scope: "analysis",
        instrumentId: UUID_1,
        yahooTicker: "VWCE.DE",
        granularity: "monthly",
        fromMonth: "1970-01",
        toMonth: "2019-12", // exactamente 600 meses
      }).success,
    ).toBe(true);

    // GoalScopeIds elemento > 64 chars
    expect(
      UpdateGoalInputSchema.safeParse({ scopeIds: ["a".repeat(65)] }).success,
    ).toBe(false);

    // SplitEventSchema extremos
    expect(
      SplitEventSchema.safeParse({
        date: "2024-01-01",
        numerator: 1e308,
        denominator: 1,
        splitRatio: "1e308:1",
      }).success,
    ).toBe(false);
    expect(
      SplitEventSchema.safeParse({
        date: "2024-01-01",
        numerator: 1,
        denominator: 1e-9,
        splitRatio: "1:0",
      }).success,
    ).toBe(false);
  });

  it("exige allowlist positivo en YahooSearchQuerySchema y formato estricto https:// sin barras invertidas en isSafeHttpsUrl", () => {
    for (const badQuery of [
      "VWCE;DROP TABLE",
      'VWCE"quote',
      "VWCE`cmd`",
      "VWCE$env",
      "VWCE|pipe",
      "VWCE\u202Ebidi",
      "ftp:evil",
    ]) {
      expect(
        YahooSearchQuerySchema.safeParse({ q: badQuery }).success,
        `Debería rechazar query: ${JSON.stringify(badQuery)}`,
      ).toBe(false);
    }

    expect(isSafeHttpsUrl("https:example.com")).toBe(false);
    expect(isSafeHttpsUrl("https:\\\\example.com")).toBe(false);
    expect(isSafeHttpsUrl("https://example.com\\path")).toBe(false);
    expect(SafeHttpsUrlSchema.safeParse("https:example.com").success).toBe(
      false,
    );
    expect(SafeHttpsUrlSchema.parse("  HTTPS://Example.COM/path  ")).toBe(
      "https://example.com/path",
    );
  });

  it("acepta años desde 1970 en BucketAnnualPerformanceRowSchema para alinearse con YearMonthSchema", () => {
    const emptyCell = {
      gainLossCents: 0,
      returnBps: null,
      endingValueCents: 0,
      hasEstimatedValues: false,
    };
    expect(
      BucketAnnualPerformanceRowSchema.safeParse({
        year: 1999,
        isYtd: false,
        asOfMonth: "1999-12",
        byBucket: {
          safety_liquidity: emptyCell,
          defensive_income: emptyCell,
          liquid_growth: emptyCell,
          alternatives_illiquid: emptyCell,
          unassigned: emptyCell,
        },
        total: emptyCell,
      }).success,
    ).toBe(true);
  });
});
