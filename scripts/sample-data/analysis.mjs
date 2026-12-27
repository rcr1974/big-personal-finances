import {
  EURO_SHORT_BOND_60M_SERIES,
  MSCI_WORLD_60M_SERIES,
  buildCorrelatedMonthlySeries,
  buildEtfWorldPrefixSeries,
} from "./quantitative-series.mjs";
import {
  MSCI_WORLD_BENCHMARK_KEY,
  MSCI_WORLD_EUR_ANNUAL,
  deterministicUuid,
  monthStartIso,
} from "./utils.mjs";

export const ETF_MONTHLY_SERIES = [
  { ym: "2023-12", price: "81.790", bps: 390 },
  { ym: "2024-01", price: "84.120", bps: null },
  { ym: "2024-02", price: "87.905", bps: 450 },
  { ym: "2024-03", price: "90.894", bps: 340 },
  { ym: "2024-04", price: "88.349", bps: -280 },
  { ym: "2024-05", price: "91.044", bps: null },
  { ym: "2024-06", price: "94.003", bps: 325 },
  { ym: "2024-07", price: "94.003", bps: 0 },
  { ym: "2024-08", price: "94.379", bps: 40 },
  { ym: "2024-09", price: "95.276", bps: 95 },
  { ym: "2024-10", price: "95.990", bps: 75 },
  { ym: "2024-11", price: "103.141", bps: 745 },
  { ym: "2024-12", price: "102.419", bps: -70 },
  { ym: "2025-01", price: "105.645", bps: 315 },
  { ym: "2025-02", price: "104.853", bps: -75 },
  { ym: "2025-03", price: "96.570", bps: -790 },
  { ym: "2025-04", price: "92.562", bps: -415 },
  { ym: "2025-05", price: "98.162", bps: 605 },
  { ym: "2025-06", price: "99.095", bps: 95 },
  { ym: "2025-07", price: "102.861", bps: 380 },
  { ym: "2025-08", price: "103.170", bps: 30 },
  { ym: "2025-09", price: "106.059", bps: 280 },
  { ym: "2025-10", price: "109.983", bps: 370 },
  { ym: "2025-11", price: "109.708", bps: -25 },
  { ym: "2025-12", price: "109.489", bps: -20 },
  { ym: "2026-01", price: "111.898", bps: 220 },
  { ym: "2026-02", price: "110.611", bps: -115 },
  { ym: "2026-03", price: "113.763", bps: 285 },
  { ym: "2026-04", price: "115.356", bps: 140 },
  { ym: "2026-05", price: "117.375", bps: 175 },
  { ym: "2026-06", price: "116.612", bps: -65 },
  { ym: "2026-07", price: "119.352", bps: 235 },
  { ym: "2026-09", price: "120.605", bps: 105 },
  { ym: "2026-10", price: "122.474", bps: 155 },
];

export function buildSyntheticAnalysis({ timeline, vehIds }) {
  const { startYm, exportedAt, ymAtIdx } = timeline;

  const aiIds = {
    msciWorld: deterministicUuid("analysis:msci_world_eur"),
    eurostoxx: deterministicUuid("analysis:eurostoxx50"),
    euroBond1to3: deterministicUuid("analysis:euro_bond_1_3y"),
    vanguardGlobal: deterministicUuid("analysis:vanguard_global"),
    etfWorld: deterministicUuid("analysis:ishares_etf_world"),
    pension: deterministicUuid("analysis:pension_indexado"),
    inditex: deterministicUuid("analysis:inditex"),
    wipeoutStock: deterministicUuid("analysis:wipeout_minus_100"),
    emptyFund: deterministicUuid("analysis:empty_candidate"),
    singleYearFund: deterministicUuid("analysis:single_year_fund"),
  };

  const analysisInstruments = [
    {
      id: aiIds.msciWorld,
      name: "MSCI World (EUR, Acumulación)",
      isinOrTicker: "NDDUWI · Índice neto EUR",
      yahooTicker: null,
      type: "index",
      linkedVehicleId: null,
      benchmarkKey: MSCI_WORLD_BENCHMARK_KEY,
      isBenchmark: true,
      notes: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.eurostoxx,
      name: "EuroStoxx 50 NR (EUR)",
      isinOrTicker: "SX5T",
      yahooTicker: "^STOXX50E",
      type: "index",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Índice secundario de bolsa europea con dividendos netos.",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.euroBond1to3,
      name: "Bloomberg Euro Aggregate 1-3Y (EUR)",
      isinOrTicker: "LE13TREU",
      yahooTicker: null,
      type: "index",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      notes:
        "Referente defensivo de renta fija euro corto plazo (baja volatilidad y baja correlación).",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.vanguardGlobal,
      name: "Vanguard Global Stock Index",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      linkedVehicleId: vehIds.vanguardGlobal,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Anual explícito (prevalece sobre 12 meses en 2025 · Regla 2B).",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.etfWorld,
      name: "iShares Core MSCI World ETF",
      isinOrTicker: "IWDA / IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
      linkedVehicleId: vehIds.etfWorld,
      benchmarkKey: null,
      isBenchmark: false,
      notes:
        "2024 y 2025 calculados por composición mensual 12/12; 2026 incompleto.",
      createdAt: monthStartIso(ymAtIdx(timeline.degiroStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.pension,
      name: "Plan Pensiones Indexado Global",
      isinOrTicker: "N5394",
      yahooTicker: null,
      type: "pension_plan",
      linkedVehicleId: vehIds.pension,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Histórico anual con hueco deliberado en 2023 (reinicio Base 100).",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.inditex,
      name: "Inditex S.A.",
      isinOrTicker: "ITX.MC",
      yahooTicker: "ITX.MC",
      type: "stock",
      linkedVehicleId: vehIds.inditex,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Incluye primer mes solo closePrice sin mes previo (origin=missing).",
      createdAt: monthStartIso(ymAtIdx(timeline.inditexStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.wipeoutStock,
      name: "Acción BioTech Especulativa (Caso Borde -100%)",
      isinOrTicker: "MRNA",
      yahooTicker: "MRNA",
      type: "stock",
      linkedVehicleId: vehIds.biotechArchived,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Caso borde -10000 bps: verifica cagrBps = null sin NaN.",
      createdAt: monthStartIso(ymAtIdx(timeline.biotechStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.emptyFund,
      name: "Fondo Emergentes Sin Histórico",
      isinOrTicker: "IE0031786696",
      yahooTicker: null,
      type: "fund",
      linkedVehicleId: vehIds.emergingNew,
      benchmarkKey: null,
      isBenchmark: false,
      notes: null,
      createdAt: monthStartIso(ymAtIdx(timeline.emergingStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.singleYearFund,
      name: "Fondo Monetario Corto Plazo (1 año)",
      isinOrTicker: "FR0000989626",
      yahooTicker: null,
      type: "fund",
      linkedVehicleId: vehIds.monetary,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Caso borde CAGR con 1 único año de datos.",
      createdAt: monthStartIso(ymAtIdx(timeline.monetaryStartIdx)),
      updatedAt: exportedAt,
    },
  ];

  const instrumentAnnualReturns = [];
  const pushAiAnnual = (instrumentId, year, returnBps, source) => {
    instrumentAnnualReturns.push({
      id: deterministicUuid(`ai_annual:${instrumentId}:${year}`),
      instrumentId,
      year,
      returnBps,
      source,
      updatedAt: exportedAt,
    });
  };

  for (const row of MSCI_WORLD_EUR_ANNUAL) {
    pushAiAnnual(aiIds.msciWorld, row.year, row.returnBps, "system_seed");
  }
  for (const [y, bps] of [
    [2019, 2820],
    [2020, -321],
    [2021, 2334],
    [2022, -949],
    [2023, 2223],
    [2024, 1101],
    [2025, 845],
  ]) {
    pushAiAnnual(aiIds.eurostoxx, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2019, 2975],
    [2020, 612],
    [2021, 3082],
    [2022, -1295],
    [2023, 1938],
    [2024, 2635],
    [2025, 658],
  ]) {
    pushAiAnnual(aiIds.vanguardGlobal, y, bps, y >= 2024 ? "csv" : "manual");
  }
  for (const [y, bps] of [
    [2021, 3090],
    [2022, -1282],
    [2023, 1948],
  ]) {
    pushAiAnnual(aiIds.etfWorld, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2020, 485],
    [2021, 2410],
    [2022, -1140],
    [2024, 2190],
    [2025, 590],
  ]) {
    pushAiAnnual(aiIds.pension, y, bps, "manual");
  }
  pushAiAnnual(aiIds.wipeoutStock, 2021, 1500, "manual");
  pushAiAnnual(aiIds.wipeoutStock, 2022, -10000, "manual");
  pushAiAnnual(aiIds.singleYearFund, 2025, 295, "csv");

  const instrumentMonthlyReturns = [];
  const pushAiMonthly = (
    instrumentId,
    yearMonth,
    closePrice,
    returnBps,
    source,
  ) => {
    instrumentMonthlyReturns.push({
      id: deterministicUuid(`ai_monthly:${instrumentId}:${yearMonth}`),
      instrumentId,
      yearMonth,
      closePrice,
      returnBps,
      source,
      updatedAt: exportedAt,
    });
  };

  const pushSeries = (instrumentId, series) => {
    for (const row of series) {
      pushAiMonthly(instrumentId, row.ym, row.price, row.bps, row.source);
    }
  };

  pushSeries(aiIds.msciWorld, MSCI_WORLD_60M_SERIES);
  pushSeries(
    aiIds.eurostoxx,
    buildCorrelatedMonthlySeries({
      baseSeries: MSCI_WORLD_60M_SERIES,
      seedKey: "analysis:eurostoxx50",
      beta: 0.92,
      alphaMonthlyBps: -12,
      noiseAmpBps: 185,
      initialPrice: 100,
    }),
  );
  pushSeries(aiIds.euroBond1to3, EURO_SHORT_BOND_60M_SERIES);
  pushSeries(
    aiIds.vanguardGlobal,
    buildCorrelatedMonthlySeries({
      baseSeries: MSCI_WORLD_60M_SERIES,
      seedKey: "analysis:vanguard_global",
      beta: 0.995,
      alphaMonthlyBps: -2,
      noiseAmpBps: 18,
      initialPrice: 31.4,
      sourceForYm: () => "csv",
    }),
  );

  pushSeries(aiIds.etfWorld, buildEtfWorldPrefixSeries());
  for (const row of ETF_MONTHLY_SERIES) {
    pushAiMonthly(
      aiIds.etfWorld,
      row.ym,
      row.price,
      row.bps,
      row.ym.startsWith("2026-") ? "yahoo_finance" : "csv",
    );
  }

  pushAiMonthly(aiIds.inditex, "2025-10", "48.2000", null, "manual");
  pushAiMonthly(aiIds.inditex, "2025-11", "49.6460", null, "manual");
  pushAiMonthly(aiIds.inditex, "2025-12", "51.1354", 300, "manual");
  pushAiMonthly(aiIds.inditex, "2026-01", null, -145, "manual");

  return {
    aiIds,
    analysisInstruments,
    instrumentAnnualReturns,
    instrumentMonthlyReturns,
  };
}
