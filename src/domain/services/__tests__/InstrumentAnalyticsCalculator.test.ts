import { describe, expect, it } from "vitest";
import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import type { InstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type { WatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  InstrumentAnalyticsCalculator,
  type AnnualReturnLike,
  type ComparableInstrumentLike,
  type MonthlyReturnLike,
} from "@/domain/services/InstrumentAnalyticsCalculator";
import type { AnalysisInstrumentDto } from "@/shared/contracts/instruments.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";

const USER_ID = "user-calc-test";
const NOW_ISO = "2026-03-01T10:00:00.000Z";

function makeInstrumentDto(
  overrides: Partial<AnalysisInstrumentDto> & {
    readonly id: string;
    readonly name: string;
  },
): AnalysisInstrumentDto {
  return {
    isinOrTicker: null,
    yahooTicker: null,
    type: "fund",
    linkedVehicleId: null,
    linkedVehicleName: null,
    benchmarkKey: null,
    isBenchmark: false,
    notes: null,
    annualYearsCount: 0,
    monthlyRecordsCount: 0,
    firstYear: null,
    lastYear: null,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
    ...overrides,
  };
}

function makeAnnualReturn(
  instrumentId: string,
  year: number,
  returnBps: number,
  source: "manual" | "csv" | "system_seed" = "manual",
): InstrumentAnnualReturn {
  return {
    id: `${instrumentId}-${year}`,
    userId: USER_ID,
    instrumentId,
    year,
    returnBps,
    source,
    updatedAt: NOW_ISO,
  };
}

function makeMonthlyReturn(
  instrumentId: string,
  yearMonth: string,
  closePrice: string | null,
  returnBps: number | null,
  source: "manual" | "csv" | "system_seed" = "csv",
): InstrumentMonthlyReturn {
  return {
    id: `${instrumentId}-${yearMonth}`,
    userId: USER_ID,
    instrumentId,
    yearMonth,
    closePrice,
    returnBps,
    source,
    updatedAt: NOW_ISO,
  };
}

describe("InstrumentAnalyticsCalculator (dominio puro)", () => {
  const msciId = "11111111-1111-4111-8111-111111111111";
  const alfaId = "22222222-2222-4222-8222-222222222222";
  const zetaId = "33333333-3333-4333-8333-333333333333";

  const msci = makeInstrumentDto({
    id: msciId,
    name: "MSCI World (EUR, Acumulación)",
    type: "index",
    benchmarkKey: "msci_world_eur",
    isBenchmark: true,
    annualYearsCount: 4,
    firstYear: 2022,
    lastYear: 2025,
  });
  const zeta = makeInstrumentDto({
    id: zetaId,
    name: "Zeta Fondo",
    type: "fund",
  });
  const alfa = makeInstrumentDto({
    id: alfaId,
    name: "Álfa ETF",
    type: "etf",
  });

  it("ordena MSCI World primero y el resto alfabéticamente, devuelve years ascendentes y marca N/D explícito sin interpolar", () => {
    const result = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [zeta, alfa, msci],
      annualReturns: [
        makeAnnualReturn(msciId, 2022, -1278, "system_seed"),
        makeAnnualReturn(msciId, 2023, 1960, "system_seed"),
        makeAnnualReturn(msciId, 2024, 2660, "system_seed"),
        makeAnnualReturn(msciId, 2025, 677, "system_seed"),
        // Álfa solo tiene 2023 y 2025 (hueco N/D en 2024)
        makeAnnualReturn(alfaId, 2023, 1000, "manual"),
        makeAnnualReturn(alfaId, 2025, 2000, "manual"),
        // Zeta tiene 2024 y 2025
        makeAnnualReturn(zetaId, 2024, 0, "manual"),
        makeAnnualReturn(zetaId, 2025, -500, "manual"),
      ],
    });

    expect(result.years).toEqual([2022, 2023, 2024, 2025]);
    expect(result.availableMinYear).toBe(2022);
    expect(result.availableMaxYear).toBe(2025);
    expect(result.onlyCommonYears).toBe(false);
    expect(result.commonYearsCount).toBe(1); // Solo 2025 tiene dato en los 3

    expect(result.rows.map((r) => r.instrument.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Álfa ETF",
      "Zeta Fondo",
    ]);

    const msciRow = result.rows[0];
    expect(msciRow?.cellsByYear["2022"]).toEqual({
      year: 2022,
      returnBps: -1278,
      origin: "explicit",
      source: "system_seed",
    });
    expect(msciRow?.summary).toEqual({
      yearsWithData: 4,
      positiveYearsCount: 3,
      cagrBps: 897,
      bestYear: { year: 2024, returnBps: 2660 },
      worstYear: { year: 2022, returnBps: -1278 },
      positiveYearsRatio: 0.75,
    });

    const alfaRow = result.rows[1];
    expect(alfaRow?.cellsByYear["2022"]).toEqual({
      year: 2022,
      returnBps: null,
      origin: "missing",
      source: null,
    });
    expect(alfaRow?.cellsByYear["2024"]).toEqual({
      year: 2024,
      returnBps: null,
      origin: "missing",
      source: null,
    });
    expect(alfaRow?.base100ByYear).toEqual({
      "2022": null,
      "2023": 110,
      "2024": null,
      "2025": 120,
    });
    expect(alfaRow?.summary).toEqual({
      yearsWithData: 2,
      positiveYearsCount: 2,
      cagrBps: 1489,
      bestYear: { year: 2025, returnBps: 2000 },
      worstYear: { year: 2023, returnBps: 1000 },
      positiveYearsRatio: 1,
    });

    // Zeta tiene 0% en 2024 y -5% en 2025 -> 0 años estrictamente positivos
    const zetaRow = result.rows[2];
    expect(zetaRow?.summary.positiveYearsCount).toBe(0);
    expect(zetaRow?.summary.positiveYearsRatio).toBe(0);
    expect(zetaRow?.summary.bestYear).toEqual({ year: 2024, returnBps: 0 });
    expect(zetaRow?.summary.worstYear).toEqual({ year: 2025, returnBps: -500 });
  });

  it("respeta onlyCommonYears calculando summary únicamente en los años comunes a todos los instrumentos", () => {
    const result = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [msci, alfa],
      annualReturns: [
        makeAnnualReturn(msciId, 2022, -1000, "system_seed"),
        makeAnnualReturn(msciId, 2023, 2000, "system_seed"),
        makeAnnualReturn(msciId, 2024, 1000, "system_seed"),
        makeAnnualReturn(alfaId, 2023, 1000, "manual"),
        makeAnnualReturn(alfaId, 2024, 1000, "manual"),
      ],
      onlyCommonYears: true,
    });

    expect(result.years).toEqual([2022, 2023, 2024]);
    expect(result.onlyCommonYears).toBe(true);
    expect(result.commonYearsCount).toBe(2); // 2023 y 2024

    const msciRow = result.rows[0];
    // 2022 queda visible en cellsByYear, pero summary solo usa 2023 (+20%) y 2024 (+10%)
    expect(msciRow?.cellsByYear["2022"]?.returnBps).toBe(-1000);
    expect(msciRow?.summary).toEqual({
      yearsWithData: 2,
      positiveYearsCount: 2,
      cagrBps: 1489,
      bestYear: { year: 2023, returnBps: 2000 },
      worstYear: { year: 2024, returnBps: 1000 },
      positiveYearsRatio: 1,
    });
  });

  it("con onlyCommonYears=true y un instrumento sin años comunes devuelve métricas vacías en todas las filas", () => {
    const result = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [msci, alfa],
      annualReturns: [makeAnnualReturn(msciId, 2025, 677, "system_seed")],
      onlyCommonYears: true,
    });

    expect(result.commonYearsCount).toBe(0);
    for (const row of result.rows) {
      expect(row.summary).toEqual({
        yearsWithData: 0,
        positiveYearsCount: 0,
        cagrBps: null,
        bestYear: null,
        worstYear: null,
        positiveYearsRatio: null,
      });
    }
  });

  it("aplica filtros fromYear y toYear, preserva huecos intermedios como N/D y rechaza fromYear > toYear", () => {
    const filtered = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [msci],
      annualReturns: [
        makeAnnualReturn(msciId, 2020, 500, "system_seed"),
        // 2021, 2022 sin datos en ningún instrumento
        makeAnnualReturn(msciId, 2023, 1500, "system_seed"),
        makeAnnualReturn(msciId, 2025, 1000, "system_seed"),
      ],
      fromYear: 2021,
      toYear: 2025,
    });

    expect(filtered.availableMinYear).toBe(2020);
    expect(filtered.availableMaxYear).toBe(2025);
    expect(filtered.years).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(filtered.rows[0]?.cellsByYear["2022"]?.origin).toBe("missing");
    expect(filtered.rows[0]?.cellsByYear["2024"]?.origin).toBe("missing");
    expect(filtered.rows[0]?.base100ByYear).toEqual({
      "2021": null,
      "2022": null,
      "2023": 115,
      "2024": null,
      "2025": 110,
    });

    // Rango completamente fuera de datos disponibles
    const outOfRange = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [msci],
      annualReturns: [makeAnnualReturn(msciId, 2025, 677, "system_seed")],
      fromYear: 2026,
      toYear: 2028,
    });
    expect(outOfRange.years).toEqual([]);
    expect(outOfRange.commonYearsCount).toBe(0);
    expect(outOfRange.rows[0]?.summary.yearsWithData).toBe(0);

    // fromYear > toYear -> ValidationError
    expect(() =>
      InstrumentAnalyticsCalculator.buildComparison({
        instruments: [msci],
        annualReturns: [],
        fromYear: 2025,
        toYear: 2020,
      }),
    ).toThrow(ValidationError);
  });

  it("maneja ausencia total de datos, empates en bestYear/worstYear (año más reciente) y pérdida total -100%", () => {
    const empty = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [alfa],
      annualReturns: [],
    });
    expect(empty.years).toEqual([]);
    expect(empty.availableMinYear).toBeNull();
    expect(empty.availableMaxYear).toBeNull();
    expect(empty.commonYearsCount).toBe(0);
    expect(empty.rows[0]?.cellsByYear).toEqual({});
    expect(empty.rows[0]?.base100ByYear).toEqual({});
    expect(empty.rows[0]?.summary).toEqual({
      yearsWithData: 0,
      positiveYearsCount: 0,
      cagrBps: null,
      bestYear: null,
      worstYear: null,
      positiveYearsRatio: null,
    });

    const tiesAndTotalLoss = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [alfa],
      annualReturns: [
        makeAnnualReturn(alfaId, 2021, 1000, "manual"),
        makeAnnualReturn(alfaId, 2022, -10000, "manual"),
        makeAnnualReturn(alfaId, 2023, 1000, "manual"),
        makeAnnualReturn(alfaId, 2024, -10000, "manual"),
      ],
    });
    expect(tiesAndTotalLoss.rows[0]?.summary).toEqual({
      yearsWithData: 4,
      positiveYearsCount: 2,
      cagrBps: null,
      bestYear: { year: 2023, returnBps: 1000 },
      worstYear: { year: 2024, returnBps: -10000 },
      positiveYearsRatio: 0.5,
    });
  });

  it("aplica Regla 2B en buildComparison: anual explícito > compuesto 12 meses completos > N/D (incl. derivación Dic→Ene)", () => {
    // Álfa tiene 12 meses en 2024 (1% mensual -> compuesto 1268 bps) y anual explícito 2025 (+999 bps)
    // además de 12 meses en 2025 (que NO deben sobreescribir el anual explícito) y 2 meses parciales en 2026
    const monthlyReturns: InstrumentMonthlyReturn[] = [
      // Dic 2023 solo closePrice para derivar Ene 2024 desde precio contiguo (100 -> 101 => +100 bps)
      makeMonthlyReturn(alfaId, "2023-12", "100.00", null),
      makeMonthlyReturn(alfaId, "2024-01", "101.00", null),
      ...Array.from({ length: 11 }, (_, idx) => {
        const month = String(idx + 2).padStart(2, "0");
        return makeMonthlyReturn(alfaId, `2024-${month}`, null, 100);
      }),
      // 12 meses de 2025 a +200 bps c/u (compuesto sería +2682 bps, pero existe anual explícito 999 bps)
      ...Array.from({ length: 12 }, (_, idx) => {
        const month = String(idx + 1).padStart(2, "0");
        return makeMonthlyReturn(alfaId, `2025-${month}`, null, 200);
      }),
      // 2026 parcial (solo 2 meses -> no debe generar columna 2026 en comparativa anual)
      makeMonthlyReturn(alfaId, "2026-01", "210.00", 150),
      makeMonthlyReturn(alfaId, "2026-02", "215.00", 238),
    ];

    const result = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [msci, alfa],
      annualReturns: [
        makeAnnualReturn(msciId, 2024, 2660, "system_seed"),
        makeAnnualReturn(msciId, 2025, 677, "system_seed"),
        makeAnnualReturn(alfaId, 2025, 999, "manual"),
      ],
      monthlyReturns,
      onlyCommonYears: true,
    });

    expect(result.years).toEqual([2024, 2025]);
    expect(result.commonYearsCount).toBe(2);

    const alfaRow = result.rows[1];
    expect(alfaRow?.cellsByYear["2024"]).toEqual({
      year: 2024,
      returnBps: 1268,
      origin: "computed_monthly",
      source: null,
    });
    expect(alfaRow?.cellsByYear["2025"]).toEqual({
      year: 2025,
      returnBps: 999,
      origin: "explicit",
      source: "manual",
    });
    expect(alfaRow?.summary.yearsWithData).toBe(2);
    expect(alfaRow?.summary.bestYear).toEqual({ year: 2024, returnBps: 1268 });
    expect(alfaRow?.summary.worstYear).toEqual({ year: 2025, returnBps: 999 });
  });

  it("construye InstrumentDetailResponse con matriz Año×12m, derivación desde precio contiguo, Regla 2B y selección de año", () => {
    const monthlyReturns: InstrumentMonthlyReturn[] = [
      // 2023-12 solo closePrice (sin mes anterior -> effectiveReturnBps = null, closePrice visible)
      makeMonthlyReturn(alfaId, "2023-12", "100.000", null, "csv"),
      // 2024-01 solo closePrice -> deriva +100 bps desde 2023-12
      makeMonthlyReturn(alfaId, "2024-01", "101.000", null, "csv"),
      // 2024-02..12 stored +100 bps
      ...Array.from({ length: 11 }, (_, idx) => {
        const month = String(idx + 2).padStart(2, "0");
        return makeMonthlyReturn(alfaId, `2024-${month}`, null, 100, "csv");
      }),
      // 2025 parcial: solo 3 meses con dato y sin anual explícito
      makeMonthlyReturn(alfaId, "2025-01", "120.000", 150, "manual"),
      makeMonthlyReturn(alfaId, "2025-02", "126.000", null, "manual"), // deriva +500 bps desde 2025-01
      makeMonthlyReturn(alfaId, "2025-04", "130.000", null, "manual"), // falta 2025-03 -> N/D, closePrice conservado
    ];

    const detail = InstrumentAnalyticsCalculator.buildDetail({
      instrument: alfa,
      annualReturns: [makeAnnualReturn(alfaId, 2022, -1200, "manual")],
      monthlyReturns,
    });

    // Años ordenados descendentemente incluyendo parciales (2025, 2024, 2023, 2022)
    expect(detail.availableYears).toEqual([2025, 2024, 2023, 2022]);
    // Por defecto selecciona el año más reciente con datos mensuales (2025)
    expect(detail.selectedYear).toBe(2025);
    expect(detail.selectedYearSeries).toHaveLength(12);
    expect(detail.selectedYearSeries[0]).toEqual({
      month: 1,
      yearMonth: "2025-01",
      closePrice: "120.000",
      storedReturnBps: 150,
      effectiveReturnBps: 150,
      returnOrigin: "stored",
      source: "manual",
    });
    expect(detail.selectedYearSeries[1]).toEqual({
      month: 2,
      yearMonth: "2025-02",
      closePrice: "126.000",
      storedReturnBps: null,
      effectiveReturnBps: 500,
      returnOrigin: "derived_from_price",
      source: "manual",
    });
    expect(detail.selectedYearSeries[3]).toEqual({
      month: 4,
      yearMonth: "2025-04",
      closePrice: "130.000",
      storedReturnBps: null,
      effectiveReturnBps: null,
      returnOrigin: "missing",
      source: "manual",
    });

    const row2025 = detail.yearRows.find((r) => r.year === 2025);
    expect(row2025?.annualOrigin).toBe("missing");
    expect(row2025?.effectiveAnnualReturnBps).toBeNull();
    expect(row2025?.monthsWithReturnCount).toBe(2);

    const row2024 = detail.yearRows.find((r) => r.year === 2024);
    expect(row2024?.annualOrigin).toBe("computed_monthly");
    expect(row2024?.effectiveAnnualReturnBps).toBe(1268);
    expect(row2024?.monthsWithReturnCount).toBe(12);
    expect(row2024?.months[0]?.returnOrigin).toBe("derived_from_price");
    expect(row2024?.months[0]?.effectiveReturnBps).toBe(100);

    const row2023 = detail.yearRows.find((r) => r.year === 2023);
    expect(row2023?.months[11]).toEqual({
      month: 12,
      yearMonth: "2023-12",
      closePrice: "100.000",
      storedReturnBps: null,
      effectiveReturnBps: null,
      returnOrigin: "missing",
      source: "csv",
    });

    const row2022 = detail.yearRows.find((r) => r.year === 2022);
    expect(row2022?.annualOrigin).toBe("explicit");
    expect(row2022?.effectiveAnnualReturnBps).toBe(-1200);
    expect(row2022?.explicitAnnualSource).toBe("manual");
    expect(row2022?.monthsWithReturnCount).toBe(0);

    // Summary incluye 2022 (-1200 explícito) y 2024 (+1268 compuesto 12m)
    expect(detail.summary.yearsWithData).toBe(2);
    expect(detail.summary.positiveYearsCount).toBe(1);
    expect(detail.summary.bestYear).toEqual({ year: 2024, returnBps: 1268 });
    expect(detail.summary.worstYear).toEqual({ year: 2022, returnBps: -1200 });
    expect(detail.summary.positiveYearsRatio).toBe(0.5);

    // Seleccionar explícitamente 2024 en query
    const detail2024 = InstrumentAnalyticsCalculator.buildDetail({
      instrument: alfa,
      annualReturns: [makeAnnualReturn(alfaId, 2022, -1200, "manual")],
      monthlyReturns,
      selectedYear: 2024,
    });
    expect(detail2024.selectedYear).toBe(2024);
    expect(detail2024.selectedYearSeries[0]?.yearMonth).toBe("2024-01");
    expect(detail2024.selectedYearSeries[0]?.effectiveReturnBps).toBe(100);
  });

  it("funciona de forma genérica sobre WatchlistInstrumentDto y WatchlistAnnualReturn (interfaces estructurales puras)", () => {
    function makeWatchlistDto(
      overrides: Partial<WatchlistInstrumentDto> & {
        readonly id: string;
        readonly name: string;
      },
    ): WatchlistInstrumentDto {
      return {
        isin: null,
        ticker: null,
        yahooTicker: null,
        morningstarId: null,
        type: "fund",
        assetManager: null,
        category: null,
        aumMillions: null,
        aumCurrency: null,
        dividendYieldBps: null,
        terBps: null,
        benchmarkInstrumentId: null,
        benchmarkInstrumentName: null,
        benchmarkLabel: null,
        linkedVehicleId: null,
        inPortfolio: false,
        matchedVehicleId: null,
        matchedVehicleName: null,
        benchmarkKey: null,
        isBenchmark: false,
        description: null,
        notes: null,
        links: [],
        tags: [],
        annualYearsCount: 0,
        monthlyRecordsCount: 0,
        firstYear: null,
        lastYear: null,
        createdAt: NOW_ISO,
        updatedAt: NOW_ISO,
        ...overrides,
      };
    }

    const wlMsci = makeWatchlistDto({
      id: msciId,
      name: "MSCI World (EUR, Acumulación)",
      type: "index",
      benchmarkKey: "msci_world_eur",
      isBenchmark: true,
    });
    const wlZeta = makeWatchlistDto({
      id: zetaId,
      name: "Zeta Quality",
      type: "fund",
      terBps: 104,
      tags: ["Calidad"],
    });
    const wlAlfa = makeWatchlistDto({
      id: alfaId,
      name: "Álfa Indexado",
      type: "etf",
      terBps: 12,
      inPortfolio: true,
      tags: ["Global"],
    });

    const watchlistReturns: WatchlistAnnualReturn[] = [
      {
        id: "wl-msci-2022",
        userId: USER_ID,
        instrumentId: msciId,
        year: 2022,
        returnBps: -1278,
        source: "system_seed",
        updatedAt: NOW_ISO,
      },
      {
        id: "wl-msci-2023",
        userId: USER_ID,
        instrumentId: msciId,
        year: 2023,
        returnBps: 1960,
        source: "system_seed",
        updatedAt: NOW_ISO,
      },
      {
        id: "wl-msci-2024",
        userId: USER_ID,
        instrumentId: msciId,
        year: 2024,
        returnBps: 2660,
        source: "system_seed",
        updatedAt: NOW_ISO,
      },
      // Álfa tiene 2022 y 2024 (hueco N/D en 2023 sin interpolar)
      {
        id: "wl-alfa-2022",
        userId: USER_ID,
        instrumentId: alfaId,
        year: 2022,
        returnBps: -1000,
        source: "manual",
        updatedAt: NOW_ISO,
      },
      {
        id: "wl-alfa-2024",
        userId: USER_ID,
        instrumentId: alfaId,
        year: 2024,
        returnBps: 2000,
        source: "manual",
        updatedAt: NOW_ISO,
      },
      // Zeta solo tiene 2024
      {
        id: "wl-zeta-2024",
        userId: USER_ID,
        instrumentId: zetaId,
        year: 2024,
        returnBps: 1500,
        source: "manual",
        updatedAt: NOW_ISO,
      },
    ];

    // Compatibilidad estructural verificada en tiempo de compilación
    const firstAnnualReturn: WatchlistAnnualReturn = {
      id: "wl-msci-2022",
      userId: USER_ID,
      instrumentId: msciId,
      year: 2022,
      returnBps: -1278,
      source: "system_seed",
      updatedAt: NOW_ISO,
    };
    const checkInstrument: ComparableInstrumentLike = wlAlfa;
    const checkAnnual: AnnualReturnLike = firstAnnualReturn;
    const checkMonthly: MonthlyReturnLike = makeMonthlyReturn(
      alfaId,
      "2024-01",
      "100.00",
      100,
    );
    expect(checkInstrument.id).toBe(alfaId);
    expect(checkAnnual.year).toBe(2022);
    expect(checkMonthly.yearMonth).toBe("2024-01");

    const comparison = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [wlZeta, wlAlfa, wlMsci],
      annualReturns: watchlistReturns,
      onlyCommonYears: false,
    });

    expect(comparison.years).toEqual([2022, 2023, 2024]);
    expect(comparison.availableMinYear).toBe(2022);
    expect(comparison.availableMaxYear).toBe(2024);
    expect(comparison.commonYearsCount).toBe(1); // Solo 2024 común a los 3
    expect(comparison.rows.map((r) => r.instrument.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Álfa Indexado",
      "Zeta Quality",
    ]);

    const alfaRow = comparison.rows[1];
    expect(alfaRow?.instrument.terBps).toBe(12);
    expect(alfaRow?.instrument.inPortfolio).toBe(true);
    expect(alfaRow?.cellsByYear["2023"]).toEqual({
      year: 2023,
      returnBps: null,
      origin: "missing",
      source: null,
    });
    expect(alfaRow?.base100ByYear).toEqual({
      "2022": 90,
      "2023": null,
      "2024": 120,
    });
    expect(alfaRow?.summary).toEqual({
      yearsWithData: 2,
      positiveYearsCount: 1,
      cagrBps: 392,
      bestYear: { year: 2024, returnBps: 2000 },
      worstYear: { year: 2022, returnBps: -1000 },
      positiveYearsRatio: 0.5,
    });

    // Con onlyCommonYears=true solo cuenta 2024 en summary
    const commonOnly = InstrumentAnalyticsCalculator.buildComparison({
      instruments: [wlZeta, wlAlfa, wlMsci],
      annualReturns: watchlistReturns,
      onlyCommonYears: true,
    });
    expect(commonOnly.commonYearsCount).toBe(1);
    expect(commonOnly.rows[0]?.summary).toEqual({
      yearsWithData: 1,
      positiveYearsCount: 1,
      cagrBps: 2660,
      bestYear: { year: 2024, returnBps: 2660 },
      worstYear: { year: 2024, returnBps: 2660 },
      positiveYearsRatio: 1,
    });
  });
});
