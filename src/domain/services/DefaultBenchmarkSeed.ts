import {
  createAnalysisInstrument,
  type AnalysisInstrument,
} from "@/domain/entities/AnalysisInstrument";
import {
  createInstrumentAnnualReturn,
  type InstrumentAnnualReturn,
} from "@/domain/entities/InstrumentAnnualReturn";
import {
  createWatchlistAnnualReturn,
  type WatchlistAnnualReturn,
} from "@/domain/entities/WatchlistAnnualReturn";
import {
  createWatchlistInstrument,
  type WatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";

export const MSCI_WORLD_BENCHMARK_KEY = "msci_world_eur" as const;

export interface BenchmarkAnnualSeedEntry {
  readonly year: number;
  readonly returnBps: number;
}

export interface DefaultBenchmarkSeedSpec {
  readonly benchmarkKey: typeof MSCI_WORLD_BENCHMARK_KEY;
  readonly name: string;
  readonly isinOrTicker: string;
  readonly type: "index";
  readonly isBenchmark: true;
  readonly notes: string | null;
  readonly source: "system_seed";
  readonly annualReturns: readonly BenchmarkAnnualSeedEntry[];
}

export const MSCI_WORLD_EUR_SEED: DefaultBenchmarkSeedSpec = {
  benchmarkKey: MSCI_WORLD_BENCHMARK_KEY,
  name: "MSCI World (EUR, Acumulación)",
  isinOrTicker: "NDDUWI · Índice neto EUR",
  type: "index",
  isBenchmark: true,
  notes: null,
  source: "system_seed",
  annualReturns: [
    { year: 2001, returnBps: -1218 },
    { year: 2002, returnBps: -3267 },
    { year: 2003, returnBps: 1052 },
    { year: 2004, returnBps: 637 },
    { year: 2005, returnBps: 2641 },
    { year: 2006, returnBps: 755 },
    { year: 2007, returnBps: -245 },
    { year: 2008, returnBps: -3729 },
    { year: 2009, returnBps: 2558 },
    { year: 2010, returnBps: 2050 },
    { year: 2011, returnBps: -245 },
    { year: 2012, returnBps: 1359 },
    { year: 2013, returnBps: 2119 },
    { year: 2014, returnBps: 1950 },
    { year: 2015, returnBps: 1042 },
    { year: 2016, returnBps: 1073 },
    { year: 2017, returnBps: 751 },
    { year: 2018, returnBps: -411 },
    { year: 2019, returnBps: 3002 },
    { year: 2020, returnBps: 633 },
    { year: 2021, returnBps: 3107 },
    { year: 2022, returnBps: -1278 },
    { year: 2023, returnBps: 1960 },
    { year: 2024, returnBps: 2660 },
    { year: 2025, returnBps: 677 },
  ],
};

export interface BuildDefaultBenchmarkParams {
  readonly userId: string;
  readonly nowIso: string;
  readonly generateId: () => string;
}

export interface DefaultBenchmarkSeedResult {
  readonly instrument: AnalysisInstrument;
  readonly annualReturns: readonly InstrumentAnnualReturn[];
}

export interface DefaultWatchlistBenchmarkSeedResult {
  readonly instrument: WatchlistInstrument;
  readonly annualReturns: readonly WatchlistAnnualReturn[];
}

export const DefaultBenchmarkSeed = {
  build(params: BuildDefaultBenchmarkParams): DefaultBenchmarkSeedResult {
    const instrument = createAnalysisInstrument({
      id: params.generateId(),
      userId: params.userId,
      name: MSCI_WORLD_EUR_SEED.name,
      isinOrTicker: MSCI_WORLD_EUR_SEED.isinOrTicker,
      type: MSCI_WORLD_EUR_SEED.type,
      linkedVehicleId: null,
      benchmarkKey: MSCI_WORLD_EUR_SEED.benchmarkKey,
      isBenchmark: MSCI_WORLD_EUR_SEED.isBenchmark,
      notes: MSCI_WORLD_EUR_SEED.notes,
      nowIso: params.nowIso,
    });

    const annualReturns = MSCI_WORLD_EUR_SEED.annualReturns.map((entry) =>
      createInstrumentAnnualReturn({
        id: params.generateId(),
        userId: params.userId,
        instrumentId: instrument.id,
        year: entry.year,
        returnBps: entry.returnBps,
        source: MSCI_WORLD_EUR_SEED.source,
        updatedAt: params.nowIso,
      }),
    );

    return {
      instrument,
      annualReturns,
    };
  },

  buildWatchlist(
    params: BuildDefaultBenchmarkParams,
  ): DefaultWatchlistBenchmarkSeedResult {
    const instrument = createWatchlistInstrument({
      id: params.generateId(),
      userId: params.userId,
      name: MSCI_WORLD_EUR_SEED.name,
      isin: null,
      ticker: "NDDUWI",
      morningstarId: null,
      type: MSCI_WORLD_EUR_SEED.type,
      assetManager: "MSCI",
      terBps: null,
      benchmarkInstrumentId: null,
      benchmarkLabel: null,
      linkedVehicleId: null,
      benchmarkKey: MSCI_WORLD_EUR_SEED.benchmarkKey,
      isBenchmark: MSCI_WORLD_EUR_SEED.isBenchmark,
      description:
        "Índice de referencia global de renta variable desarrollada en EUR (dividendos netos reinvertidos).",
      notes: MSCI_WORLD_EUR_SEED.notes,
      nowIso: params.nowIso,
    });

    const annualReturns = MSCI_WORLD_EUR_SEED.annualReturns.map((entry) =>
      createWatchlistAnnualReturn({
        id: params.generateId(),
        userId: params.userId,
        instrumentId: instrument.id,
        year: entry.year,
        returnBps: entry.returnBps,
        source: MSCI_WORLD_EUR_SEED.source,
        updatedAt: params.nowIso,
      }),
    );

    return {
      instrument,
      annualReturns,
    };
  },
} as const;
