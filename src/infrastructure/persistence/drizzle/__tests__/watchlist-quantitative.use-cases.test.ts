import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

const USER_A = "user-s46-wl-a";
const USER_B = "user-s46-wl-b";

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

const MSCI_18M_BPS = [
  200, 150, -650, -700, -450, 480, 520, 410, 350, 220, 180, 140, 190, 130, -80,
  210, 160, 140,
];

const SP500_18M_BPS = MSCI_18M_BPS.map((bps, idx) =>
  Math.round(bps * 1.15) + (idx % 3 === 0 ? 25 : -10),
);

const FUND_18M_BPS = SP500_18M_BPS.map((bps) => bps - 5);

describe("Casos de uso cuantitativos de Watchlist (S46 — SQLite :memory:)", () => {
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

  it("aplica filtros type, tag (es-ES) y portfolioFilter (ISIN + directo) preservando MSCI World por Regla 9", async () => {
    const list = await container.useCases.watchlist.list.execute(USER_A);
    const msci = list.instruments.find((inst) => inst.isBenchmark)!;

    const vehicleIsin = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Vanguard Global Cartera",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2024-01",
      },
    );
    const vehicleDirect = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "ETF Global DEGIRO",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 100_000,
        startMonth: "2024-01",
      },
    );

    const fundInByIsin = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Vanguard Global Watchlist",
        isin: vehicleIsin.isinOrTicker,
        type: "fund",
        tags: ["Índice Global", "Traspasable"],
      },
    );
    const etfInDirect = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "iShares Core Watchlist",
        type: "etf",
        linkedVehicleId: vehicleDirect.id,
        tags: ["Índice Global"],
      },
    );
    const stockOutside = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Microsoft Radar",
        ticker: "MSFT",
        type: "stock",
        tags: ["Tecnología"],
      },
    );

    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      msci.id,
      { entries: buildMonthlyEntries(2024, MSCI_18M_BPS) },
    );
    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      fundInByIsin.id,
      { entries: buildMonthlyEntries(2024, FUND_18M_BPS) },
    );

    const inPortfolio =
      await container.useCases.watchlist.getQuantitativeAnalytics.execute(
        USER_A,
        { portfolioFilter: "in_portfolio" },
      );
    expect(inPortfolio.rows.map((r) => r.instrument.id).sort()).toEqual(
      [msci.id, fundInByIsin.id, etfInDirect.id].sort(),
    );
    expect(inPortfolio.benchmarkInstrumentId).toBe(msci.id);
    expect(inPortfolio.benchmarkHasMonthlyData).toBe(true);

    // Filtro por tag normalizado (mayúsculas/acentos) conserva MSCI World por Regla 9
    const byTag =
      await container.useCases.watchlist.getQuantitativeAnalytics.execute(
        USER_A,
        { tag: "  tecnología " },
      );
    expect(byTag.rows.map((r) => r.instrument.id).sort()).toEqual(
      [msci.id, stockOutside.id].sort(),
    );
    const stockRow = byTag.rows.find(
      (r) => r.instrument.id === stockOutside.id,
    );
    expect(stockRow?.risk.hasSufficientMonthlyData).toBe(false);

    // Filtro por type explícito NO inyecta el índice MSCI World en rows,
    // pero conserva MSCI World (y cualquier benchmarkId válido del usuario) como referencia comparativa
    const onlyFunds =
      await container.useCases.watchlist.getQuantitativeAnalytics.execute(
        USER_A,
        { type: "fund" },
      );
    expect(onlyFunds.rows.map((r) => r.instrument.id)).toEqual([
      fundInByIsin.id,
    ]);
    expect(onlyFunds.correlationMatrix.instrumentIds).toEqual([
      fundInByIsin.id,
    ]);
    expect(onlyFunds.benchmarkInstrumentId).toBe(msci.id);
    expect(onlyFunds.benchmarkHasMonthlyData).toBe(true);
    expect(onlyFunds.benchmarkOptions.map((o) => o.id)).toContain(msci.id);
    expect(onlyFunds.rows[0]?.benchmark.beta).not.toBeNull();
    expect(onlyFunds.crisisEpisodes.length).toBeGreaterThanOrEqual(1);

    // benchmarkId explícito de un instrumento fuera del filtro type sigue siendo respetado
    const altIndex = await container.useCases.watchlist.create.execute(USER_A, {
      name: "S&P 500 Filtro",
      type: "index",
    });
    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      altIndex.id,
      { entries: buildMonthlyEntries(2024, SP500_18M_BPS) },
    );
    const fundsVsAlt =
      await container.useCases.watchlist.getQuantitativeAnalytics.execute(
        USER_A,
        { type: "fund", benchmarkId: altIndex.id },
      );
    expect(fundsVsAlt.rows.map((r) => r.instrument.id)).toEqual([
      fundInByIsin.id,
    ]);
    expect(fundsVsAlt.benchmarkInstrumentId).toBe(altIndex.id);
    expect(fundsVsAlt.benchmarkHasMonthlyData).toBe(true);
    expect(fundsVsAlt.rows[0]?.benchmark.beta).not.toBeNull();

    // Filtro not_in_portfolio excluye los dos de cartera pero conserva MSCI World
    const outside =
      await container.useCases.watchlist.getQuantitativeAnalytics.execute(
        USER_A,
        { portfolioFilter: "not_in_portfolio" },
      );
    expect(outside.rows.map((r) => r.instrument.id)).toContain(stockOutside.id);
    expect(outside.rows.map((r) => r.instrument.id)).toContain(msci.id);
    expect(outside.rows.map((r) => r.instrument.id)).not.toContain(
      fundInByIsin.id,
    );
    expect(outside.rows.map((r) => r.instrument.id)).not.toContain(
      etfInDirect.id,
    );
  });

  it("prioriza benchmarkInstrumentId en detalle Watchlist con fallback a MSCI World y override por query.benchmarkId", async () => {
    const list = await container.useCases.watchlist.list.execute(USER_A);
    const msci = list.instruments.find((inst) => inst.isBenchmark)!;

    const sp500 = await container.useCases.watchlist.create.execute(USER_A, {
      name: "S&P 500 EUR",
      ticker: "SPXEUR",
      type: "index",
    });
    const emptyIndex = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Índice Sin Meses",
        type: "index",
      },
    );
    const fidelitySp500 = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Fidelity S&P 500",
        isin: "IE00BYX5MX67",
        type: "fund",
        benchmarkInstrumentId: sp500.id,
      },
    );
    const fundWithEmptyPref = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Fondo Benchmark Vacío",
        type: "fund",
        benchmarkInstrumentId: emptyIndex.id,
      },
    );

    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      msci.id,
      { entries: buildMonthlyEntries(2024, MSCI_18M_BPS) },
    );
    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      sp500.id,
      { entries: buildMonthlyEntries(2024, SP500_18M_BPS) },
    );
    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      fidelitySp500.id,
      { entries: buildMonthlyEntries(2024, FUND_18M_BPS) },
    );
    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_A,
      fundWithEmptyPref.id,
      { entries: buildMonthlyEntries(2024, FUND_18M_BPS) },
    );

    // Sin benchmarkId en query -> prioriza benchmarkInstrumentId (sp500) porque tiene >= 12 meses
    const detailPref =
      await container.useCases.watchlist.getDetailAnalytics.execute(
        USER_A,
        fidelitySp500.id,
      );
    expect(detailPref.benchmarkInstrumentId).toBe(sp500.id);
    expect(detailPref.benchmarkName).toBe("S&P 500 EUR");
    expect(detailPref.benchmarkHasMonthlyData).toBe(true);
    expect(detailPref.benchmark.beta).toBeCloseTo(1, 1);
    expect(detailPref.instrument.isinOrTicker).toBe("IE00BYX5MX67");

    // Si benchmarkInstrumentId no tiene >= 12 meses -> fallback a MSCI World (isBenchmark)
    const detailFallback =
      await container.useCases.watchlist.getDetailAnalytics.execute(
        USER_A,
        fundWithEmptyPref.id,
      );
    expect(detailFallback.benchmarkInstrumentId).toBe(msci.id);
    expect(detailFallback.benchmarkHasMonthlyData).toBe(true);

    // query.benchmarkId explícito prevalece sobre benchmarkInstrumentId
    const detailOverride =
      await container.useCases.watchlist.getDetailAnalytics.execute(
        USER_A,
        fidelitySp500.id,
        { benchmarkId: msci.id, riskFreeRateBps: 300 },
      );
    expect(detailOverride.benchmarkInstrumentId).toBe(msci.id);
    expect(detailOverride.riskFreeRateBps).toBe(300);
  });

  it("aísla estrictamente por userId y lanza NotFoundError / ValidationError cuando corresponde", async () => {
    const wlB = await container.useCases.watchlist.create.execute(USER_B, {
      name: "ETF Privado B",
      type: "etf",
    });
    await container.useCases.watchlist.upsertMonthlyReturns.execute(
      USER_B,
      wlB.id,
      { entries: buildMonthlyEntries(2024, MSCI_18M_BPS) },
    );

    const compA =
      await container.useCases.watchlist.getQuantitativeAnalytics.execute(
        USER_A,
        { benchmarkId: wlB.id },
      );
    expect(compA.rows).toHaveLength(1);
    expect(compA.rows[0]?.instrument.isBenchmark).toBe(true);
    expect(compA.benchmarkHasMonthlyData).toBe(false);

    await expect(
      container.useCases.watchlist.getDetailAnalytics.execute(USER_A, wlB.id),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.getDetailAnalytics.execute(
        USER_A,
        "99999999-9999-4999-8999-999999999999",
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.watchlist.getQuantitativeAnalytics.execute(USER_A, {
        fromYear: 2025,
        toYear: 2023,
      }),
    ).rejects.toThrow(ValidationError);
  });
});
