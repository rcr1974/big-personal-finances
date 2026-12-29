import { describe, expect, it } from "vitest";
import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { ResolvedMonthlySeries } from "@/domain/services/quantitative/MonthlyReturnSeriesResolver";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  getSystemMsciWorldEurMonthlySeries,
  resolveDefaultProxyKey,
} from "../stress-test-presets";
import type { AnalyzedVehicleContext } from "../stress-test-aggregation";
import {
  STRESS_MIN_COMMON_MONTHS,
  STRESS_MIN_DOWN_MONTHS,
  STRESS_MIN_RSQUARED_BPS,
  computeVehicleDiagnostics,
  evaluateSensitivityScenario,
  resolveBenchmarkSeries,
} from "../stress-test-sensitivity";

const NOW_ISO = "2026-01-01T00:00:00.000Z";

function buildSeries(
  instrumentId: string,
  startYm: string,
  returnsBps: readonly number[],
): ResolvedMonthlySeries {
  let cursor = YearMonth.parse(startYm);
  const points = returnsBps.map((returnBps) => {
    const ym = cursor;
    const yearMonth = ym.toString();
    cursor = cursor.next();
    return {
      yearMonth,
      ym,
      returnBps,
      origin: "stored" as const,
    };
  });
  return {
    instrumentId,
    points,
    monthsCount: points.length,
    hasMonthlyGaps: false,
    byYearMonth: new Map(points.map((p) => [p.yearMonth, p.returnBps])),
  };
}

function makeVehicleContext(
  overrides: Partial<AnalyzedVehicleContext> = {},
): AnalyzedVehicleContext {
  return {
    vehicleId: "11111111-1111-4111-8111-111111111111",
    vehicleName: "Fondo Global Indexado",
    vehicleType: "fund",
    institution: "Vanguard",
    bucketKey: "liquid_growth",
    kidRiskLevel: 5,
    currentValueCents: 1_000_000,
    assumptionMode: "auto",
    effectiveProxyKey: "equity_global_eur",
    assumption: null,
    diagnostics: {
      linkedAnalysisInstrumentId: null,
      commonMonthsCount: 0,
      downMonthsCount: 0,
      rSquaredBps: null,
      downsideCaptureBps: null,
      beta: null,
    },
    ...overrides,
  };
}

describe("stress-test-sensitivity", () => {
  describe("resolveDefaultProxyKey heuristic", () => {
    it("maps each patrimonial bucket deterministically", () => {
      expect(
        resolveDefaultProxyKey({
          bucketKey: "safety_liquidity",
          vehicleType: "fund",
          kidRiskLevel: 5,
        }),
      ).toBe("cash_money_market_eur");
      expect(
        resolveDefaultProxyKey({
          bucketKey: "defensive_income",
          vehicleType: "etf",
          kidRiskLevel: 6,
        }),
      ).toBe("bond_eur_aggregate");
      expect(
        resolveDefaultProxyKey({
          bucketKey: "liquid_growth",
          vehicleType: "fund",
          kidRiskLevel: 2,
        }),
      ).toBe("equity_global_eur");
      expect(
        resolveDefaultProxyKey({
          bucketKey: "alternatives_illiquid",
          vehicleType: "stock",
          kidRiskLevel: 7,
        }),
      ).toBe("alternatives_illiquid");
    });

    it("falls back to KID risk level and VehicleType when bucketKey is null", () => {
      const cases = [
        ["fund", 0, "cash_money_market_eur"],
        ["fund", 1, "cash_money_market_eur"],
        ["fund", 2, "bond_eur_aggregate"],
        ["fund", 3, "bond_eur_aggregate"],
        ["fund", 4, "mixed_balanced_eur"],
        ["fund", 5, "equity_global_eur"],
        ["pension_plan", null, "mixed_balanced_eur"],
        ["stock", null, "equity_global_eur"],
        ["etf", null, "equity_global_eur"],
      ] as const;

      for (const [vehicleType, kidRiskLevel, expected] of cases) {
        expect(
          resolveDefaultProxyKey({ bucketKey: null, vehicleType, kidRiskLevel }),
        ).toBe(expected);
      }
    });
  });

  describe("resolveBenchmarkSeries", () => {
    it("uses user MSCI World EUR series when >= 24 months are available", () => {
      const msciInstrument = createAnalysisInstrument({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        userId: "user-1",
        name: "MSCI World EUR",
        type: "index",
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
        nowIso: NOW_ISO,
      });
      const userReturns = Array.from({ length: 24 }, (_, i) =>
        i % 4 === 0 ? -300 : 200,
      );
      const userSeries = buildSeries(msciInstrument.id, "2023-01", userReturns);
      const resolved = resolveBenchmarkSeries(
        [msciInstrument],
        new Map([[msciInstrument.id, userSeries]]),
      );

      expect(resolved.source).toBe("user_monthly_series");
      expect(resolved.series.instrumentId).toBe(msciInstrument.id);
    });

    it("falls back to system reference series when user MSCI series has < 24 months or is missing", () => {
      const msciInstrument = createAnalysisInstrument({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        userId: "user-1",
        name: "MSCI World EUR",
        type: "index",
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
        nowIso: NOW_ISO,
      });
      const shortSeries = buildSeries(
        msciInstrument.id,
        "2024-01",
        Array.from({ length: 23 }, () => 100),
      );

      const fromShort = resolveBenchmarkSeries(
        [msciInstrument],
        new Map([[msciInstrument.id, shortSeries]]),
      );
      expect(fromShort.source).toBe("system_reference_series");
      expect(fromShort.series).toBe(getSystemMsciWorldEurMonthlySeries());

      const fromEmpty = resolveBenchmarkSeries([], new Map());
      expect(fromEmpty.source).toBe("system_reference_series");
      expect(fromEmpty.series.monthsCount).toBe(228);
    });
  });

  describe("3-level cascade and degradation thresholds", () => {
    it("uses real_data when commonMonths >= 24, downMonths >= 6, and R² >= 30%", () => {
      const benchmarkReturns = Array.from({ length: 24 }, (_, i) =>
        i % 4 === 0 ? -400 : 250,
      );
      // 6 down months, scaled at 80% downside capture with high R²
      const fundReturns = benchmarkReturns.map((r) => Math.round(r * 0.8));

      const benchmarkSeries = buildSeries("bench", "2023-01", benchmarkReturns);
      const fundSeries = buildSeries("inst-1", "2023-01", fundReturns);
      const diagnostics = computeVehicleDiagnostics({
        linkedInstrumentId: "inst-1",
        seriesByInstrument: new Map([["inst-1", fundSeries]]),
        benchmarkSeries,
      });

      expect(diagnostics.commonMonthsCount).toBe(STRESS_MIN_COMMON_MONTHS);
      expect(diagnostics.downMonthsCount).toBe(STRESS_MIN_DOWN_MONTHS);
      expect(diagnostics.rSquaredBps).toBeGreaterThanOrEqual(
        STRESS_MIN_RSQUARED_BPS,
      );
      expect(diagnostics.downsideCaptureBps).toBeGreaterThan(7500);
      expect(diagnostics.downsideCaptureBps).toBeLessThan(8500);

      const result = evaluateSensitivityScenario({
        shockBps: -2000,
        vehicles: [makeVehicleContext({ diagnostics })],
        positiveAccounts: [],
      });

      expect(result.vehicles[0]?.resolvedSource).toBe("real_data");
      expect(result.vehicles[0]?.degradationReason).toBeNull();
      expect(result.vehicles[0]?.effectiveSensitivityBps).toBe(
        diagnostics.downsideCaptureBps,
      );
      expect(result.sourceBreakdown.realDataCount).toBe(1);
    });

    it("degrades to category_proxy with insufficient_sample when commonMonths = 23 or downMonths = 5", () => {
      const bench23 = buildSeries(
        "bench",
        "2023-01",
        Array.from({ length: 23 }, (_, i) => (i % 3 === 0 ? -350 : 200)),
      );
      const inst23 = buildSeries(
        "inst-23",
        "2023-01",
        Array.from({ length: 23 }, (_, i) => (i % 3 === 0 ? -350 : 200)),
      );
      const diag23 = computeVehicleDiagnostics({
        linkedInstrumentId: "inst-23",
        seriesByInstrument: new Map([["inst-23", inst23]]),
        benchmarkSeries: bench23,
      });

      const bench5Down = buildSeries(
        "bench5",
        "2023-01",
        Array.from({ length: 24 }, (_, i) => (i < 5 ? -300 : 180)),
      );
      const inst5Down = buildSeries(
        "inst-5d",
        "2023-01",
        Array.from({ length: 24 }, (_, i) => (i < 5 ? -300 : 180)),
      );
      const diag5Down = computeVehicleDiagnostics({
        linkedInstrumentId: "inst-5d",
        seriesByInstrument: new Map([["inst-5d", inst5Down]]),
        benchmarkSeries: bench5Down,
      });

      const res = evaluateSensitivityScenario({
        shockBps: -2000,
        vehicles: [
          makeVehicleContext({
            vehicleId: "11111111-1111-4111-8111-111111111111",
            diagnostics: diag23,
          }),
          makeVehicleContext({
            vehicleId: "22222222-2222-4222-8222-222222222222",
            diagnostics: diag5Down,
          }),
        ],
        positiveAccounts: [],
      });

      const v23 = res.vehicles.find(
        (v) => v.vehicleId === "11111111-1111-4111-8111-111111111111",
      );
      const v5d = res.vehicles.find(
        (v) => v.vehicleId === "22222222-2222-4222-8222-222222222222",
      );

      expect(v23?.resolvedSource).toBe("category_proxy");
      expect(v23?.degradationReason).toBe("insufficient_sample");
      expect(v23?.diagnostics.commonMonthsCount).toBe(23);
      expect(v23?.diagnostics.rSquaredBps).toBe(10000);

      expect(v5d?.resolvedSource).toBe("category_proxy");
      expect(v5d?.degradationReason).toBe("insufficient_sample");
      expect(v5d?.diagnostics.commonMonthsCount).toBe(24);
      expect(v5d?.diagnostics.downMonthsCount).toBe(5);
    });

    it("degrades to category_proxy with low_r_squared when R² < 30% while keeping diagnostics visible", () => {
      const res = evaluateSensitivityScenario({
        shockBps: -2000,
        vehicles: [
          makeVehicleContext({
            effectiveProxyKey: "bond_eur_aggregate",
            diagnostics: {
              linkedAnalysisInstrumentId:
                "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
              commonMonthsCount: 36,
              downMonthsCount: 12,
              rSquaredBps: 2999,
              downsideCaptureBps: 4500,
              beta: 0.35,
            },
          }),
        ],
        positiveAccounts: [],
      });

      const v = res.vehicles[0];
      expect(v?.resolvedSource).toBe("category_proxy");
      expect(v?.degradationReason).toBe("low_r_squared");
      expect(v?.effectiveSensitivityBps).toBe(2000); // bond_eur_aggregate default
      expect(v?.estimatedShockBps).toBe(-400);
      expect(v?.diagnostics.rSquaredBps).toBe(2999);
      expect(v?.diagnostics.downsideCaptureBps).toBe(4500);
    });

    it("handles no_analysis_instrument, missing_capture_ratio, forced_proxy, and manual_override", () => {
      const result = evaluateSensitivityScenario({
        shockBps: -2000,
        vehicles: [
          makeVehicleContext({
            vehicleId: "11111111-1111-4111-8111-111111111111",
            vehicleName: "Sin vínculo",
            assumptionMode: "auto",
            effectiveProxyKey: "mixed_balanced_eur",
          }),
          makeVehicleContext({
            vehicleId: "22222222-2222-4222-8222-222222222222",
            vehicleName: "Sin capture ratio",
            assumptionMode: "auto",
            effectiveProxyKey: "gold_eur",
            diagnostics: {
              linkedAnalysisInstrumentId:
                "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
              commonMonthsCount: 30,
              downMonthsCount: 10,
              rSquaredBps: 6000,
              downsideCaptureBps: null,
              beta: 0.7,
            },
          }),
          makeVehicleContext({
            vehicleId: "33333333-3333-4333-8333-333333333333",
            vehicleName: "Proxy forzado",
            assumptionMode: "proxy",
            effectiveProxyKey: "bond_eur_aggregate",
            diagnostics: {
              linkedAnalysisInstrumentId:
                "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
              commonMonthsCount: 48,
              downMonthsCount: 15,
              rSquaredBps: 9500,
              downsideCaptureBps: 10000,
              beta: 1.0,
            },
          }),
          makeVehicleContext({
            vehicleId: "44444444-4444-4444-8444-444444444444",
            vehicleName: "Cobertura manual",
            assumptionMode: "manual",
            effectiveProxyKey: "gold_eur",
            assumption: {
              id: "99999999-9999-4999-8999-999999999999",
              vehicleId: "44444444-4444-4444-8444-444444444444",
              mode: "manual",
              proxyKey: "gold_eur",
              manualSensitivityBps: -1500,
              manualCrisisShockBps: 1000,
              notes: "Cobertura inversa",
              updatedAt: NOW_ISO,
            },
          }),
        ],
        positiveAccounts: [],
      });

      const byId = new Map(result.vehicles.map((v) => [v.vehicleId, v]));

      expect(byId.get("11111111-1111-4111-8111-111111111111")).toMatchObject({
        resolvedSource: "category_proxy",
        degradationReason: "no_analysis_instrument",
        effectiveSensitivityBps: 6400,
        estimatedShockBps: -1280,
      });
      expect(byId.get("22222222-2222-4222-8222-222222222222")).toMatchObject({
        resolvedSource: "category_proxy",
        degradationReason: "missing_capture_ratio",
        effectiveSensitivityBps: 1000,
        estimatedShockBps: -200,
      });
      expect(byId.get("33333333-3333-4333-8333-333333333333")).toMatchObject({
        resolvedSource: "category_proxy",
        degradationReason: "forced_proxy",
        effectiveSensitivityBps: 2000,
        estimatedShockBps: -400,
      });
      expect(byId.get("44444444-4444-4444-8444-444444444444")).toMatchObject({
        resolvedSource: "manual_override",
        degradationReason: null,
        effectiveSensitivityBps: -1500,
        estimatedShockBps: 300,
        lossContributionBps: 0,
      });

      // Sorted by largest EUR loss first (-1280, -400, -200, +300)
      expect(result.vehicles.map((v) => v.vehicleId)).toEqual([
        "11111111-1111-4111-8111-111111111111",
        "33333333-3333-4333-8333-333333333333",
        "22222222-2222-4222-8222-222222222222",
        "44444444-4444-4444-8444-444444444444",
      ]);
      expect(result.sourceBreakdown).toEqual({
        realDataCount: 0,
        categoryProxyCount: 3,
        manualOverrideCount: 1,
        realDataValueCents: 0,
        categoryProxyValueCents: 3_000_000,
        manualOverrideValueCents: 1_000_000,
      });
    });

    it("flags high-risk contributors in defensive/safety buckets (>10% drop) and >=25% loss share", () => {
      const result = evaluateSensitivityScenario({
        shockBps: -2000,
        vehicles: [
          makeVehicleContext({
            vehicleId: "11111111-1111-4111-8111-111111111111",
            bucketKey: "defensive_income",
            currentValueCents: 500_000,
            assumptionMode: "manual",
            assumption: {
              id: "aaaa1111-1111-4111-8111-111111111111",
              vehicleId: "11111111-1111-4111-8111-111111111111",
              mode: "manual",
              proxyKey: "bond_eur_aggregate",
              manualSensitivityBps: 6000, // -12% shock in defensive bucket -> high risk even if <25% loss share
              manualCrisisShockBps: -1200,
              notes: null,
              updatedAt: NOW_ISO,
            },
          }),
          makeVehicleContext({
            vehicleId: "22222222-2222-4222-8222-222222222222",
            bucketKey: "liquid_growth",
            currentValueCents: 5_000_000,
            effectiveProxyKey: "equity_global_eur", // -20% = -1,000,000 cents (>25% loss share)
          }),
          makeVehicleContext({
            vehicleId: "33333333-3333-4333-8333-333333333333",
            bucketKey: "defensive_income",
            currentValueCents: 500_000,
            effectiveProxyKey: "bond_eur_aggregate", // -4% shock, small loss share -> NOT high risk
          }),
        ],
        positiveAccounts: [],
      });

      const byId = new Map(result.vehicles.map((v) => [v.vehicleId, v]));
      expect(
        byId.get("11111111-1111-4111-8111-111111111111")?.isHighRiskContributor,
      ).toBe(true);
      expect(
        byId.get("22222222-2222-4222-8222-222222222222")?.isHighRiskContributor,
      ).toBe(true);
      expect(
        byId.get("33333333-3333-4333-8333-333333333333")?.isHighRiskContributor,
      ).toBe(false);
    });
  });
});
