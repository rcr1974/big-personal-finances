import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

const USER_A = "user-s46-inst-a";
const USER_B = "user-s46-inst-b";

function buildMonthlyEntries(
  startYear: number,
  bpsValues: readonly number[],
): Array<{ yearMonth: string; returnBps: number }> {
  return bpsValues.map((returnBps, idx) => {
    const totalMonths = startYear * 12 + idx;
    const year = Math.floor(totalMonths / 12);
    const month = (totalMonths % 12) + 1;
    return {
      yearMonth: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`,
      returnBps,
    };
  });
}

// 24 meses (2024-01..2025-12) con episodio de crisis <= -15% y recuperación
const BENCHMARK_24M_BPS = [
  250, 180, 140, -600, -750, -520, 420, 510, 480, 390, 260, 210, 180, 120, -90,
  240, 190, 150, -110, 220, 170, 130, 160, 140,
];

const FUND_TRACKER_24M_BPS = BENCHMARK_24M_BPS.map((bps, idx) =>
  idx % 2 === 0 ? bps + 15 : bps - 10,
);

const DEFENSIVE_INDEX_24M_BPS = [
  20, 15, 10, 35, 40, 25, 10, -5, 15, 20, 25, 15, 20, 15, 30, 10, 15, 20, 25,
  10, 15, 20, 15, 20,
];

describe("Casos de uso cuantitativos de Análisis (S46 — SQLite :memory:)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("maneja benchmark sin meses e instrumento solo anual degradado sin errores", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Plan Pensiones Anual",
      type: "pension_plan",
      institution: "MyInvestor",
      initialValueCents: 100_000,
      startMonth: "2024-01",
    });
    const annualOnly = await container.useCases.instruments.create.execute(
      USER_A,
      {
        name: "Plan Pensiones Solo Anual",
        type: "pension_plan",
        linkedVehicleId: vehicle.id,
      },
    );
    await container.useCases.instruments.upsertAnnualReturns.execute(
      USER_A,
      annualOnly.id,
      {
        entries: [
          { year: 2024, returnBps: 1120 },
          { year: 2025, returnBps: 740 },
        ],
      },
    );

    const comparison =
      await container.useCases.instruments.getQuantitativeAnalytics.execute(
        USER_A,
      );

    expect(comparison.benchmarkHasMonthlyData).toBe(false);
    expect(comparison.regimeBands).toEqual([]);
    expect(comparison.crisisEpisodes).toEqual([]);
    expect(comparison.rows).toHaveLength(2);

    const annualRow = comparison.rows.find(
      (row) => row.instrument.id === annualOnly.id,
    );
    expect(annualRow?.risk.hasSufficientMonthlyData).toBe(false);
    expect(annualRow?.risk.monthsCount).toBe(0);
    expect(annualRow?.risk.cagrBps).toBeNull();
    expect(annualRow?.risk.volatilityBps).toBeNull();
    expect(annualRow?.risk.sharpeRatio).toBeNull();
    expect(annualRow?.benchmark.beta).toBeNull();

    const detail =
      await container.useCases.instruments.getDetailAnalytics.execute(
        USER_A,
        annualOnly.id,
      );
    expect(detail.benchmarkHasMonthlyData).toBe(false);
    expect(detail.risk.hasSufficientMonthlyData).toBe(false);
    expect(detail.benchmark.beta).toBeNull();
    expect(detail.benchmarkSeries).toEqual([]);
  });

  it("calcula analítica comparativa y de detalle respetando fromYear/toYear, benchmarkId y riskFreeRateBps", async () => {
    const list = await container.useCases.instruments.list.execute(USER_A);
    const msci = list.instruments.find((inst) => inst.isBenchmark);
    expect(msci).toBeDefined();

    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 200_000,
      startMonth: "2024-01",
    });
    const fund = await container.useCases.instruments.create.execute(USER_A, {
      name: "Vanguard Global",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      linkedVehicleId: vehicle.id,
    });
    const defensiveIdx = await container.useCases.instruments.create.execute(
      USER_A,
      {
        name: "Bono Euro 1-3Y",
        type: "index",
      },
    );

    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      msci!.id,
      { entries: buildMonthlyEntries(2024, BENCHMARK_24M_BPS) },
    );
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      fund.id,
      { entries: buildMonthlyEntries(2024, FUND_TRACKER_24M_BPS) },
    );
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      defensiveIdx.id,
      { entries: buildMonthlyEntries(2024, DEFENSIVE_INDEX_24M_BPS) },
    );

    const rfLow =
      await container.useCases.instruments.getQuantitativeAnalytics.execute(
        USER_A,
        { riskFreeRateBps: 0 },
      );
    const rfHigh =
      await container.useCases.instruments.getQuantitativeAnalytics.execute(
        USER_A,
        { riskFreeRateBps: 500 },
      );

    expect(rfLow.benchmarkInstrumentId).toBe(msci!.id);
    expect(rfLow.benchmarkHasMonthlyData).toBe(true);
    expect(rfLow.crisisEpisodes.length).toBeGreaterThanOrEqual(1);
    expect(rfLow.crisisEpisodes[0]?.benchmarkDrawdownBps).toBeLessThanOrEqual(
      -1500,
    );
    expect(rfLow.crisisEpisodes[0]?.isRecovered).toBe(true);

    const fundRowLow = rfLow.rows.find((r) => r.instrument.id === fund.id);
    const fundRowHigh = rfHigh.rows.find((r) => r.instrument.id === fund.id);
    expect(fundRowLow?.risk.hasSufficientMonthlyData).toBe(true);
    expect(fundRowLow?.risk.monthsCount).toBe(24);
    expect(fundRowLow?.benchmark.beta).toBeCloseTo(1, 1);
    expect(fundRowLow?.risk.sharpeRatio).not.toBeNull();
    expect(fundRowHigh?.risk.sharpeRatio).not.toBeNull();
    expect(fundRowLow!.risk.sharpeRatio!).toBeGreaterThan(
      fundRowHigh!.risk.sharpeRatio!,
    );

    // Filtrado temporal fromYear/toYear (solo 2025 -> 12 meses)
    const only2025 =
      await container.useCases.instruments.getQuantitativeAnalytics.execute(
        USER_A,
        { fromYear: 2025, toYear: 2025 },
      );
    expect(only2025.fromMonth).toBe("2025-01");
    expect(only2025.toMonth).toBe("2025-12");
    expect(only2025.monthsTimeline).toHaveLength(12);

    // Cambio de benchmarkId explícito en detalle
    const detailVsDefensive =
      await container.useCases.instruments.getDetailAnalytics.execute(
        USER_A,
        fund.id,
        { benchmarkId: defensiveIdx.id, riskFreeRateBps: 200 },
      );
    expect(detailVsDefensive.benchmarkInstrumentId).toBe(defensiveIdx.id);
    expect(detailVsDefensive.benchmarkName).toBe("Bono Euro 1-3Y");
    expect(detailVsDefensive.benchmarkHasMonthlyData).toBe(true);
    expect(detailVsDefensive.instrumentSeries).toHaveLength(24);
    expect(detailVsDefensive.benchmarkSeries).toHaveLength(24);
  });

  it("garantiza aislamiento estricto por userId, acota /analysis y valida errores 404/400", async () => {
    const listA = await container.useCases.instruments.list.execute(USER_A);
    const msciA = listA.instruments.find((inst) => inst.isBenchmark)!;

    const indexB = await container.useCases.instruments.create.execute(USER_B, {
      name: "Índice Privado B",
      type: "index",
    });
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_B,
      indexB.id,
      { entries: buildMonthlyEntries(2024, BENCHMARK_24M_BPS) },
    );

    // Instrumento huérfano (no index y linkedVehicleId = null) insertado vía repo no entra en alcance /analysis
    const unlinkedId = "11111111-1111-4111-8111-111111111111";
    await container.repositories.analysisInstruments.save(
      USER_A,
      createAnalysisInstrument({
        id: unlinkedId,
        userId: USER_A,
        name: "Fondo No Vinculado",
        type: "fund",
        linkedVehicleId: null,
        nowIso: clock.nowIso(),
      }),
    );

    const compA =
      await container.useCases.instruments.getQuantitativeAnalytics.execute(
        USER_A,
        { benchmarkId: indexB.id },
      );

    expect(compA.rows.map((r) => r.instrument.id)).toEqual([msciA.id]);
    // benchmarkId de USER_B se ignora y cae al benchmark de USER_A
    expect(compA.benchmarkInstrumentId).toBe(msciA.id);
    expect(compA.benchmarkHasMonthlyData).toBe(false);

    await expect(
      container.useCases.instruments.getDetailAnalytics.execute(
        USER_A,
        indexB.id,
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.instruments.getDetailAnalytics.execute(
        USER_A,
        unlinkedId,
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.instruments.getDetailAnalytics.execute(
        USER_A,
        "99999999-9999-4999-8999-999999999999",
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.instruments.getQuantitativeAnalytics.execute(USER_A, {
        fromYear: 2026,
        toYear: 2024,
      }),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.instruments.getQuantitativeAnalytics.execute(USER_A, {
        riskFreeRateBps: 2500,
      }),
    ).rejects.toThrow(ValidationError);
  });
});
