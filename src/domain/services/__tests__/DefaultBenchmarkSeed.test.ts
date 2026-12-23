import { describe, expect, it } from "vitest";
import {
  DefaultBenchmarkSeed,
  MSCI_WORLD_BENCHMARK_KEY,
  MSCI_WORLD_EUR_SEED,
} from "@/domain/services/DefaultBenchmarkSeed";

const EXPECTED_MSCI_WORLD_RETURNS: ReadonlyArray<readonly [number, number]> = [
  [2001, -1218],
  [2002, -3267],
  [2003, 1052],
  [2004, 637],
  [2005, 2641],
  [2006, 755],
  [2007, -245],
  [2008, -3729],
  [2009, 2558],
  [2010, 2050],
  [2011, -245],
  [2012, 1359],
  [2013, 2119],
  [2014, 1950],
  [2015, 1042],
  [2016, 1073],
  [2017, 751],
  [2018, -411],
  [2019, 3002],
  [2020, 633],
  [2021, 3107],
  [2022, -1278],
  [2023, 1960],
  [2024, 2660],
  [2025, 677],
];

describe("DefaultBenchmarkSeed (MSCI World EUR 2001–2025)", () => {
  it("define los metadatos exactos y los 25 años verificados de Spec 12", () => {
    expect(MSCI_WORLD_BENCHMARK_KEY).toBe("msci_world_eur");
    expect(MSCI_WORLD_EUR_SEED.benchmarkKey).toBe("msci_world_eur");
    expect(MSCI_WORLD_EUR_SEED.name).toBe("MSCI World (EUR, Acumulación)");
    expect(MSCI_WORLD_EUR_SEED.isinOrTicker).toBe("NDDUWI · Índice neto EUR");
    expect(MSCI_WORLD_EUR_SEED.type).toBe("index");
    expect(MSCI_WORLD_EUR_SEED.isBenchmark).toBe(true);
    expect(MSCI_WORLD_EUR_SEED.source).toBe("system_seed");

    expect(MSCI_WORLD_EUR_SEED.annualReturns).toHaveLength(25);
    expect(
      MSCI_WORLD_EUR_SEED.annualReturns.map((r) => [r.year, r.returnBps]),
    ).toEqual(EXPECTED_MSCI_WORLD_RETURNS);
  });

  it("construye de forma pura las entidades del benchmark y sus 25 rentabilidades anuales", () => {
    let counter = 0;
    const generateId = (): string => {
      counter += 1;
      return `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
    };

    const built = DefaultBenchmarkSeed.build({
      userId: "user-seed",
      nowIso: "2026-03-01T10:00:00.000Z",
      generateId,
    });

    expect(built.instrument.id).toBe("00000000-0000-4000-8000-000000000001");
    expect(built.instrument.userId).toBe("user-seed");
    expect(built.instrument.benchmarkKey).toBe("msci_world_eur");
    expect(built.instrument.isBenchmark).toBe(true);
    expect(built.instrument.linkedVehicleId).toBeNull();
    expect(built.annualReturns).toHaveLength(25);

    const uniqueYears = new Set(built.annualReturns.map((r) => r.year));
    expect(uniqueYears.size).toBe(25);

    for (const entry of built.annualReturns) {
      expect(entry.userId).toBe("user-seed");
      expect(entry.instrumentId).toBe(built.instrument.id);
      expect(entry.source).toBe("system_seed");
      expect(entry.updatedAt).toBe("2026-03-01T10:00:00.000Z");
    }
  });

  it("construye de forma pura la semilla MSCI World EUR (2001–2025) también para Watchlist", () => {
    let counter = 0;
    const generateId = (): string => {
      counter += 1;
      return `11111111-1111-4111-8111-${String(counter).padStart(12, "0")}`;
    };

    const built = DefaultBenchmarkSeed.buildWatchlist({
      userId: "user-watchlist",
      nowIso: "2026-03-01T10:00:00.000Z",
      generateId,
    });

    expect(built.instrument.id).toBe("11111111-1111-4111-8111-000000000001");
    expect(built.instrument.userId).toBe("user-watchlist");
    expect(built.instrument.name).toBe("MSCI World (EUR, Acumulación)");
    expect(built.instrument.ticker).toBe("NDDUWI");
    expect(built.instrument.type).toBe("index");
    expect(built.instrument.benchmarkKey).toBe("msci_world_eur");
    expect(built.instrument.isBenchmark).toBe(true);
    expect(built.instrument.linkedVehicleId).toBeNull();
    expect(built.instrument.benchmarkInstrumentId).toBeNull();
    expect(built.annualReturns).toHaveLength(25);
    expect(
      built.annualReturns.map((r) => [r.year, r.returnBps]),
    ).toEqual(EXPECTED_MSCI_WORLD_RETURNS);
    expect(
      built.annualReturns.every(
        (r) =>
          r.userId === "user-watchlist" &&
          r.instrumentId === built.instrument.id &&
          r.source === "system_seed",
      ),
    ).toBe(true);
  });
});
