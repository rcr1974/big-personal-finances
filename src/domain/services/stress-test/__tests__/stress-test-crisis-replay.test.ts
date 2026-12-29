import { describe, expect, it } from "vitest";
import { createCustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import { computeCompoundReturnBps } from "@/domain/services/quantitative/quantitative-math";
import type { ResolvedMonthlySeries } from "@/domain/services/quantitative/MonthlyReturnSeriesResolver";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { AnalyzedVehicleContext } from "../stress-test-aggregation";
import {
  STRESS_TEST_PROXY_CATALOG,
  SYSTEM_STRESS_EPISODES,
  getSystemMsciWorldEurMonthlySeries,
  mapCustomCrisisToEpisode,
} from "../stress-test-presets";
import {
  buildCrisisWindowMonths,
  evaluateCrisisReplay,
} from "../stress-test-crisis-replay";

const NOW_ISO = "2026-01-01T00:00:00.000Z";

function buildSeriesFromMap(
  instrumentId: string,
  entries: ReadonlyArray<readonly [string, number]>,
): ResolvedMonthlySeries {
  const points = entries.map(([yearMonth, returnBps]) => ({
    yearMonth,
    ym: YearMonth.parse(yearMonth),
    returnBps,
    origin: "stored" as const,
  }));
  return {
    instrumentId,
    points,
    monthsCount: points.length,
    hasMonthlyGaps: false,
    byYearMonth: new Map(entries),
  };
}

function makeVehicleContext(
  overrides: Partial<AnalyzedVehicleContext> = {},
): AnalyzedVehicleContext {
  return {
    vehicleId: "11111111-1111-4111-8111-111111111111",
    vehicleName: "ETF Global",
    vehicleType: "etf",
    institution: "iShares",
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

describe("stress-test-crisis-replay", () => {
  describe("presets catalog and fallback MSCI series calibration", () => {
    it("exposes 6 EUR proxies, 4 curated system episodes, and a contiguous 228-month fallback series", () => {
      expect(STRESS_TEST_PROXY_CATALOG).toHaveLength(6);
      expect(SYSTEM_STRESS_EPISODES.map((e) => e.id)).toEqual([
        "gfc_2007_2009",
        "correction_2018",
        "covid_2020",
        "inflation_rates_2022",
      ]);

      const series = getSystemMsciWorldEurMonthlySeries();
      expect(series.monthsCount).toBe(228);
      expect(series.hasMonthlyGaps).toBe(false);
      expect(series.points[0]?.yearMonth).toBe("2007-01");
      expect(series.points[series.points.length - 1]?.yearMonth).toBe("2025-12");

      // Check fallback series compounds consistently across the 4 curated crisis windows
      for (const episode of SYSTEM_STRESS_EPISODES) {
        const months = buildCrisisWindowMonths(
          episode.peakMonth,
          episode.troughMonth,
        );
        const returns = months.map((ym) => series.byYearMonth.get(ym) ?? 0);
        const compounded = computeCompoundReturnBps(returns);
        expect(compounded).not.toBeNull();
        expect(
          Math.abs((compounded ?? 0) - episode.msciWorldDrawdownBps),
        ).toBeLessThanOrEqual(5);
      }
    });
  });

  describe("buildCrisisWindowMonths", () => {
    it("builds [peakMonth.next()..troughMonth] for multi-month episodes and [peakMonth] for single-month", () => {
      expect(buildCrisisWindowMonths("2020-01", "2020-03")).toEqual([
        "2020-02",
        "2020-03",
      ]);
      expect(buildCrisisWindowMonths("2021-12", "2022-09")).toHaveLength(9);
      expect(buildCrisisWindowMonths("2021-12", "2022-09")[0]).toBe("2022-01");
      expect(buildCrisisWindowMonths("2020-03", "2020-03")).toEqual(["2020-03"]);
    });
  });

  describe("3-level cascade in crisis replay", () => {
    const covidEpisode = SYSTEM_STRESS_EPISODES.find(
      (e) => e.id === "covid_2020",
    )!;

    it("uses real_data only when linked series covers 100% of crisis window months", () => {
      const fullSeries = buildSeriesFromMap("inst-full", [
        ["2020-02", -1000],
        ["2020-03", -1000],
      ]); // compound: (0.9 * 0.9 - 1) = -19.00% = -1900 bps
      const partialSeries = buildSeriesFromMap("inst-partial", [
        ["2020-02", -1000],
        // missing 2020-03
      ]);

      const result = evaluateCrisisReplay({
        activeEpisode: covidEpisode,
        allEpisodes: SYSTEM_STRESS_EPISODES,
        vehicles: [
          makeVehicleContext({
            vehicleId: "11111111-1111-4111-8111-111111111111",
            vehicleName: "Con histórico completo",
            diagnostics: {
              linkedAnalysisInstrumentId: "inst-full",
              commonMonthsCount: 24,
              downMonthsCount: 8,
              rSquaredBps: 8000,
              downsideCaptureBps: 9500,
              beta: 0.95,
            },
          }),
          makeVehicleContext({
            vehicleId: "22222222-2222-4222-8222-222222222222",
            vehicleName: "Con ventana incompleta",
            effectiveProxyKey: "mixed_balanced_eur",
            diagnostics: {
              linkedAnalysisInstrumentId: "inst-partial",
              commonMonthsCount: 24,
              downMonthsCount: 8,
              rSquaredBps: 8000,
              downsideCaptureBps: 7000,
              beta: 0.7,
            },
          }),
        ],
        positiveAccounts: [],
        seriesByInstrument: new Map([
          ["inst-full", fullSeries],
          ["inst-partial", partialSeries],
        ]),
      });

      const full = result.vehicles.find(
        (v) => v.vehicleId === "11111111-1111-4111-8111-111111111111",
      );
      const partial = result.vehicles.find(
        (v) => v.vehicleId === "22222222-2222-4222-8222-222222222222",
      );

      expect(full).toMatchObject({
        resolvedSource: "real_data",
        degradationReason: null,
        effectiveSensitivityBps: null,
        estimatedShockBps: -1900,
        estimatedImpactCents: -190_000,
      });

      expect(partial).toMatchObject({
        resolvedSource: "category_proxy",
        degradationReason: "incomplete_crisis_window",
        effectiveSensitivityBps: null,
        estimatedShockBps: -1190,
        estimatedImpactCents: -119_000,
      });
    });

    it("applies proxy and manual overrides and evaluates 2022 bond stress with MSCI/60-40 deltas", () => {
      const inflation2022 = SYSTEM_STRESS_EPISODES.find(
        (e) => e.id === "inflation_rates_2022",
      )!;
      const customCrisis = createCustomStressCrisis({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        userId: "user-1",
        name: "Crisis Eurozona 2011–2012",
        peakMonth: "2011-04",
        troughMonth: "2012-05",
        recoveryMonths: 14,
        msciWorldDrawdownBps: -1820,
        balanced6040DrawdownBps: -940,
        bondEurDrawdownBps: 310,
        cashEurDrawdownBps: 80,
        goldEurDrawdownBps: 1950,
        alternativesDrawdownBps: -1100,
        description: "Tensiones soberanas en Europa.",
        nowIso: NOW_ISO,
      });
      const customEpisode = mapCustomCrisisToEpisode(customCrisis);
      const allEpisodes = [...SYSTEM_STRESS_EPISODES, customEpisode];

      const result = evaluateCrisisReplay({
        activeEpisode: inflation2022,
        allEpisodes,
        vehicles: [
          makeVehicleContext({
            vehicleId: "11111111-1111-4111-8111-111111111111",
            vehicleName: "Bono EUR",
            bucketKey: "defensive_income",
            currentValueCents: 1_000_000,
            assumptionMode: "proxy",
            effectiveProxyKey: "bond_eur_aggregate", // -1640 bps in 2022
          }),
          makeVehicleContext({
            vehicleId: "22222222-2222-4222-8222-222222222222",
            vehicleName: "Oro manual",
            bucketKey: "alternatives_illiquid",
            currentValueCents: 1_000_000,
            assumptionMode: "manual",
            effectiveProxyKey: "gold_eur",
            assumption: {
              id: "99999999-9999-4999-8999-999999999999",
              vehicleId: "22222222-2222-4222-8222-222222222222",
              mode: "manual",
              proxyKey: "gold_eur",
              manualSensitivityBps: 1000,
              manualCrisisShockBps: 640, // +6.40%
              notes: "Cobertura real",
              updatedAt: NOW_ISO,
            },
          }),
        ],
        positiveAccounts: [
          {
            accountId: "acc-1",
            bucketKey: "safety_liquidity",
            currentValueCents: 2_000_000,
          },
        ],
        seriesByInstrument: new Map(),
      });

      // Portfolio: 4,000,000 cents. Impact: -164,000 + 64,000 = -100,000 (-250 bps = -2.50%)
      expect(result.analyzedPortfolioCents).toBe(4_000_000);
      expect(result.cashAccountsTotalCents).toBe(2_000_000);
      expect(result.estimatedImpactCents).toBe(-100_000);
      expect(result.estimatedDrawdownBps).toBe(-250);
      expect(result.postStressPortfolioCents).toBe(3_900_000);
      // vs MSCI World (-1670): -250 - (-1670) = +1420 bps better
      expect(result.deltaVsMsciWorldBps).toBe(1420);
      // vs 60/40 (-1560): -250 - (-1560) = +1310 bps better
      expect(result.deltaVsBalanced6040Bps).toBe(1310);

      // Episode summaries include all 5 episodes (4 system + 1 custom)
      expect(result.episodeSummaries).toHaveLength(5);
      const customSummary = result.episodeSummaries.find(
        (row) => row.episodeId === customEpisode.id,
      );
      expect(customSummary).toBeDefined();
      expect(customSummary?.isSystem).toBe(false);
      // In custom episode: bond (+310 -> +31,000) + manual (+640 -> +64,000) = +95,000 / 4,000,000 = +238 bps
      expect(customSummary?.portfolioImpactCents).toBe(95_000);
      expect(customSummary?.portfolioDrawdownBps).toBe(238);
      expect(customSummary?.deltaVsMsciWorldBps).toBe(2058);
      expect(customSummary?.deltaVsBalanced6040Bps).toBe(1178);
    });
  });
});
