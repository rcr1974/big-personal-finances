import { describe, expect, it } from "vitest";
import type {
  AnalysisInstrumentDto,
  InstrumentComparisonRowDto,
} from "@/shared/contracts/instruments.contract";
import {
  assignInstrumentColors,
  buildAnnualCsvTemplate,
  buildMonthlyCsvTemplate,
  computePresetYearRange,
  formatBase100Value,
  formatFileSizeEs,
  formatIsoDateShortEs,
  formatMonthYearLabel,
  getAnnualOriginSubtitle,
  getInstrumentBadgeLabel,
  getInstrumentIdentifierText,
  getMonthlyReturnOriginLabel,
  getReturnSourceLabel,
  getReturnToneClass,
  matchesInstrumentSearch,
  MONTH_SHORT_LABELS,
  MONTHS_DESC_ORDER,
  parseYearInput,
  reconcileBarSelection,
  resolveInitialBarSelection,
} from "@/ui/components/domain/historical/historical-utils";

function makeInstrument(
  overrides: Partial<AnalysisInstrumentDto> & { id: string; name: string },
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
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeRow(instrument: AnalysisInstrumentDto): InstrumentComparisonRowDto {
  return {
    instrument,
    cellsByYear: {},
    base100ByYear: {},
    summary: {
      yearsWithData: 0,
      positiveYearsCount: 0,
      cagrBps: null,
      bestYear: null,
      worstYear: null,
      positiveYearsRatio: null,
    },
  };
}

describe("historical-utils", () => {
  it("asigna --color-series-1 siempre al benchmark y colores correlativos al resto", () => {
    const msci = makeRow(
      makeInstrument({
        id: "b1",
        name: "MSCI World (EUR, Acumulación)",
        type: "index",
        isBenchmark: true,
        benchmarkKey: "msci_world_eur",
      }),
    );
    const f1 = makeRow(makeInstrument({ id: "f1", name: "Fidelity" }));
    const f2 = makeRow(makeInstrument({ id: "f2", name: "Vanguard" }));

    const colorMap = assignInstrumentColors([f1, msci, f2]);
    expect(colorMap.get("b1")).toBe("var(--color-series-1)");
    expect(colorMap.get("f1")).toBe("var(--color-series-2)");
    expect(colorMap.get("f2")).toBe("var(--color-series-3)");
  });

  it("selecciona por defecto MSCI World primero y hasta 5 instrumentos para la gráfica de barras", () => {
    const rows = [
      makeRow(
        makeInstrument({
          id: "b1",
          name: "MSCI World",
          isBenchmark: true,
        }),
      ),
      makeRow(makeInstrument({ id: "i1", name: "A" })),
      makeRow(makeInstrument({ id: "i2", name: "B" })),
      makeRow(makeInstrument({ id: "i3", name: "C" })),
      makeRow(makeInstrument({ id: "i4", name: "D" })),
      makeRow(makeInstrument({ id: "i5", name: "E" })),
    ];

    expect(resolveInitialBarSelection(rows)).toEqual([
      "b1",
      "i1",
      "i2",
      "i3",
      "i4",
    ]);

    expect(reconcileBarSelection(["i2", "deleted"], rows, true)).toEqual([
      "i2",
    ]);
    expect(
      reconcileBarSelection(["b1", "i1"], rows.slice(0, 3), false),
    ).toEqual(["b1", "i1", "i2"]);
  });

  it("calcula el rango de años para los presets 5A, 10A y Todo anclados a availableMaxYear", () => {
    expect(computePresetYearRange("5y", 2001, 2025)).toEqual({
      fromYear: 2021,
      toYear: 2025,
    });
    expect(computePresetYearRange("10y", 2001, 2025)).toEqual({
      fromYear: 2016,
      toYear: 2025,
    });
    expect(computePresetYearRange("10y", 2020, 2025)).toEqual({
      fromYear: 2020,
      toYear: 2025,
    });
    expect(computePresetYearRange("all", 2001, 2025)).toEqual({
      fromYear: undefined,
      toYear: undefined,
    });
    expect(computePresetYearRange("10y", null, null)).toEqual({
      fromYear: undefined,
      toYear: undefined,
    });
  });

  it("filtra por nombre, ISIN, ticker o ID de Morningstar sin sensibilidad a mayúsculas ni tildes", () => {
    const analysisInst = makeInstrument({
      id: "i1",
      name: "Indexa Más Rentabilidad",
      isinOrTicker: "ES0148181003",
    });

    expect(matchesInstrumentSearch(analysisInst, "")).toBe(true);
    expect(matchesInstrumentSearch(analysisInst, "indexa mas")).toBe(true);
    expect(matchesInstrumentSearch(analysisInst, "es014818")).toBe(true);
    expect(matchesInstrumentSearch(analysisInst, "vanguard")).toBe(false);

    const watchlistInst = {
      name: "Fidelity MSCI World Index",
      isin: "IE00BYX5NX33",
      ticker: "FMWI",
      yahooTicker: "0P000185P2.F",
      morningstarId: "F00000X06T",
    };

    expect(matchesInstrumentSearch(watchlistInst, "fmwi")).toBe(true);
    expect(matchesInstrumentSearch(watchlistInst, "f00000x06t")).toBe(true);
    expect(matchesInstrumentSearch(watchlistInst, "IE00BYX5")).toBe(true);
    expect(matchesInstrumentSearch(watchlistInst, "0p000185p2")).toBe(true);
    expect(matchesInstrumentSearch(watchlistInst, "otro")).toBe(false);

    // En tablas debe priorizarse solo el ISIN (nunca exponer yahooTicker)
    expect(getInstrumentIdentifierText(watchlistInst)).toBe("IE00BYX5NX33");
    expect(
      getInstrumentIdentifierText({
        isin: null,
        ticker: "NDDUWI",
        yahooTicker: "^GSPC",
        morningstarId: null,
      }),
    ).toBe("NDDUWI");
    expect(
      getInstrumentIdentifierText({
        isin: null,
        ticker: null,
        yahooTicker: "VWCE.DE",
        morningstarId: null,
      }),
    ).toBeNull();
    expect(getInstrumentIdentifierText(analysisInst)).toBe("ES0148181003");
  });

  it("formatea Base 100, badges, orígenes y clases de tono semántico", () => {
    expect(formatBase100Value(null)).toBe("N/D");
    expect(formatBase100Value(100)).toBe("100,00");
    expect(formatBase100Value(142.856)).toBe("142,86");
    expect(formatBase100Value(1234.5)).toBe("1.234,50");

    expect(
      getInstrumentBadgeLabel(
        makeInstrument({
          id: "b",
          name: "MSCI",
          type: "index",
          isBenchmark: true,
        }),
      ),
    ).toBe("Referencia");
    expect(
      getInstrumentBadgeLabel(
        makeInstrument({ id: "p", name: "Indexa", type: "pension_plan" }),
      ),
    ).toBe("Plan de pensiones");
    expect(
      getInstrumentBadgeLabel(
        makeInstrument({ id: "c", name: "Cartera Indexa", type: "fund_portfolio" }),
      ),
    ).toBe("Cartera");

    expect(getReturnSourceLabel("manual")).toBe("Manual");
    expect(getReturnSourceLabel("system_seed")).toBe("Referencia del sistema");
    expect(getReturnSourceLabel("csv")).toBe("CSV");
    expect(getReturnSourceLabel("yahoo_finance")).toBe("Yahoo Finance");
    expect(getReturnSourceLabel(null)).toBe("Sin dato");

    expect(formatIsoDateShortEs("2026-01-23")).toBe("23 ene 2026");
    expect(formatIsoDateShortEs("2025-12-30")).toBe("30 dic 2025");
    expect(formatIsoDateShortEs(null)).toBe("—");

    expect(getReturnToneClass(100)).toBe("text-positive-text");
    expect(getReturnToneClass(-100)).toBe("text-negative");
    expect(getReturnToneClass(0)).toBe("text-ink-primary");
    expect(getReturnToneClass(null)).toBe("text-ink-muted");
  });

  it("parsea años válidos de 4 dígitos entre 1900 y 2100 con parseYearInput", () => {
    expect(parseYearInput("1900")).toBe(1900);
    expect(parseYearInput(" 2025 ")).toBe(2025);
    expect(parseYearInput("2100")).toBe(2100);
    expect(parseYearInput("1899")).toBeNull();
    expect(parseYearInput("2101")).toBeNull();
    expect(parseYearInput("202")).toBeNull();
    expect(parseYearInput("abcd")).toBeNull();
    expect(parseYearInput("")).toBeNull();
  });

  it("expone etiquetas mensuales, orden Dic → Ene, formato de periodo medio y tamaño de archivo", () => {
    expect(MONTH_SHORT_LABELS).toEqual([
      "Ene",
      "Feb",
      "Mar",
      "Abr",
      "May",
      "Jun",
      "Jul",
      "Ago",
      "Sep",
      "Oct",
      "Nov",
      "Dic",
    ]);
    expect(MONTHS_DESC_ORDER).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(formatMonthYearLabel("2026-12")).toBe("Dic 2026");
    expect(formatMonthYearLabel("2025-01")).toBe("Ene 2025");
    expect(formatMonthYearLabel("2025")).toBe("2025");

    expect(formatFileSizeEs(512)).toBe("512 B");
    expect(formatFileSizeEs(18_842)).toBe("18,4 KB");
    expect(formatFileSizeEs(1_572_864)).toBe("1,5 MB");
  });

  it("resuelve subtítulos de origen anual, etiquetas de origen mensual y plantillas CSV", () => {
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "computed_monthly",
        explicitAnnualSource: null,
        monthsWithReturnCount: 12,
      }),
    ).toBe("Compuesto 12m");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "explicit",
        explicitAnnualSource: "manual",
        monthsWithReturnCount: 12,
      }),
    ).toBe("Explícito");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "explicit",
        explicitAnnualSource: "manual",
        monthsWithReturnCount: 0,
      }),
    ).toBe("Manual");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "explicit",
        explicitAnnualSource: "csv",
        monthsWithReturnCount: 0,
      }),
    ).toBe("CSV");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "missing",
        explicitAnnualSource: null,
        monthsWithReturnCount: 10,
      }),
    ).toBe("10/12 m");
    expect(
      getAnnualOriginSubtitle({
        annualOrigin: "missing",
        explicitAnnualSource: null,
        monthsWithReturnCount: 0,
      }),
    ).toBe("Sin datos");

    expect(
      getMonthlyReturnOriginLabel({ returnOrigin: "stored", source: "csv" }),
    ).toBe("CSV");
    expect(
      getMonthlyReturnOriginLabel({
        returnOrigin: "derived_from_price",
        source: "csv",
      }),
    ).toBe("Derivado de precio (CSV)");
    expect(
      getMonthlyReturnOriginLabel({
        returnOrigin: "missing",
        source: null,
      }),
    ).toBe("Sin dato");

    const monthly = buildMonthlyCsvTemplate();
    expect(monthly).toContain(
      'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
    );
    expect(monthly).toContain("Dic 2026");

    const annual = buildAnnualCsvTemplate();
    expect(annual).toContain("Año,% var.");
    expect(annual).toContain("2025");
  });
});
