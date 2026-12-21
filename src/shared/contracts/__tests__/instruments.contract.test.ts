import { describe, expect, it } from "vitest";
import {
  AnnualReturnOriginSchema,
  InstrumentTypeSchema,
  ReturnSourceSchema,
} from "@/shared/contracts/enums.contract";
import {
  AnalysisInstrumentDtoSchema,
  AnalysisYearSchema,
  ComparisonQuerySchema,
  CreateAnalysisInstrumentInputSchema,
  InstrumentAnnualCellSchema,
  InstrumentComparisonResponseSchema,
  InstrumentComparisonRowSchema,
  InstrumentComparisonSummarySchema,
  ListAnalysisInstrumentsResponseSchema,
  ReturnBpsSchema,
  UpdateAnalysisInstrumentInputSchema,
  UpsertAnnualReturnsByYearInputSchema,
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsInputSchema,
  UpsertAnnualReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";

describe("Contratos Zod de análisis de instrumentos (S26)", () => {
  it("valida los enums cerrados de Spec 12", () => {
    expect(InstrumentTypeSchema.options).toEqual([
      "fund",
      "etf",
      "stock",
      "pension_plan",
      "index",
    ]);
    expect(ReturnSourceSchema.options).toEqual([
      "manual",
      "csv",
      "system_seed",
    ]);
    expect(AnnualReturnOriginSchema.options).toEqual([
      "explicit",
      "computed_monthly",
      "missing",
    ]);
  });

  it("valida rangos exactos de AnalysisYearSchema y ReturnBpsSchema", () => {
    expect(AnalysisYearSchema.parse(1900)).toBe(1900);
    expect(AnalysisYearSchema.parse(2025)).toBe(2025);
    expect(AnalysisYearSchema.parse(2100)).toBe(2100);
    expect(AnalysisYearSchema.safeParse(1899).success).toBe(false);
    expect(AnalysisYearSchema.safeParse(2101).success).toBe(false);
    expect(AnalysisYearSchema.safeParse(2025.5).success).toBe(false);

    expect(ReturnBpsSchema.parse(-10000)).toBe(-10000);
    expect(ReturnBpsSchema.parse(0)).toBe(0);
    expect(ReturnBpsSchema.parse(1000000)).toBe(1000000);
    expect(ReturnBpsSchema.safeParse(-10001).success).toBe(false);
    expect(ReturnBpsSchema.safeParse(1000001).success).toBe(false);
    expect(ReturnBpsSchema.safeParse(12.34).success).toBe(false);
  });

  it("normaliza CreateAnalysisInstrumentInputSchema y conserva mayúsculas/minúsculas de isinOrTicker", () => {
    const parsed = CreateAnalysisInstrumentInputSchema.parse({
      name: "  Vanguard Global Stock  ",
      isinOrTicker: "  IE00B03HCZ61 · Acc EUR  ",
      type: "fund",
      notes: "   ",
    });

    expect(parsed).toEqual({
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HCZ61 · Acc EUR",
      type: "fund",
      linkedVehicleId: null,
      notes: null,
    });

    const minimal = CreateAnalysisInstrumentInputSchema.parse({
      name: "Fondo Test",
      type: "etf",
    });
    expect(minimal.isinOrTicker).toBeNull();
    expect(minimal.linkedVehicleId).toBeNull();
    expect(minimal.notes).toBeNull();

    expect(
      CreateAnalysisInstrumentInputSchema.safeParse({
        name: "   ",
        type: "fund",
      }).success,
    ).toBe(false);
  });

  it("valida UpdateAnalysisInstrumentInputSchema rechazando payload vacío y normalizando strings vacíos a null", () => {
    expect(UpdateAnalysisInstrumentInputSchema.safeParse({}).success).toBe(
      false,
    );

    const parsed = UpdateAnalysisInstrumentInputSchema.parse({
      isinOrTicker: "   ",
      notes: "Nota actualizada",
      linkedVehicleId: null,
    });
    expect(parsed).toEqual({
      isinOrTicker: null,
      notes: "Nota actualizada",
      linkedVehicleId: null,
    });
  });

  it("valida AnalysisInstrumentDtoSchema y ListAnalysisInstrumentsResponseSchema", () => {
    const dto = AnalysisInstrumentDtoSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      name: "MSCI World (EUR, Acumulación)",
      isinOrTicker: "NDDUWI · Índice neto EUR",
      type: "index",
      linkedVehicleId: null,
      linkedVehicleName: null,
      benchmarkKey: "msci_world_eur",
      isBenchmark: true,
      notes: null,
      annualYearsCount: 25,
      monthlyRecordsCount: 0,
      firstYear: 2001,
      lastYear: 2025,
      createdAt: "2026-03-01T10:00:00.000Z",
      updatedAt: "2026-03-01T10:00:00.000Z",
    });

    const list = ListAnalysisInstrumentsResponseSchema.parse({
      instruments: [dto],
    });
    expect(list.instruments).toHaveLength(1);
  });
});

describe("Contratos Zod de rentabilidades anuales y comparador (S27)", () => {
  it("valida UpsertAnnualReturnsInputSchema con entries/deletions, defaults y rechazo de payload vacío", () => {
    expect(UpsertAnnualReturnsInputSchema.safeParse({}).success).toBe(false);
    expect(
      UpsertAnnualReturnsInputSchema.safeParse({ entries: [], deletions: [] })
        .success,
    ).toBe(false);

    const onlyEntries = UpsertAnnualReturnsInputSchema.parse({
      entries: [{ year: 2025, returnBps: 677 }],
    });
    expect(onlyEntries).toEqual({
      entries: [{ year: 2025, returnBps: 677 }],
      deletions: [],
    });

    const onlyDeletions = UpsertAnnualReturnsInputSchema.parse({
      deletions: [2024],
    });
    expect(onlyDeletions).toEqual({
      entries: [],
      deletions: [2024],
    });

    const combined = UpsertAnnualReturnsInputSchema.parse({
      entries: [{ year: 2025, returnBps: -1278 }],
      deletions: [2023],
    });
    expect(combined.entries).toHaveLength(1);
    expect(combined.deletions).toEqual([2023]);

    expect(
      UpsertAnnualReturnsResponseSchema.parse({
        instrumentId: "11111111-1111-4111-8111-111111111111",
        upsertedCount: 2,
        deletedCount: 1,
      }),
    ).toEqual({
      instrumentId: "11111111-1111-4111-8111-111111111111",
      upsertedCount: 2,
      deletedCount: 1,
    });
  });

  it("valida UpsertAnnualReturnsByYearInputSchema y su respuesta", () => {
    expect(
      UpsertAnnualReturnsByYearInputSchema.safeParse({
        year: 2026,
        entries: [],
      }).success,
    ).toBe(false);

    const parsed = UpsertAnnualReturnsByYearInputSchema.parse({
      year: 2026,
      entries: [
        {
          instrumentId: "11111111-1111-4111-8111-111111111111",
          returnBps: 1125,
        },
        {
          instrumentId: "22222222-2222-4222-8222-222222222222",
          returnBps: -450,
        },
      ],
    });
    expect(parsed.year).toBe(2026);
    expect(parsed.entries).toHaveLength(2);

    expect(
      UpsertAnnualReturnsByYearInputSchema.safeParse({
        year: 2026,
        entries: [{ instrumentId: "not-a-uuid", returnBps: 100 }],
      }).success,
    ).toBe(false);

    expect(
      UpsertAnnualReturnsByYearResponseSchema.parse({
        year: 2026,
        upsertedCount: 2,
      }),
    ).toEqual({
      year: 2026,
      upsertedCount: 2,
    });
  });

  it("valida ComparisonQuerySchema con coerción de años, rango válido y onlyCommonYears", () => {
    expect(ComparisonQuerySchema.parse({})).toEqual({
      fromYear: undefined,
      toYear: undefined,
      onlyCommonYears: false,
    });

    expect(
      ComparisonQuerySchema.parse({
        fromYear: "2016",
        toYear: "2025",
        onlyCommonYears: "true",
      }),
    ).toEqual({
      fromYear: 2016,
      toYear: 2025,
      onlyCommonYears: true,
    });

    expect(
      ComparisonQuerySchema.parse({
        onlyCommonYears: "false",
      }).onlyCommonYears,
    ).toBe(false);

    expect(
      ComparisonQuerySchema.safeParse({
        fromYear: "2025",
        toYear: "2020",
      }).success,
    ).toBe(false);

    expect(
      ComparisonQuerySchema.safeParse({
        fromYear: "abc",
      }).success,
    ).toBe(false);

    expect(
      ComparisonQuerySchema.safeParse({
        onlyCommonYears: "yes",
      }).success,
    ).toBe(false);
  });

  it("valida InstrumentAnnualCellSchema, InstrumentComparisonSummarySchema, Row y Response", () => {
    const cellExplicit = InstrumentAnnualCellSchema.parse({
      year: 2025,
      returnBps: 677,
      origin: "explicit",
      source: "system_seed",
    });
    const cellMissing = InstrumentAnnualCellSchema.parse({
      year: 2024,
      returnBps: null,
      origin: "missing",
      source: null,
    });
    expect(cellExplicit.origin).toBe("explicit");
    expect(cellMissing.returnBps).toBeNull();

    const summary = InstrumentComparisonSummarySchema.parse({
      yearsWithData: 2,
      cagrBps: 1185,
      bestYear: { year: 2024, returnBps: 2660 },
      worstYear: { year: 2025, returnBps: 677 },
      positiveYearsRatio: 1,
    });
    expect(summary.yearsWithData).toBe(2);

    const row = InstrumentComparisonRowSchema.parse({
      instrument: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "MSCI World (EUR, Acumulación)",
        isinOrTicker: "NDDUWI · Índice neto EUR",
        type: "index",
        linkedVehicleId: null,
        linkedVehicleName: null,
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
        notes: null,
        annualYearsCount: 25,
        monthlyRecordsCount: 0,
        firstYear: 2001,
        lastYear: 2025,
        createdAt: "2026-03-01T10:00:00.000Z",
        updatedAt: "2026-03-01T10:00:00.000Z",
      },
      cellsByYear: {
        "2024": cellMissing,
        "2025": cellExplicit,
      },
      base100ByYear: {
        "2024": null,
        "2025": 106.77,
      },
      summary,
    });

    const response = InstrumentComparisonResponseSchema.parse({
      years: [2024, 2025],
      availableMinYear: 2001,
      availableMaxYear: 2025,
      onlyCommonYears: false,
      commonYearsCount: 1,
      rows: [row],
    });
    expect(response.years).toEqual([2024, 2025]);
    expect(response.rows).toHaveLength(1);
  });
});
