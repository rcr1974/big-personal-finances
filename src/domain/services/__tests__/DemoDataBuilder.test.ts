import { describe, expect, it } from "vitest";
import type { Clock } from "@/domain/ports/Clock";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { BucketsCalculator } from "@/domain/services/BucketsCalculator";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  BackupFileSchema,
  BackupFileV10Schema,
} from "@/shared/contracts/backup.contract";
import { isSafeHttpsUrl } from "@/shared/contracts/watchlist.contract";

function makeClock(iso: string): Clock {
  const date = new Date(iso);
  return {
    now: () => new Date(date.getTime()),
    nowIso: () => date.toISOString(),
    todayIso: () => date.toISOString().slice(0, 10),
    currentYearMonth: () =>
      YearMonth.of(date.getUTCFullYear(), date.getUTCMonth() + 1),
  };
}

describe("DemoDataBuilder (dominio puro — patrimonio + análisis + watchlist S36)", () => {
  it("genera un escenario determinista completo (6 meses patrimonio + Análisis + Watchlist con 2 índices y 3 instrumentos)", () => {
    const clock = makeClock("2026-11-15T10:00:00.000Z");

    const first = DemoDataBuilder.build("user-demo-1", clock);
    const second = DemoDataBuilder.build("user-demo-1", clock);

    expect(first).toEqual(second);

    // Settings por defecto
    expect(first.settings).toEqual({
      userId: "user-demo-1",
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
      lastBackupAt: null,
      updatedAt: "2026-11-15T10:00:00.000Z",
    });

    // 3 cuentas activas (checking, savings, broker_cash)
    expect(first.accounts).toHaveLength(3);
    expect(first.accounts.map((a) => a.type)).toEqual([
      "checking",
      "savings",
      "broker_cash",
    ]);
    expect(first.accounts.every((a) => a.archivedAt === null)).toBe(true);
    expect(first.accounts.every((a) => a.startMonth === "2026-06")).toBe(true);

    // 4 vehículos activos (fund, etf, stock, pension_plan)
    expect(first.vehicles).toHaveLength(4);
    expect(first.vehicles.map((v) => v.type)).toEqual([
      "fund",
      "etf",
      "stock",
      "pension_plan",
    ]);
    expect(first.vehicles.every((v) => v.archivedAt === null)).toBe(true);
    expect(first.vehicles.every((v) => v.startMonth === "2026-06")).toBe(true);

    // 6 meses de monthly_flows (5 cerrados + mes actual abierto) para las 3 cuentas
    expect(first.monthlyFlows).toHaveLength(18);
    const closedFlows = first.monthlyFlows.filter((f) => f.isClosed);
    const openFlows = first.monthlyFlows.filter((f) => !f.isClosed);
    expect(closedFlows).toHaveLength(15);
    expect(openFlows).toHaveLength(3);
    expect(openFlows.every((f) => f.yearMonth === "2026-11")).toBe(true);

    // 6 meses de valuations para los 4 vehículos
    expect(first.valuations).toHaveLength(24);
    const valuationMonths = Array.from(
      new Set(first.valuations.map((v) => v.yearMonth)),
    ).sort();
    expect(valuationMonths).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);

    // Transacciones cubriendo los 4 tipos: transfer, buy, sell, switch
    const txTypes = new Set(first.transactions.map((t) => t.type));
    expect(txTypes).toEqual(new Set(["transfer", "buy", "sell", "switch"]));

    // 3 objetivos cubriendo los 3 tipos para el año actual
    expect(first.goals).toHaveLength(3);
    expect(new Set(first.goals.map((g) => g.type))).toEqual(
      new Set(["annual_savings", "net_worth_target", "spending_cap"]),
    );
    expect(first.goals.every((g) => g.year === 2026)).toBe(true);

    // Bloque Análisis (S30): MSCI World + 3 instrumentos demo
    expect(first.analysisInstruments).toHaveLength(4);
    const benchmark = first.analysisInstruments.find((i) => i.isBenchmark);
    const fundInstrument = first.analysisInstruments.find(
      (i) => i.type === "fund",
    );
    const etfInstrument = first.analysisInstruments.find(
      (i) => i.type === "etf",
    );
    const pensionInstrument = first.analysisInstruments.find(
      (i) => i.type === "pension_plan",
    );

    expect(benchmark).toBeDefined();
    expect(benchmark?.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(benchmark?.name).toBe("MSCI World (EUR, Acumulación)");
    expect(benchmark?.linkedVehicleId).toBeNull();

    // Benchmark tiene 25 años exactos 2001-2025 con source=system_seed
    const benchmarkAnnuals = first.instrumentAnnualReturns
      .filter((r) => r.instrumentId === benchmark?.id)
      .sort((a, b) => a.year - b.year);
    expect(benchmarkAnnuals).toHaveLength(25);
    expect(benchmarkAnnuals[0]?.year).toBe(2001);
    expect(benchmarkAnnuals[24]?.year).toBe(2025);
    expect(benchmarkAnnuals.every((r) => r.source === "system_seed")).toBe(
      true,
    );

    // Fondo indexado global vinculado al vehículo fund demo
    const demoFundVehicle = first.vehicles.find((v) => v.type === "fund");
    expect(fundInstrument).toBeDefined();
    expect(fundInstrument?.linkedVehicleId).toBe(demoFundVehicle?.id);
    const fundAnnuals = first.instrumentAnnualReturns.filter(
      (r) => r.instrumentId === fundInstrument?.id,
    );
    expect(fundAnnuals.length).toBeGreaterThanOrEqual(5);

    // ETF con serie mensual detallada realista 2024-2026 incluyendo algún mes N/D (vinculado a su vehículo Cartera)
    const demoEtfVehicle = first.vehicles.find((v) => v.type === "etf");
    expect(etfInstrument).toBeDefined();
    expect(etfInstrument?.linkedVehicleId).toBe(demoEtfVehicle?.id);
    const etfMonthlies = first.instrumentMonthlyReturns.filter(
      (r) => r.instrumentId === etfInstrument?.id,
    );
    const etfMonths2024 = etfMonthlies.filter((r) =>
      r.yearMonth.startsWith("2024-"),
    );
    const etfMonths2025 = etfMonthlies.filter((r) =>
      r.yearMonth.startsWith("2025-"),
    );
    const etfMonths2026 = etfMonthlies.filter((r) =>
      r.yearMonth.startsWith("2026-"),
    );
    expect(etfMonths2024).toHaveLength(12);
    expect(etfMonths2025).toHaveLength(12);
    expect(etfMonths2026.length).toBeGreaterThanOrEqual(6);
    expect(etfMonths2026.length).toBeLessThan(12);
    // Hueco explícito N/D en 2026-08 (entre meses existentes antes y después)
    expect(etfMonths2026.some((r) => r.yearMonth === "2026-07")).toBe(true);
    expect(etfMonths2026.some((r) => r.yearMonth === "2026-08")).toBe(false);
    expect(etfMonths2026.some((r) => r.yearMonth === "2026-09")).toBe(true);
    expect(etfMonthlies.every((r) => r.closePrice !== null || r.returnBps !== null)).toBe(
      true,
    );

    // Plan de pensiones solo con serie anual (0 mensuales) vinculado a su vehículo Cartera
    const demoPensionVehicle = first.vehicles.find(
      (v) => v.type === "pension_plan",
    );
    expect(pensionInstrument).toBeDefined();
    expect(pensionInstrument?.linkedVehicleId).toBe(demoPensionVehicle?.id);
    const pensionAnnuals = first.instrumentAnnualReturns.filter(
      (r) => r.instrumentId === pensionInstrument?.id,
    );
    const pensionMonthlies = first.instrumentMonthlyReturns.filter(
      (r) => r.instrumentId === pensionInstrument?.id,
    );
    expect(pensionAnnuals.length).toBeGreaterThanOrEqual(5);
    expect(pensionMonthlies).toHaveLength(0);

    // Bloque Watchlist (S36): MSCI World + S&P 500 + 3 instrumentos realistas
    expect(first.watchlistInstruments).toHaveLength(5);
    const wlMsci = first.watchlistInstruments.find(
      (i) => i.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
    );
    const wlSp500 = first.watchlistInstruments.find(
      (i) => i.type === "index" && !i.isBenchmark,
    );
    const wlNonIndices = first.watchlistInstruments.filter(
      (i) => i.type !== "index",
    );

    expect(wlMsci).toBeDefined();
    expect(wlMsci?.isBenchmark).toBe(true);
    expect(wlMsci?.name).toBe("MSCI World (EUR, Acumulación)");

    expect(wlSp500).toBeDefined();
    expect(wlSp500?.name).toBe("S&P 500 (EUR, Acumulación)");
    expect(wlSp500?.isBenchmark).toBe(false);
    expect(wlSp500?.benchmarkKey).toBeNull();

    expect(wlNonIndices).toHaveLength(3);

    // 1. Instrumento coincidente por ISIN con un vehículo de Cartera (fundVehicle: IE00B03HD191)
    const portfolioMatchingIsin = first.watchlistInstruments.find(
      (i) => i.isin !== null && i.isin === demoFundVehicle?.isinOrTicker,
    );
    expect(portfolioMatchingIsin).toBeDefined();
    expect(portfolioMatchingIsin?.morningstarId).not.toBeNull();
    expect(portfolioMatchingIsin?.assetManager).not.toBeNull();
    expect(portfolioMatchingIsin?.terBps).not.toBeNull();
    expect(portfolioMatchingIsin?.description).not.toBeNull();
    expect(portfolioMatchingIsin?.notes).not.toBeNull();

    // 2. Instrumento con serie mensual 2024-2026 (con mes derivado por precio y hueco N/D)
    const wlMonthlyInstrument = wlNonIndices.find((i) =>
      first.watchlistMonthlyReturns.some((m) => m.instrumentId === i.id),
    );
    expect(wlMonthlyInstrument).toBeDefined();
    const wlMonthlies = first.watchlistMonthlyReturns.filter(
      (m) => m.instrumentId === wlMonthlyInstrument?.id,
    );
    expect(
      wlMonthlies.filter((m) => m.yearMonth.startsWith("2024-")),
    ).toHaveLength(12);
    expect(
      wlMonthlies.filter((m) => m.yearMonth.startsWith("2025-")),
    ).toHaveLength(12);
    const wlMonths2026 = wlMonthlies.filter((m) =>
      m.yearMonth.startsWith("2026-"),
    );
    expect(wlMonths2026.length).toBeGreaterThanOrEqual(6);
    expect(wlMonths2026.length).toBeLessThan(12);
    expect(wlMonths2026.some((m) => m.yearMonth === "2026-08")).toBe(false);

    // 3. Instrumento quality solo anual (0 mensuales)
    const wlAnnualOnly = wlNonIndices.find(
      (i) =>
        i.id !== portfolioMatchingIsin?.id &&
        i.id !== wlMonthlyInstrument?.id,
    );
    expect(wlAnnualOnly).toBeDefined();
    expect(
      first.watchlistMonthlyReturns.filter(
        (m) => m.instrumentId === wlAnnualOnly?.id,
      ),
    ).toHaveLength(0);
    expect(
      first.watchlistAnnualReturns.filter(
        (a) => a.instrumentId === wlAnnualOnly?.id,
      ).length,
    ).toBeGreaterThanOrEqual(5);

    // Todos los 3 instrumentos tienen ISIN, Morningstar ID, gestora, TER, descripción, notas, etiquetas y enlaces https://
    for (const item of wlNonIndices) {
      expect(item.isin).not.toBeNull();
      expect(item.morningstarId).not.toBeNull();
      expect(item.assetManager).not.toBeNull();
      expect(item.terBps).not.toBeNull();
      expect(item.description).not.toBeNull();
      expect(item.notes).not.toBeNull();
      expect(
        first.watchlistTags.filter((t) => t.instrumentId === item.id).length,
      ).toBeGreaterThanOrEqual(2);
      const itemLinks = first.watchlistLinks.filter(
        (l) => l.instrumentId === item.id,
      );
      expect(itemLinks.length).toBeGreaterThanOrEqual(2);
      expect(itemLinks.every((l) => isSafeHttpsUrl(l.url))).toBe(true);
    }

    expect(first.watchlistLinks).toHaveLength(7);
    expect(first.watchlistTags).toHaveLength(9);
    expect(first.watchlistAnnualReturns).toHaveLength(49);
    expect(first.watchlistMonthlyReturns).toHaveLength(33);

    // Bloque Cubos Patrimoniales y KID (Spec 16 — S39)
    expect(first.accounts.every((a) => a.bucketKey !== null)).toBe(true);
    expect(first.accounts.every((a) => a.kidRiskLevel !== null)).toBe(true);
    expect(first.vehicles.every((v) => v.bucketKey !== null)).toBe(true);
    expect(first.vehicles.every((v) => v.kidRiskLevel !== null)).toBe(true);
    expect(first.bucketTargets).toHaveLength(4);
    expect(first.bucketTargets.map((t) => t.bucketKey)).toEqual([
      "safety_liquidity",
      "defensive_income",
      "liquid_growth",
      "alternatives_illiquid",
    ]);
    expect(first.bucketTargets.map((t) => t.targetBps)).toEqual([
      1500, 3500, 4000, 1000,
    ]);
    expect(first.bucketTargets.every((t) => t.toleranceBps === 500)).toBe(true);

    // El escenario demo produce cubos en rango y cubos con aviso de rebalanceo desde el primer instante
    const demoBuckets = BucketsCalculator.calculateOverview({
      accounts: first.accounts,
      flows: first.monthlyFlows,
      vehicles: first.vehicles,
      valuations: first.valuations,
      transactions: first.transactions,
      bucketTargets: first.bucketTargets,
      asOfMonth: clock.currentYearMonth(),
    });
    expect(demoBuckets.hasData).toBe(true);
    expect(demoBuckets.hasCustomTargets).toBe(true);
    expect(demoBuckets.unassigned.assetsCount).toBe(0);
    expect(demoBuckets.kpis.missingKidAssetsCount).toBe(0);
    expect(demoBuckets.kpis.rebalanceRequiredCount).toBeGreaterThan(0);
    expect(demoBuckets.kpis.rebalanceRequiredCount).toBeLessThan(4);

    // Tickers Yahoo Finance realistas en DemoDataBuilder (Spec 17 — S42)
    expect(first.vehicles.find((v) => v.type === "fund")?.yahooTicker).toBe(
      "0P00000RQC.F",
    );
    expect(first.vehicles.find((v) => v.type === "etf")?.yahooTicker).toBe(
      "IWDA.AS",
    );
    expect(first.vehicles.find((v) => v.type === "stock")?.yahooTicker).toBe(
      "ITX.MC",
    );
    expect(
      first.vehicles.find((v) => v.type === "pension_plan")?.yahooTicker,
    ).toBeNull();
    expect(
      first.analysisInstruments.find((i) => i.type === "fund")?.yahooTicker,
    ).toBe("0P00000RQC.F");
    expect(
      first.analysisInstruments.find((i) => i.type === "etf")?.yahooTicker,
    ).toBe("IWDA.AS");
    expect(wlSp500?.yahooTicker).toBe("^GSPC");
    expect(portfolioMatchingIsin?.yahooTicker).toBe("0P00000RQC.F");
    expect(wlMonthlyInstrument?.yahooTicker).toBe("VUAA.DE");

    // Enriquecimiento Spec 19 + Spec 24 (S78): metadatos Watchlist + snapshots X-Ray canónicos por vehículo (híbrido + manual + 100% acción) y Watchlist
    expect(portfolioMatchingIsin?.category).toBe("Renta Variable Global");
    expect(portfolioMatchingIsin?.aumMillions).toBe(18900);
    expect(wlMonthlyInstrument?.dividendYieldBps).toBe(132);
    expect(first.instrumentXraySnapshots).toHaveLength(6);
    expect(
      first.instrumentXraySnapshots.filter((s) => s.scope === "vehicle"),
    ).toHaveLength(3);
    expect(
      first.instrumentXraySnapshots.some((s) => s.coverageStatus === "full"),
    ).toBe(true);
    expect(
      first.instrumentXraySnapshots.some((s) => s.coverageStatus === "partial"),
    ).toBe(true);
    expect(first.instrumentDividendSnapshots).toHaveLength(2);
    expect(first.stressTestAssumptions).toHaveLength(2);
    expect(first.stressTestCustomCrises).toHaveLength(1);
    expect(first.retirementScenarios).toHaveLength(2);
    expect(first.marketFundSheets).toHaveLength(3);
    expect(
      first.marketFundSheets.some(
        (s) => s.yahooTicker === "IWDA.AS" && s.equityMetrics !== null,
      ),
    ).toBe(true);
    expect(
      first.marketFundSheets.some(
        (s) => s.yahooTicker === "0P0000BONO.F" && s.bondMetrics !== null,
      ),
    ).toBe(true);
    expect(first.marketFundMonthlyQuotes).toHaveLength(132);

    // Integridad referencial y cumplimiento total con BackupFileV10Schema + BackupIntegrityValidator
    const asBackupV10 = BackupFileV10Schema.parse({
      schemaVersion: 10,
      exportedAt: clock.nowIso(),
      appVersion: "1.0.0",
      data: {
        settings: {
          currency: first.settings.currency,
          anomalyThresholdPct: first.settings.anomalyThresholdPct,
          anomalyAlertsEnabled: first.settings.anomalyAlertsEnabled,
        },
        catalogOptions: first.catalogOptions.map(({ userId: _u, ...rest }) => rest),
        accounts: first.accounts.map(({ userId: _u, ...rest }) => rest),
        monthlyFlows: first.monthlyFlows.map(({ userId: _u, ...rest }) => rest),
        vehicles: first.vehicles.map(({ userId: _u, ...rest }) => rest),
        valuations: first.valuations.map(({ userId: _u, ...rest }) => rest),
        transactions: first.transactions.map(({ userId: _u, ...rest }) => rest),
        goals: first.goals.map(({ userId: _u, ...rest }) => ({
          ...rest,
          scopeIds: [...rest.scopeIds],
        })),
        analysisInstruments: first.analysisInstruments.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        instrumentAnnualReturns: first.instrumentAnnualReturns.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        instrumentMonthlyReturns: first.instrumentMonthlyReturns.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        watchlistInstruments: first.watchlistInstruments.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        watchlistLinks: first.watchlistLinks.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        watchlistTags: first.watchlistTags.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        watchlistAnnualReturns: first.watchlistAnnualReturns.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        watchlistMonthlyReturns: first.watchlistMonthlyReturns.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        bucketTargets: first.bucketTargets.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        instrumentXraySnapshots: first.instrumentXraySnapshots.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        instrumentDividendSnapshots: first.instrumentDividendSnapshots.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        stressTestAssumptions: first.stressTestAssumptions.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        stressTestCustomCrises: first.stressTestCustomCrises.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        retirementScenarios: first.retirementScenarios.map(
          ({ userId: _u, ...rest }) => rest,
        ),
      },
    });
    expect(BackupFileSchema.parse(asBackupV10).schemaVersion).toBe(10);
    expect(BackupIntegrityValidator.validate(asBackupV10)).toEqual([]);
  });

  it("genera UUIDs distintos por usuario evitando colisiones de PK (también en Análisis y Watchlist) y soporta cambio de año", () => {
    const clock = makeClock("2026-02-10T09:00:00.000Z");

    const userA = DemoDataBuilder.build("user-a", clock);
    const userB = DemoDataBuilder.build("user-b", clock);

    expect(userA.accounts[0]?.id).not.toBe(userB.accounts[0]?.id);
    expect(userA.vehicles[0]?.id).not.toBe(userB.vehicles[0]?.id);
    expect(userA.analysisInstruments[0]?.id).not.toBe(
      userB.analysisInstruments[0]?.id,
    );
    expect(userA.instrumentAnnualReturns[0]?.id).not.toBe(
      userB.instrumentAnnualReturns[0]?.id,
    );
    expect(userA.instrumentMonthlyReturns[0]?.id).not.toBe(
      userB.instrumentMonthlyReturns[0]?.id,
    );
    expect(userA.watchlistInstruments[0]?.id).not.toBe(
      userB.watchlistInstruments[0]?.id,
    );
    expect(userA.watchlistLinks[0]?.id).not.toBe(userB.watchlistLinks[0]?.id);
    expect(userA.watchlistTags[0]?.id).not.toBe(userB.watchlistTags[0]?.id);
    expect(userA.watchlistAnnualReturns[0]?.id).not.toBe(
      userB.watchlistAnnualReturns[0]?.id,
    );
    expect(userA.watchlistMonthlyReturns[0]?.id).not.toBe(
      userB.watchlistMonthlyReturns[0]?.id,
    );
    expect(userA.bucketTargets[0]?.id).not.toBe(userB.bucketTargets[0]?.id);
    expect(userA.instrumentXraySnapshots[0]?.id).not.toBe(
      userB.instrumentXraySnapshots[0]?.id,
    );
    expect(userA.instrumentDividendSnapshots[0]?.id).not.toBe(
      userB.instrumentDividendSnapshots[0]?.id,
    );
    expect(userA.stressTestAssumptions[0]?.id).not.toBe(
      userB.stressTestAssumptions[0]?.id,
    );
    expect(userA.stressTestCustomCrises[0]?.id).not.toBe(
      userB.stressTestCustomCrises[0]?.id,
    );
    expect(userA.retirementScenarios[0]?.id).not.toBe(
      userB.retirementScenarios[0]?.id,
    );

    // 6 meses hacia atrás desde 2026-02 => 2025-09 .. 2026-02
    expect(userA.accounts[0]?.startMonth).toBe("2025-09");
    expect(
      Array.from(new Set(userA.valuations.map((v) => v.yearMonth))).sort(),
    ).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
});
