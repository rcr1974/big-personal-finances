import { ETF_MONTHLY_SERIES } from "./analysis.mjs";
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
  normalizeTag,
} from "./utils.mjs";

function buildWatchlistInstruments(timeline, vehIds, wlIds) {
  const { startYm, exportedAt, ymAtIdx } = timeline;

  return [
    {
      id: wlIds.msciWorld,
      name: "MSCI World (EUR, Acumulación)",
      isin: null,
      ticker: "NDDUWI",
      yahooTicker: null,
      morningstarId: null,
      type: "index",
      assetManager: "MSCI",
      category: null,
      terBps: null,
      aumMillions: null,
      aumCurrency: null,
      dividendYieldBps: null,
      benchmarkInstrumentId: null,
      benchmarkLabel: null,
      linkedVehicleId: null,
      benchmarkKey: MSCI_WORLD_BENCHMARK_KEY,
      isBenchmark: true,
      description:
        "Índice de referencia global de renta variable desarrollada en EUR (dividendos netos reinvertidos).",
      notes: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.sp500,
      name: "S&P 500 (EUR, Acumulación)",
      isin: null,
      ticker: "SPXEUR",
      yahooTicker: "^GSPC",
      morningstarId: null,
      type: "index",
      assetManager: "S&P Dow Jones Indices",
      category: null,
      terBps: null,
      aumMillions: null,
      aumCurrency: null,
      dividendYieldBps: null,
      benchmarkInstrumentId: null,
      benchmarkLabel: null,
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Índice de las 500 mayores empresas cotizadas de Estados Unidos en EUR.",
      notes: "Referencia secundaria para fondos USA.",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.vanguardGlobal,
      name: "Vanguard Global Stock Index Fund EUR Acc",
      isin: "IE00B03HD191",
      ticker: "0P00000T7J",
      yahooTicker: "0P00000RQC.F",
      morningstarId: "F0GBR04SKK",
      type: "fund",
      assetManager: "Vanguard",
      category: "Renta Variable Global",
      terBps: 18,
      aumMillions: 18900,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Fondo índice de acumulación que replica el MSCI World con traspasabilidad fiscal en España.",
      notes: "Coincide por ISIN con la posición principal de Cartera.",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.etfWorld,
      name: "iShares Core MSCI World UCITS ETF",
      isin: "IE00B4L5Y983",
      ticker: "IWDA",
      yahooTicker: "IWDA.AS",
      morningstarId: "0P0000M64Y",
      type: "etf",
      assetManager: "BlackRock (iShares)",
      category: "Renta Variable Global Desarrollada",
      terBps: 20,
      aumMillions: 84200,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: vehIds.etfWorld,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "ETF físico de acumulación sobre renta variable desarrollada global.",
      notes: "Vinculado directamente al vehículo en DEGIRO.",
      createdAt: monthStartIso(ymAtIdx(timeline.degiroStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.ftseAllWorld,
      name: "Vanguard FTSE All-World UCITS ETF",
      isin: "IE00BK5BQT80",
      ticker: "VWCE",
      yahooTicker: "VWCE.DE",
      morningstarId: "0P0001I3S0",
      type: "etf",
      assetManager: "Vanguard",
      category: "Renta Variable Global",
      terBps: 22,
      aumMillions: 29450,
      aumCurrency: "EUR",
      dividendYieldBps: 165,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "FTSE All-World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "ETF global todo-en-uno incluyendo mercados desarrollados y emergentes.",
      notes: "Candidato para simplificar cartera en una sola línea.",
      createdAt: monthStartIso(ymAtIdx(timeline.degiroStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.fidelitySp500,
      name: "Fidelity S&P 500 Index Fund P-ACC-EUR",
      isin: "IE00BYX5MX67",
      ticker: null,
      yahooTicker: "0P0001CLDK.F",
      morningstarId: "F00001076P",
      type: "fund",
      assetManager: "Fidelity International",
      category: "Renta Variable EE.UU.",
      terBps: 6,
      aumMillions: 6420,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      benchmarkInstrumentId: wlIds.sp500,
      benchmarkLabel: "S&P 500 NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description: "Fondo indexado estadounidense de coste ultra bajo.",
      notes: "Seguimiento frente a S&P 500.",
      createdAt: monthStartIso(ymAtIdx(timeline.jointStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.fundsmith,
      name: "Fundsmith Equity Fund T EUR Acc",
      isin: "LU0690375182",
      ticker: null,
      yahooTicker: null,
      morningstarId: "F00000N5U0",
      type: "fund",
      assetManager: "Fundsmith",
      category: "Renta Variable Global Growth",
      terBps: 105,
      aumMillions: 12450,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      benchmarkInstrumentId: null,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Gestión activa concentrada en compañías de alta calidad global.",
      notes: null,
      createdAt: monthStartIso(ymAtIdx(timeline.promoStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.microsoft,
      name: "Microsoft Corporation",
      isin: "US5949181045",
      ticker: "MSFT",
      yahooTicker: "MSFT",
      morningstarId: null,
      type: "stock",
      assetManager: null,
      category: "Tecnología",
      terBps: 0,
      aumMillions: 3150000,
      aumCurrency: "USD",
      dividendYieldBps: 78,
      benchmarkInstrumentId: wlIds.sp500,
      benchmarkLabel: "S&P 500 NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Líder en software empresarial, nube Azure e inteligencia artificial.",
      notes: "Valoración en radar para compra en correcciones.",
      createdAt: monthStartIso(ymAtIdx(timeline.promoStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.pensionCandidate,
      name: "Plan Pensiones MyInvestor Indexado Global",
      isin: null,
      ticker: "N5400",
      yahooTicker: null,
      morningstarId: null,
      type: "pension_plan",
      assetManager: "MyInvestor",
      category: "Renta Variable Global",
      terBps: 49,
      aumMillions: 410,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Alternativa de plan de pensiones indexado global de bajo coste.",
      notes: "1 único año de histórico para probar CAGR con n=1.",
      createdAt: monthStartIso(ymAtIdx(timeline.inactiveStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.euroBondEtf,
      name: "iShares € Govt Bond 1-3yr UCITS ETF",
      isin: "IE00B14X4Q57",
      ticker: "IBGS",
      yahooTicker: "IBGS.DE",
      morningstarId: null,
      type: "etf",
      assetManager: "BlackRock (iShares)",
      category: "Renta Fija Soberana Euro Corto Plazo",
      terBps: 15,
      aumMillions: 3820,
      aumCurrency: "EUR",
      dividendYieldBps: 245,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "Bloomberg Euro Aggregate 1-3Y",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "ETF de deuda soberana europea a corto plazo (baja volatilidad y baja correlación frente a renta variable).",
      notes: "Candidato defensivo para amortiguar drawdowns.",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
  ];
}

function buildWatchlistLinksAndTags(exportedAt, wlIds) {
  const watchlistLinks = [];
  const pushWlLink = (instrumentId, provider, label, url, sortOrder) => {
    watchlistLinks.push({
      id: deterministicUuid(`wl_link:${instrumentId}:${sortOrder}:${provider}`),
      instrumentId,
      provider,
      label,
      url,
      sortOrder,
      createdAt: exportedAt,
    });
  };

  pushWlLink(
    wlIds.vanguardGlobal,
    "morningstar",
    "Ficha Morningstar ES",
    "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F0GBR04SKK",
    0,
  );
  pushWlLink(
    wlIds.vanguardGlobal,
    "finect",
    "Comparador Finect",
    "https://www.finect.com/fondos-inversion/IE00B03HD191",
    1,
  );
  pushWlLink(
    wlIds.vanguardGlobal,
    "prospectus",
    "DFI / Folleto KID",
    "https://fund-docs.vanguard.com/ie00b03hd191-kid-es.pdf",
    2,
  );
  pushWlLink(
    wlIds.etfWorld,
    "justetf",
    "Ficha justETF",
    "https://www.justetf.com/es/etf-profile.html?isin=IE00B4L5Y983",
    0,
  );
  pushWlLink(
    wlIds.etfWorld,
    "morningstar",
    "Morningstar IWDA",
    "https://www.morningstar.es/es/etf/snapshot/snapshot.aspx?id=0P0000M64Y",
    1,
  );
  pushWlLink(
    wlIds.ftseAllWorld,
    "justetf",
    "Ficha justETF VWCE",
    "https://www.justetf.com/es/etf-profile.html?isin=IE00BK5BQT80",
    0,
  );
  pushWlLink(
    wlIds.ftseAllWorld,
    "other",
    "Web oficial Vanguard Europa",
    "https://www.nl.vanguard/professional/product/etf/equity/9679/ftse-all-world-ucits-etf-usd-accumulating",
    1,
  );
  pushWlLink(
    wlIds.fidelitySp500,
    "finect",
    "Ficha Finect S&P 500",
    "https://www.finect.com/fondos-inversion/IE00BYX5MX67",
    0,
  );
  pushWlLink(
    wlIds.microsoft,
    "other",
    "Relación con Inversores Microsoft",
    "https://www.microsoft.com/en-us/investor",
    0,
  );

  const watchlistTags = [];
  const pushWlTags = (instrumentId, rawTags) => {
    for (const raw of rawTags) {
      const { tag, normalizedTag } = normalizeTag(raw);
      watchlistTags.push({
        id: deterministicUuid(`wl_tag:${instrumentId}:${normalizedTag}`),
        instrumentId,
        tag,
        normalizedTag,
        createdAt: exportedAt,
      });
    }
  };

  pushWlTags(wlIds.vanguardGlobal, [
    "Renta Variable",
    "Índice Global",
    "Acumulación",
    "Traspasable",
  ]);
  pushWlTags(wlIds.etfWorld, [
    "Renta Variable",
    "Índice Global",
    "Bajo Coste",
    "Acumulación",
  ]);
  pushWlTags(wlIds.ftseAllWorld, [
    "Renta Variable",
    "Índice Global",
    "Emergentes",
    "Bajo Coste",
  ]);
  pushWlTags(wlIds.fidelitySp500, [
    "Renta Variable",
    "Estados Unidos",
    "Bajo Coste",
    "Traspasable",
  ]);
  pushWlTags(wlIds.microsoft, ["Tecnología", "Estados Unidos", "Calidad"]);
  pushWlTags(wlIds.pensionCandidate, [
    "Jubilación",
    "Índice Global",
    "Bajo Coste",
  ]);
  pushWlTags(wlIds.euroBondEtf, ["Renta Fija", "Bajo Coste"]);

  return { watchlistLinks, watchlistTags };
}

function buildWatchlistReturns(exportedAt, wlIds) {
  const watchlistAnnualReturns = [];
  const pushWlAnnual = (instrumentId, year, returnBps, source) => {
    watchlistAnnualReturns.push({
      id: deterministicUuid(`wl_annual:${instrumentId}:${year}`),
      instrumentId,
      year,
      returnBps,
      source,
      updatedAt: exportedAt,
    });
  };

  for (const row of MSCI_WORLD_EUR_ANNUAL) {
    pushWlAnnual(wlIds.msciWorld, row.year, row.returnBps, "system_seed");
  }
  for (const [y, bps] of [
    [2019, 3310],
    [2020, 803],
    [2021, 3789],
    [2022, -1317],
    [2023, 2141],
    [2024, 3282],
    [2025, 920],
  ]) {
    pushWlAnnual(wlIds.sp500, y, bps, "manual");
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
    pushWlAnnual(wlIds.vanguardGlobal, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2021, 3090],
    [2022, -1282],
    [2023, 1948],
  ]) {
    pushWlAnnual(wlIds.etfWorld, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2020, 625],
    [2021, 2765],
    [2022, -1308],
    [2023, 1795],
    [2024, 2498],
    [2025, 712],
  ]) {
    pushWlAnnual(wlIds.ftseAllWorld, y, bps, "csv");
  }
  for (const [y, bps] of [
    [2020, 795],
    [2021, 3772],
    [2022, -1324],
    [2023, 2130],
    [2024, 3268],
    [2025, 910],
  ]) {
    pushWlAnnual(wlIds.fidelitySp500, y, bps, "csv");
  }
  for (const [y, bps] of [
    [2019, 3245],
    [2020, 815],
    [2021, 2890],
    [2022, -1780],
    [2023, 1450],
    [2024, 1520],
    [2025, 610],
  ]) {
    pushWlAnnual(wlIds.fundsmith, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2021, 5120],
    [2022, -2380],
    [2023, 5240],
    [2024, 1980],
    [2025, 1460],
  ]) {
    pushWlAnnual(wlIds.microsoft, y, bps, "manual");
  }
  pushWlAnnual(wlIds.pensionCandidate, 2025, 635, "manual");

  const watchlistMonthlyReturns = [];
  const pushWlMonthly = (
    instrumentId,
    yearMonth,
    closePrice,
    returnBps,
    source,
  ) => {
    watchlistMonthlyReturns.push({
      id: deterministicUuid(`wl_monthly:${instrumentId}:${yearMonth}`),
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
      pushWlMonthly(instrumentId, row.ym, row.price, row.bps, row.source);
    }
  };

  const sp500Series = buildCorrelatedMonthlySeries({
    baseSeries: MSCI_WORLD_60M_SERIES,
    seedKey: "watchlist:sp500_eur",
    beta: 1.12,
    alphaMonthlyBps: 22,
    noiseAmpBps: 110,
    initialPrice: 100,
  });

  pushSeries(wlIds.msciWorld, MSCI_WORLD_60M_SERIES);
  pushSeries(wlIds.sp500, sp500Series);
  pushSeries(
    wlIds.vanguardGlobal,
    buildCorrelatedMonthlySeries({
      baseSeries: MSCI_WORLD_60M_SERIES,
      seedKey: "watchlist:vanguard_global",
      beta: 0.995,
      alphaMonthlyBps: -2,
      noiseAmpBps: 18,
      initialPrice: 31.4,
    }),
  );
  pushSeries(wlIds.etfWorld, buildEtfWorldPrefixSeries());
  for (const row of ETF_MONTHLY_SERIES) {
    pushWlMonthly(
      wlIds.etfWorld,
      row.ym,
      row.price,
      row.bps,
      row.ym.startsWith("2026-") ? "yahoo_finance" : "csv",
    );
  }
  pushSeries(
    wlIds.ftseAllWorld,
    buildCorrelatedMonthlySeries({
      baseSeries: MSCI_WORLD_60M_SERIES,
      seedKey: "watchlist:vwce_candidate",
      beta: 0.96,
      alphaMonthlyBps: -8,
      noiseAmpBps: 115,
      initialPrice: 86.2,
    }),
  );
  pushSeries(
    wlIds.fidelitySp500,
    buildCorrelatedMonthlySeries({
      baseSeries: sp500Series,
      seedKey: "watchlist:fidelity_sp500",
      beta: 0.998,
      alphaMonthlyBps: -1,
      noiseAmpBps: 12,
      initialPrice: 18.5,
    }),
  );
  pushSeries(
    wlIds.fundsmith,
    buildCorrelatedMonthlySeries({
      baseSeries: MSCI_WORLD_60M_SERIES,
      seedKey: "watchlist:fundsmith",
      beta: 0.82,
      alphaMonthlyBps: -18,
      noiseAmpBps: 210,
      initialPrice: 52.0,
    }),
  );
  pushSeries(wlIds.euroBondEtf, EURO_SHORT_BOND_60M_SERIES);
  for (const [ym, price, bps] of [
    ["2026-01", "412.50", null],
    ["2026-02", "424.875", null],
    ["2026-03", "431.25", 150],
    ["2026-04", "428.00", -75],
  ]) {
    pushWlMonthly(wlIds.microsoft, ym, price, bps, "manual");
  }

  return { watchlistAnnualReturns, watchlistMonthlyReturns };
}

export function buildSyntheticWatchlist({ timeline, vehIds }) {
  const wlIds = {
    msciWorld: deterministicUuid("watchlist:msci_world_eur"),
    sp500: deterministicUuid("watchlist:sp500_eur"),
    vanguardGlobal: deterministicUuid("watchlist:vanguard_global_isin_match"),
    etfWorld: deterministicUuid("watchlist:ishares_etf_linked"),
    ftseAllWorld: deterministicUuid("watchlist:vwce_candidate"),
    fidelitySp500: deterministicUuid("watchlist:fidelity_sp500"),
    fundsmith: deterministicUuid("watchlist:fundsmith_no_links_tags"),
    microsoft: deterministicUuid("watchlist:microsoft_stock"),
    pensionCandidate: deterministicUuid("watchlist:pension_candidate"),
    euroBondEtf: deterministicUuid("watchlist:euro_bond_1_3y_etf"),
  };

  const watchlistInstruments = buildWatchlistInstruments(
    timeline,
    vehIds,
    wlIds,
  );
  const { watchlistLinks, watchlistTags } = buildWatchlistLinksAndTags(
    timeline.exportedAt,
    wlIds,
  );
  const { watchlistAnnualReturns, watchlistMonthlyReturns } =
    buildWatchlistReturns(timeline.exportedAt, wlIds);

  return {
    wlIds,
    watchlistInstruments,
    watchlistLinks,
    watchlistTags,
    watchlistAnnualReturns,
    watchlistMonthlyReturns,
  };
}
