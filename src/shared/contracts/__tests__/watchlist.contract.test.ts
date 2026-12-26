import { describe, expect, it } from "vitest";
import {
  WatchlistLinkProviderSchema,
  WatchlistPortfolioFilterSchema,
} from "@/shared/contracts/enums.contract";
import {
  CopyWatchlistToAnalysisInputSchema,
  CopyWatchlistToAnalysisResponseSchema,
  CreateWatchlistInstrumentInputSchema,
  ListWatchlistInstrumentsResponseSchema,
  SafeHttpsUrlSchema,
  TerBpsSchema,
  UpdateWatchlistInstrumentInputSchema,
  WatchlistComparisonQuerySchema,
  WatchlistComparisonResponseSchema,
  WatchlistDetailResponseSchema,
  WatchlistInstrumentDtoSchema,
  WatchlistLinkInputSchema,
  WatchlistTagInputSchema,
} from "@/shared/contracts/watchlist.contract";

describe("Contratos Zod de Watchlist (Spec 14 — S32)", () => {
  it("valida los enums cerrados de Watchlist", () => {
    expect(WatchlistLinkProviderSchema.options).toEqual([
      "morningstar",
      "finect",
      "justetf",
      "prospectus",
      "other",
    ]);
    expect(WatchlistPortfolioFilterSchema.options).toEqual([
      "all",
      "in_portfolio",
      "not_in_portfolio",
    ]);
  });

  it("valida TerBpsSchema estrictamente como entero en 0..10000", () => {
    expect(TerBpsSchema.parse(0)).toBe(0);
    expect(TerBpsSchema.parse(12)).toBe(12);
    expect(TerBpsSchema.parse(10000)).toBe(10000);

    expect(TerBpsSchema.safeParse(-1).success).toBe(false);
    expect(TerBpsSchema.safeParse(10001).success).toBe(false);
    expect(TerBpsSchema.safeParse(12.5).success).toBe(false);
    expect(TerBpsSchema.safeParse("12").success).toBe(false);
  });

  it("valida SafeHttpsUrlSchema permitiendo solo https:// seguro sin credenciales, espacios ni caracteres de control", () => {
    expect(
      SafeHttpsUrlSchema.parse(
        "  https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000XXXX  ",
      ),
    ).toBe(
      "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000XXXX",
    );
    expect(SafeHttpsUrlSchema.parse("https://www.justetf.com/es/etf-profile.html?isin=IE00B4L5Y983")).toBe(
      "https://www.justetf.com/es/etf-profile.html?isin=IE00B4L5Y983",
    );

    const invalidUrls = [
      "",
      "   ",
      "http://www.morningstar.es/es/funds/snapshot",
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "https://user:pass@example.com/path",
      "https://user@example.com/path",
      "https://example.com/path with spaces",
      "https://example.com/path\nnewline",
      "https://example.com/path\u0000null",
      "https://example.com/path\tTab",
      "https://",
      `https://example.com/${"a".repeat(500)}`,
    ];

    for (const url of invalidUrls) {
      expect(SafeHttpsUrlSchema.safeParse(url).success, `URL inválida aceptada: ${url}`).toBe(
        false,
      );
    }
  });

  it("valida WatchlistTagInputSchema y WatchlistLinkInputSchema", () => {
    expect(WatchlistTagInputSchema.parse("  Renta   Variable  Global ")).toBe(
      "Renta Variable Global",
    );
    expect(WatchlistTagInputSchema.safeParse("   ").success).toBe(false);
    expect(WatchlistTagInputSchema.safeParse("a".repeat(41)).success).toBe(
      false,
    );

    const link = WatchlistLinkInputSchema.parse({
      provider: "morningstar",
      label: "  Ficha Morningstar  ",
      url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F000001",
    });
    expect(link).toEqual({
      provider: "morningstar",
      label: "Ficha Morningstar",
      url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F000001",
    });
    expect(
      WatchlistLinkInputSchema.safeParse({
        provider: "other",
        label: "   ",
        url: "https://example.com",
      }).success,
    ).toBe(false);
  });

  it("normaliza CreateWatchlistInstrumentInputSchema y aplica topes de 10 enlaces y 15 etiquetas", () => {
    const parsed = CreateWatchlistInstrumentInputSchema.parse({
      name: "  Vanguard Global Stock Index  ",
      isin: "  ie00b03hd191  ",
      ticker: "  iwda.as ",
      morningstarId: "  f00000xxxx ",
      type: "fund",
      assetManager: "  Vanguard  ",
      terBps: 18,
      benchmarkLabel: "  MSCI World NR EUR  ",
      description: "  Fondo indexado global  ",
      notes: "   ",
      links: [
        {
          provider: "morningstar",
          label: "Morningstar",
          url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000XXXX",
        },
      ],
      tags: ["  Indexado  ", "Global   Core"],
    });

    expect(parsed).toEqual({
      name: "Vanguard Global Stock Index",
      isin: "IE00B03HD191",
      ticker: "IWDA.AS",
      morningstarId: "F00000XXXX",
      type: "fund",
      assetManager: "Vanguard",
      category: null,
      aumMillions: null,
      aumCurrency: null,
      dividendYieldBps: null,
      terBps: 18,
      benchmarkInstrumentId: null,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      description: "Fondo indexado global",
      notes: null,
      links: [
        {
          provider: "morningstar",
          label: "Morningstar",
          url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000XXXX",
        },
      ],
      tags: ["Indexado", "Global Core"],
    });

    const minimal = CreateWatchlistInstrumentInputSchema.parse({
      name: "Fondo Minimal",
      type: "fund",
    });
    expect(minimal.isin).toBeNull();
    expect(minimal.ticker).toBeNull();
    expect(minimal.morningstarId).toBeNull();
    expect(minimal.terBps).toBeNull();
    expect(minimal.links).toEqual([]);
    expect(minimal.tags).toEqual([]);

    // Tope 10 enlaces
    const tenLinks = Array.from({ length: 10 }, (_, idx) => ({
      provider: "other" as const,
      label: `Enlace ${idx + 1}`,
      url: `https://example.com/${idx + 1}`,
    }));
    expect(
      CreateWatchlistInstrumentInputSchema.safeParse({
        name: "Con 10 enlaces",
        type: "etf",
        links: tenLinks,
      }).success,
    ).toBe(true);
    expect(
      CreateWatchlistInstrumentInputSchema.safeParse({
        name: "Con 11 enlaces",
        type: "etf",
        links: [
          ...tenLinks,
          { provider: "other", label: "Extra", url: "https://example.com/11" },
        ],
      }).success,
    ).toBe(false);

    // Tope 15 etiquetas
    const fifteenTags = Array.from({ length: 15 }, (_, idx) => `Tag ${idx + 1}`);
    expect(
      CreateWatchlistInstrumentInputSchema.safeParse({
        name: "Con 15 tags",
        type: "etf",
        tags: fifteenTags,
      }).success,
    ).toBe(true);
    expect(
      CreateWatchlistInstrumentInputSchema.safeParse({
        name: "Con 16 tags",
        type: "etf",
        tags: [...fifteenTags, "Tag 16"],
      }).success,
    ).toBe(false);
  });

  it("valida UpdateWatchlistInstrumentInputSchema como PATCH parcial real sin sobrescribir campos omitidos", () => {
    expect(UpdateWatchlistInstrumentInputSchema.safeParse({}).success).toBe(
      false,
    );

    const partial = UpdateWatchlistInstrumentInputSchema.parse({
      notes: "  Nueva nota  ",
      isin: "  lu0996182563 ",
    });
    expect(partial.notes).toBe("Nueva nota");
    expect(partial.isin).toBe("LU0996182563");
    expect(partial.name).toBeUndefined();
    expect(partial.ticker).toBeUndefined();
    expect(partial.terBps).toBeUndefined();
    expect(partial.links).toBeUndefined();
    expect(partial.tags).toBeUndefined();

    const clearToNull = UpdateWatchlistInstrumentInputSchema.parse({
      isin: "   ",
      description: "",
      terBps: null,
      links: [],
      tags: [],
    });
    expect(clearToNull).toEqual({
      isin: null,
      description: null,
      terBps: null,
      links: [],
      tags: [],
    });
  });

  it("valida DTOs y query de comparador de Watchlist", () => {
    const dto = WatchlistInstrumentDtoSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      name: "MSCI World (EUR, Acumulación)",
      isin: null,
      ticker: "NDDUWI",
      yahooTicker: null,
      morningstarId: null,
      type: "index",
      assetManager: "MSCI",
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
      benchmarkKey: "msci_world_eur",
      isBenchmark: true,
      description: null,
      notes: null,
      links: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          provider: "morningstar",
          label: "Ficha",
          url: "https://www.morningstar.es/es/",
          sortOrder: 0,
        },
      ],
      tags: ["Global"],
      annualYearsCount: 25,
      monthlyRecordsCount: 0,
      firstYear: 2001,
      lastYear: 2025,
      createdAt: "2026-03-01T10:00:00.000Z",
      updatedAt: "2026-03-01T10:00:00.000Z",
    });

    expect(
      ListWatchlistInstrumentsResponseSchema.parse({ instruments: [dto] })
        .instruments,
    ).toHaveLength(1);

    expect(WatchlistComparisonQuerySchema.parse({})).toEqual({
      fromYear: undefined,
      toYear: undefined,
      onlyCommonYears: false,
      type: undefined,
      tag: undefined,
      portfolioFilter: "all",
    });
    expect(
      WatchlistComparisonQuerySchema.parse({
        fromYear: "2020",
        toYear: "2025",
        onlyCommonYears: "true",
        type: "fund",
        tag: "Global",
        portfolioFilter: "in_portfolio",
      }),
    ).toEqual({
      fromYear: 2020,
      toYear: 2025,
      onlyCommonYears: true,
      type: "fund",
      tag: "Global",
      portfolioFilter: "in_portfolio",
    });
    expect(
      WatchlistComparisonQuerySchema.safeParse({
        fromYear: "2025",
        toYear: "2020",
      }).success,
    ).toBe(false);

    const comparison = WatchlistComparisonResponseSchema.parse({
      years: [2025],
      availableMinYear: 2001,
      availableMaxYear: 2025,
      onlyCommonYears: false,
      commonYearsCount: 1,
      availableTags: ["Global"],
      rows: [
        {
          instrument: dto,
          cellsByYear: {
            "2025": {
              year: 2025,
              returnBps: 677,
              origin: "explicit",
              source: "system_seed",
            },
          },
          base100ByYear: { "2025": 106.77 },
          summary: {
            yearsWithData: 1,
            positiveYearsCount: 1,
            cagrBps: 677,
            bestYear: { year: 2025, returnBps: 677 },
            worstYear: { year: 2025, returnBps: 677 },
            positiveYearsRatio: 1,
          },
        },
      ],
    });
    expect(comparison.rows).toHaveLength(1);
  });

  it("valida WatchlistDetailResponseSchema, CopyWatchlistToAnalysisInputSchema y CopyWatchlistToAnalysisResponseSchema (Spec 15 — S35)", () => {
    const vehicleId = "33333333-3333-4333-8333-333333333333";
    const copyDefault = CopyWatchlistToAnalysisInputSchema.parse({
      targetVehicleId: vehicleId,
    });
    expect(copyDefault).toEqual({
      targetVehicleId: vehicleId,
      conflictPolicy: "overwrite_conflicts",
      linkVehicle: true,
    });

    const copyExplicit = CopyWatchlistToAnalysisInputSchema.parse({
      targetVehicleId: vehicleId,
      conflictPolicy: "replace_all",
      linkVehicle: false,
    });
    expect(copyExplicit).toEqual({
      targetVehicleId: vehicleId,
      conflictPolicy: "replace_all",
      linkVehicle: false,
    });

    expect(
      CopyWatchlistToAnalysisInputSchema.safeParse({
        targetVehicleId: "not-a-uuid",
      }).success,
    ).toBe(false);
    expect(
      CopyWatchlistToAnalysisInputSchema.safeParse({
        targetVehicleId: vehicleId,
        conflictPolicy: "invalid_policy",
      }).success,
    ).toBe(false);

    const copyResponse = CopyWatchlistToAnalysisResponseSchema.parse({
      analysisInstrumentId: "44444444-4444-4444-8444-444444444444",
      analysisInstrumentCreated: true,
      annualCopiedCount: 5,
      annualSkippedCount: 1,
      monthlyCopiedCount: 24,
      monthlySkippedCount: 2,
    });
    expect(copyResponse.analysisInstrumentCreated).toBe(true);
    expect(
      CopyWatchlistToAnalysisResponseSchema.safeParse({
        ...copyResponse,
        monthlyCopiedCount: -1,
      }).success,
    ).toBe(false);

    const months = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      yearMonth: `2025-${String(idx + 1).padStart(2, "0")}`,
      closePrice: idx === 0 ? "105.250" : null,
      storedReturnBps: idx === 0 ? 150 : null,
      effectiveReturnBps: idx === 0 ? 150 : null,
      returnOrigin: idx === 0 ? ("stored" as const) : ("missing" as const),
      source: idx === 0 ? ("csv" as const) : null,
    }));

    const detail = WatchlistDetailResponseSchema.parse({
      instrument: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Fondo Watchlist Mensual",
        isin: "IE00B03HD191",
        ticker: "IWDA",
        yahooTicker: "IWDA.AS",
        morningstarId: null,
        type: "fund",
        assetManager: "Vanguard",
        category: null,
        aumMillions: null,
        aumCurrency: null,
        dividendYieldBps: null,
        terBps: 18,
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
        tags: ["Global"],
        annualYearsCount: 1,
        monthlyRecordsCount: 1,
        firstYear: 2025,
        lastYear: 2025,
        createdAt: "2026-03-01T10:00:00.000Z",
        updatedAt: "2026-03-01T10:00:00.000Z",
      },
      availableYears: [2025],
      selectedYear: 2025,
      yearRows: [
        {
          year: 2025,
          months,
          explicitAnnualReturnBps: 677,
          explicitAnnualSource: "manual",
          effectiveAnnualReturnBps: 677,
          annualOrigin: "explicit",
          monthsWithReturnCount: 1,
        },
      ],
      selectedYearSeries: months,
      summary: {
        yearsWithData: 1,
        positiveYearsCount: 1,
        cagrBps: 677,
        bestYear: { year: 2025, returnBps: 677 },
        worstYear: { year: 2025, returnBps: 677 },
        positiveYearsRatio: 1,
      },
    });
    expect(detail.selectedYear).toBe(2025);
    expect(detail.yearRows[0]?.months).toHaveLength(12);
  });
});
