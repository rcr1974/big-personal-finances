import { describe, expect, it } from "vitest";
import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { ValidationError } from "@/domain/errors/DomainError";
import { InstrumentAnalyticsCalculator } from "@/domain/services/InstrumentAnalyticsCalculator";
import type { AnalysisInstrumentDto } from "@/shared/contracts/instruments.contract";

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
      cagrBps: 1489,
      bestYear: { year: 2025, returnBps: 2000 },
      worstYear: { year: 2023, returnBps: 1000 },
      positiveYearsRatio: 1,
    });

    // Zeta tiene 0% en 2024 y -5% en 2025 -> 0 años estrictamente positivos
    const zetaRow = result.rows[2];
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
      cagrBps: null,
      bestYear: { year: 2023, returnBps: 1000 },
      worstYear: { year: 2024, returnBps: -10000 },
      positiveYearsRatio: 0.5,
    });
  });
});
