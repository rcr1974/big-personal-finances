import type { WatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import {
  createWatchlistInstrument,
  type WatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";
import {
  buildWatchlistLinks,
  type WatchlistLink,
} from "@/domain/entities/WatchlistLink";
import type { WatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import {
  deduplicateWatchlistTags,
  type WatchlistTag,
} from "@/domain/entities/WatchlistTag";
import { DefaultBenchmarkSeed } from "@/domain/services/DefaultBenchmarkSeed";
import type { DemoBuildContext } from "./deterministic-ids";
import {
  buildDemoWatchlistAnnualReturns,
  buildDemoWatchlistMonthlyReturns,
} from "./watchlist-returns.demo";

export interface DemoWatchlistDataResult {
  readonly watchlistInstruments: readonly WatchlistInstrument[];
  readonly watchlistLinks: readonly WatchlistLink[];
  readonly watchlistTags: readonly WatchlistTag[];
  readonly watchlistAnnualReturns: readonly WatchlistAnnualReturn[];
  readonly watchlistMonthlyReturns: readonly WatchlistMonthlyReturn[];
}

interface WatchlistInstrumentRefs {
  readonly benchmark: WatchlistInstrument;
  readonly sp500Index: WatchlistInstrument;
  readonly vanguardGlobal: WatchlistInstrument;
  readonly vanguardSp500Etf: WatchlistInstrument;
  readonly fundsmithQuality: WatchlistInstrument;
  readonly benchmarkAnnualReturns: readonly WatchlistAnnualReturn[];
}

function buildWatchlistIndices(ctx: DemoBuildContext): {
  readonly benchmark: WatchlistInstrument;
  readonly sp500Index: WatchlistInstrument;
  readonly benchmarkAnnualReturns: readonly WatchlistAnnualReturn[];
} {
  const { userId, nowIso, id } = ctx;

  let wlBenchmarkSeq = 0;
  const wlBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
    userId,
    nowIso,
    generateId: () => {
      const key =
        wlBenchmarkSeq === 0
          ? "watchlist:instrument:msci_world_eur"
          : `watchlist:annual:msci_world_eur:${wlBenchmarkSeq}`;
      wlBenchmarkSeq += 1;
      return id(key);
    },
  });

  const sp500Index = createWatchlistInstrument({
    id: id("watchlist:instrument:sp500_eur"),
    userId,
    name: "S&P 500 (EUR, Acumulación)",
    isin: null,
    ticker: "SPXEUR",
    yahooTicker: "^GSPC",
    morningstarId: null,
    type: "index",
    assetManager: "S&P Dow Jones Indices",
    terBps: null,
    benchmarkInstrumentId: null,
    benchmarkLabel: null,
    linkedVehicleId: null,
    benchmarkKey: null,
    isBenchmark: false,
    description:
      "Índice de las 500 mayores empresas cotizadas de Estados Unidos en EUR (dividendos netos reinvertidos).",
    notes: "Referencia secundaria para fondos y ETFs de bolsa estadounidense.",
    nowIso,
  });

  return {
    benchmark: wlBenchmarkSeed.instrument,
    sp500Index,
    benchmarkAnnualReturns: wlBenchmarkSeed.annualReturns,
  };
}

function buildWatchlistInstruments(
  ctx: DemoBuildContext,
): WatchlistInstrumentRefs {
  const { userId, nowIso, id } = ctx;
  const { benchmark, sp500Index, benchmarkAnnualReturns } =
    buildWatchlistIndices(ctx);

  const vanguardGlobal = createWatchlistInstrument({
    id: id("watchlist:instrument:vanguard_global"),
    userId,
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
    benchmarkInstrumentId: benchmark.id,
    benchmarkLabel: "MSCI World NR EUR",
    linkedVehicleId: null,
    benchmarkKey: null,
    isBenchmark: false,
    description:
      "Fondo índice de acumulación que replica el MSCI World con traspasabilidad fiscal en España.",
    notes:
      "Coincide por ISIN con la posición principal de Cartera; listo para sincronizar históricos hacia Análisis.",
    nowIso,
  });

  const vanguardSp500Etf = createWatchlistInstrument({
    id: id("watchlist:instrument:vanguard_sp500_etf"),
    userId,
    name: "Vanguard S&P 500 UCITS ETF (EUR Acc)",
    isin: "IE00BFMXXD54",
    ticker: "VUAA",
    yahooTicker: "VUAA.DE",
    morningstarId: "0P0001I3RL",
    type: "etf",
    assetManager: "Vanguard",
    category: "Renta Variable EE.UU.",
    terBps: 7,
    aumMillions: 41800,
    aumCurrency: "EUR",
    dividendYieldBps: 132,
    benchmarkInstrumentId: sp500Index.id,
    benchmarkLabel: "S&P 500 NR EUR",
    linkedVehicleId: null,
    benchmarkKey: null,
    isBenchmark: false,
    description:
      "ETF UCITS de réplica física completa sobre el S&P 500 en acumulación con costes ultrabajos.",
    notes:
      "Candidato en seguimiento con serie mensual 2024–2026 (incluye hueco N/D en agosto 2026).",
    nowIso,
  });

  const fundsmithQuality = createWatchlistInstrument({
    id: id("watchlist:instrument:fundsmith_equity"),
    userId,
    name: "Fundsmith Equity Fund T EUR Acc",
    isin: "LU0690375182",
    ticker: "FSEQTEA",
    morningstarId: "F00000OHB3",
    type: "fund",
    assetManager: "Fundsmith",
    category: "Renta Variable Global Growth",
    terBps: 104,
    aumMillions: 12450,
    aumCurrency: "EUR",
    dividendYieldBps: null,
    benchmarkInstrumentId: benchmark.id,
    benchmarkLabel: "MSCI World NR EUR",
    linkedVehicleId: null,
    benchmarkKey: null,
    isBenchmark: false,
    description:
      "Fondo de gestión activa estilo quality growth concentrado en compañías globales con altos retornos sobre capital.",
    notes:
      "Seguimiento con histórico únicamente anual para comparar alpha y consistencia frente al MSCI World.",
    nowIso,
  });

  return {
    benchmark,
    sp500Index,
    vanguardGlobal,
    vanguardSp500Etf,
    fundsmithQuality,
    benchmarkAnnualReturns,
  };
}

function buildDemoWatchlistLinks(
  ctx: DemoBuildContext,
  refs: WatchlistInstrumentRefs,
): readonly WatchlistLink[] {
  const { userId, nowIso, id } = ctx;
  let wlLinkSeq = 0;
  const nextWlLinkId = () => {
    wlLinkSeq += 1;
    return id(`watchlist:link:${wlLinkSeq}`);
  };

  return [
    ...buildWatchlistLinks({
      userId,
      instrumentId: refs.vanguardGlobal.id,
      createdAt: nowIso,
      generateId: nextWlLinkId,
      links: [
        {
          provider: "morningstar",
          label: "Morningstar España",
          url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F0GBR04SKK",
        },
        {
          provider: "finect",
          label: "Ficha Finect",
          url: "https://www.finect.com/fondos-inversion/IE00B03HD191-Vanguard_global_stock_index_eur_acc",
        },
      ],
    }),
    ...buildWatchlistLinks({
      userId,
      instrumentId: refs.vanguardSp500Etf.id,
      createdAt: nowIso,
      generateId: nextWlLinkId,
      links: [
        {
          provider: "justetf",
          label: "Ficha JustETF",
          url: "https://www.justetf.com/en/etf-profile.html?isin=IE00BFMXXD54",
        },
        {
          provider: "morningstar",
          label: "Morningstar ETF",
          url: "https://www.morningstar.es/es/etf/snapshot/snapshot.aspx?id=0P0001I3RL",
        },
      ],
    }),
    ...buildWatchlistLinks({
      userId,
      instrumentId: refs.fundsmithQuality.id,
      createdAt: nowIso,
      generateId: nextWlLinkId,
      links: [
        {
          provider: "morningstar",
          label: "Morningstar España",
          url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000OHB3",
        },
        {
          provider: "finect",
          label: "Ficha Finect",
          url: "https://www.finect.com/fondos-inversion/LU0690375182-Fundsmith_equity_t_eur_acc",
        },
        {
          provider: "prospectus",
          label: "Folleto Fundsmith",
          url: "https://www.fundsmith.eu/factsheets/",
        },
      ],
    }),
  ];
}

function buildDemoWatchlistTags(
  ctx: DemoBuildContext,
  refs: WatchlistInstrumentRefs,
): readonly WatchlistTag[] {
  const { userId, nowIso, id } = ctx;
  let wlTagSeq = 0;
  const nextWlTagId = () => {
    wlTagSeq += 1;
    return id(`watchlist:tag:${wlTagSeq}`);
  };

  return [
    ...deduplicateWatchlistTags({
      userId,
      instrumentId: refs.vanguardGlobal.id,
      createdAt: nowIso,
      generateId: nextWlTagId,
      tags: ["Renta Variable Global", "Indexado", "Core"],
    }),
    ...deduplicateWatchlistTags({
      userId,
      instrumentId: refs.vanguardSp500Etf.id,
      createdAt: nowIso,
      generateId: nextWlTagId,
      tags: ["EE. UU.", "Indexado", "Bajo coste"],
    }),
    ...deduplicateWatchlistTags({
      userId,
      instrumentId: refs.fundsmithQuality.id,
      createdAt: nowIso,
      generateId: nextWlTagId,
      tags: ["Quality", "Gestión Activa", "Renta Variable Global"],
    }),
  ];
}

export function buildDemoWatchlistData(
  ctx: DemoBuildContext,
): DemoWatchlistDataResult {
  const refs = buildWatchlistInstruments(ctx);

  // Índices primero para satisfacer la auto-FK benchmark_instrument_id en inserción por lotes
  const watchlistInstruments: readonly WatchlistInstrument[] = [
    refs.benchmark,
    refs.sp500Index,
    refs.vanguardGlobal,
    refs.vanguardSp500Etf,
    refs.fundsmithQuality,
  ];

  const watchlistLinks = buildDemoWatchlistLinks(ctx, refs);
  const watchlistTags = buildDemoWatchlistTags(ctx, refs);
  const watchlistAnnualReturns = buildDemoWatchlistAnnualReturns(
    ctx,
    {
      sp500IndexId: refs.sp500Index.id,
      vanguardGlobalId: refs.vanguardGlobal.id,
      vanguardSp500EtfId: refs.vanguardSp500Etf.id,
      fundsmithQualityId: refs.fundsmithQuality.id,
    },
    refs.benchmarkAnnualReturns,
  );
  const watchlistMonthlyReturns = buildDemoWatchlistMonthlyReturns(
    ctx,
    refs.vanguardSp500Etf.id,
  );

  return {
    watchlistInstruments,
    watchlistLinks,
    watchlistTags,
    watchlistAnnualReturns,
    watchlistMonthlyReturns,
  };
}
