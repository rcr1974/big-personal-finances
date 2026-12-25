import {
  createAnalysisInstrument,
  type AnalysisInstrument,
} from "@/domain/entities/AnalysisInstrument";
import {
  createInstrumentAnnualReturn,
  type InstrumentAnnualReturn,
} from "@/domain/entities/InstrumentAnnualReturn";
import {
  createInstrumentMonthlyReturn,
  type InstrumentMonthlyReturn,
} from "@/domain/entities/InstrumentMonthlyReturn";
import { DefaultBenchmarkSeed } from "@/domain/services/DefaultBenchmarkSeed";
import type { DemoBuildContext } from "./deterministic-ids";
import type { DemoVehicleRefs } from "./portfolio-goals.demo";

export interface DemoAnalysisDataResult {
  readonly analysisInstruments: readonly AnalysisInstrument[];
  readonly instrumentAnnualReturns: readonly InstrumentAnnualReturn[];
  readonly instrumentMonthlyReturns: readonly InstrumentMonthlyReturn[];
}

export const LINKED_FUND_ANNUAL_SPECS = [
  { year: 2019, returnBps: 2975 },
  { year: 2020, returnBps: 612 },
  { year: 2021, returnBps: 3082 },
  { year: 2022, returnBps: -1295 },
  { year: 2023, returnBps: 1938 },
  { year: 2024, returnBps: 2635 },
  { year: 2025, returnBps: 658 },
] as const;

const ETF_PRIOR_ANNUAL_SPECS = [
  { year: 2021, returnBps: 3090 },
  { year: 2022, returnBps: -1282 },
  { year: 2023, returnBps: 1948 },
] as const;

const PENSION_ANNUAL_SPECS = [
  { year: 2020, returnBps: 485 },
  { year: 2021, returnBps: 2410 },
  { year: 2022, returnBps: -1140 },
  { year: 2023, returnBps: 1580 },
  { year: 2024, returnBps: 2190 },
  { year: 2025, returnBps: 590 },
] as const;

// Serie mensual 2024-2026 del ETF (2024 y 2025 completos 12/12 m; 2026 con hueco N/D en 2026-08 y sin 2026-11/12)
const ETF_MONTHLY_SPECS: readonly {
  readonly yearMonth: string;
  readonly closePrice: string | null;
  readonly returnBps: number | null;
}[] = [
  { yearMonth: "2024-01", closePrice: "84.120", returnBps: 285 },
  { yearMonth: "2024-02", closePrice: "87.905", returnBps: 450 },
  { yearMonth: "2024-03", closePrice: "90.894", returnBps: 340 },
  { yearMonth: "2024-04", closePrice: "88.349", returnBps: -280 },
  { yearMonth: "2024-05", closePrice: "91.044", returnBps: null },
  { yearMonth: "2024-06", closePrice: "94.003", returnBps: 325 },
  { yearMonth: "2024-07", closePrice: "94.849", returnBps: 90 },
  { yearMonth: "2024-08", closePrice: "95.228", returnBps: 40 },
  { yearMonth: "2024-09", closePrice: "96.133", returnBps: 95 },
  { yearMonth: "2024-10", closePrice: "96.854", returnBps: 75 },
  { yearMonth: "2024-11", closePrice: "104.070", returnBps: 745 },
  { yearMonth: "2024-12", closePrice: "103.342", returnBps: -70 },
  { yearMonth: "2025-01", closePrice: "106.597", returnBps: 315 },
  { yearMonth: "2025-02", closePrice: "105.798", returnBps: -75 },
  { yearMonth: "2025-03", closePrice: "97.440", returnBps: -790 },
  { yearMonth: "2025-04", closePrice: "93.396", returnBps: -415 },
  { yearMonth: "2025-05", closePrice: "99.046", returnBps: 605 },
  { yearMonth: "2025-06", closePrice: "99.987", returnBps: 95 },
  { yearMonth: "2025-07", closePrice: "103.787", returnBps: 380 },
  { yearMonth: "2025-08", closePrice: "104.098", returnBps: 30 },
  { yearMonth: "2025-09", closePrice: "107.013", returnBps: 280 },
  { yearMonth: "2025-10", closePrice: "110.972", returnBps: 370 },
  { yearMonth: "2025-11", closePrice: "110.695", returnBps: -25 },
  { yearMonth: "2025-12", closePrice: "110.474", returnBps: -20 },
  { yearMonth: "2026-01", closePrice: "112.904", returnBps: 220 },
  { yearMonth: "2026-02", closePrice: "111.606", returnBps: -115 },
  { yearMonth: "2026-03", closePrice: "114.787", returnBps: 285 },
  { yearMonth: "2026-04", closePrice: "116.394", returnBps: 140 },
  { yearMonth: "2026-05", closePrice: "118.431", returnBps: 175 },
  { yearMonth: "2026-06", closePrice: "117.661", returnBps: -65 },
  { yearMonth: "2026-07", closePrice: "120.427", returnBps: 235 },
  { yearMonth: "2026-09", closePrice: "121.692", returnBps: 105 },
  { yearMonth: "2026-10", closePrice: "123.578", returnBps: 155 },
];

function mapAnnualReturns(
  ctx: DemoBuildContext,
  instrumentId: string,
  keyPrefix: string,
  specs: readonly { readonly year: number; readonly returnBps: number }[],
): readonly InstrumentAnnualReturn[] {
  return specs.map((entry) =>
    createInstrumentAnnualReturn({
      id: ctx.id(`${keyPrefix}:${entry.year}`),
      userId: ctx.userId,
      instrumentId,
      year: entry.year,
      returnBps: entry.returnBps,
      source: "manual",
      updatedAt: ctx.nowIso,
    }),
  );
}

export function buildDemoAnalysisData(
  ctx: DemoBuildContext,
  vehicleRefs: DemoVehicleRefs,
): DemoAnalysisDataResult {
  const { userId, nowIso, id } = ctx;

  let benchmarkSeq = 0;
  const benchmarkSeed = DefaultBenchmarkSeed.build({
    userId,
    nowIso,
    generateId: () => {
      const key =
        benchmarkSeq === 0
          ? "analysis:instrument:msci_world_eur"
          : `analysis:annual:msci_world_eur:${benchmarkSeq}`;
      benchmarkSeq += 1;
      return id(key);
    },
  });

  const linkedFundInstrument = createAnalysisInstrument({
    id: id("analysis:instrument:vanguard_global"),
    userId,
    name: "Vanguard Global Stock Index",
    isinOrTicker: "IE00B03HD191",
    yahooTicker: "0P00000RQC.F",
    type: "fund",
    linkedVehicleId: vehicleRefs.fund.id,
    benchmarkKey: null,
    isBenchmark: false,
    notes: "Fondo indexado global vinculado a tu posición en Cartera.",
    nowIso,
  });

  const etfMonthlyInstrument = createAnalysisInstrument({
    id: id("analysis:instrument:ishares_msci_world_etf"),
    userId,
    name: "iShares Core MSCI World ETF",
    isinOrTicker: "IWDA / IE00B4L5Y983",
    yahooTicker: "IWDA.AS",
    type: "etf",
    linkedVehicleId: vehicleRefs.etf.id,
    benchmarkKey: null,
    isBenchmark: false,
    notes:
      "ETF con histórico mensual realista 2024–2026 incluyendo meses N/D.",
    nowIso,
  });

  const pensionAnnualInstrument = createAnalysisInstrument({
    id: id("analysis:instrument:pension_indexado"),
    userId,
    name: "Plan Pensiones Indexado Global",
    isinOrTicker: "N5394",
    type: "pension_plan",
    linkedVehicleId: vehicleRefs.pension.id,
    benchmarkKey: null,
    isBenchmark: false,
    notes: "Plan de pensiones con histórico únicamente anual.",
    nowIso,
  });

  const analysisInstruments: readonly AnalysisInstrument[] = [
    benchmarkSeed.instrument,
    linkedFundInstrument,
    etfMonthlyInstrument,
    pensionAnnualInstrument,
  ];

  const instrumentAnnualReturns: readonly InstrumentAnnualReturn[] = [
    ...benchmarkSeed.annualReturns,
    ...mapAnnualReturns(
      ctx,
      linkedFundInstrument.id,
      "analysis:annual:vanguard_global",
      LINKED_FUND_ANNUAL_SPECS,
    ),
    ...mapAnnualReturns(
      ctx,
      etfMonthlyInstrument.id,
      "analysis:annual:ishares_etf",
      ETF_PRIOR_ANNUAL_SPECS,
    ),
    ...mapAnnualReturns(
      ctx,
      pensionAnnualInstrument.id,
      "analysis:annual:pension",
      PENSION_ANNUAL_SPECS,
    ),
  ];

  const instrumentMonthlyReturns: readonly InstrumentMonthlyReturn[] =
    ETF_MONTHLY_SPECS.map((entry) =>
      createInstrumentMonthlyReturn({
        id: id(`analysis:monthly:ishares_etf:${entry.yearMonth}`),
        userId,
        instrumentId: etfMonthlyInstrument.id,
        yearMonth: entry.yearMonth,
        closePrice: entry.closePrice,
        returnBps: entry.returnBps,
        source: "csv",
        updatedAt: nowIso,
      }),
    );

  return {
    analysisInstruments,
    instrumentAnnualReturns,
    instrumentMonthlyReturns,
  };
}
