import type { MonthlyCellDto } from "@/shared/contracts/instruments.contract";
import type { WatchlistDetailResponseDto } from "@/shared/contracts/watchlist.contract";

export const WATCHLIST_DETAIL_INSTRUMENT_ID =
  "22222222-2222-4222-8222-222222222222";
export const WATCHLIST_DETAIL_BENCHMARK_ID =
  "11111111-1111-4111-8111-111111111111";
export const WATCHLIST_DETAIL_VEHICLE_ID =
  "33333333-3333-4333-8333-333333333333";

function makeMonths(
  year: number,
  values: Record<number, { price: string | null; bps: number | null }>,
): MonthlyCellDto[] {
  return Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const item = values[month];
    const price = item?.price ?? null;
    const bps = item?.bps ?? null;
    return {
      month,
      yearMonth: `${year}-${String(month).padStart(2, "0")}`,
      closePrice: price,
      storedReturnBps: bps,
      effectiveReturnBps: bps,
      returnOrigin: bps !== null ? "stored" : "missing",
      source: price !== null || bps !== null ? "csv" : null,
    };
  });
}

export function createWatchlistDetailResponse(
  selectedYear = 2026,
  overrides?: Partial<WatchlistDetailResponseDto["instrument"]>,
): WatchlistDetailResponseDto {
  const months2026 = makeMonths(2026, {
    1: { price: "213.629", bps: 190 },
    12: { price: "217.572", bps: -215 },
  });
  const months2025 = makeMonths(
    2025,
    Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [
        i + 1,
        { price: `${200 + i}.000`, bps: 55 },
      ]),
    ),
  );

  return {
    instrument: {
      id: WATCHLIST_DETAIL_INSTRUMENT_ID,
      name: "Fidelity MSCI World Index Fund",
      isin: "IE00BYX5NX33",
      ticker: "FMWI",
      yahooTicker: null,
      morningstarId: "F00000X06T",
      type: "fund",
      assetManager: "Fidelity International",
      category: null,
      aumMillions: null,
      aumCurrency: null,
      dividendYieldBps: null,
      terBps: 12,
      benchmarkInstrumentId: WATCHLIST_DETAIL_BENCHMARK_ID,
      benchmarkInstrumentName: "MSCI World (EUR, Acumulación)",
      benchmarkLabel: null,
      linkedVehicleId: WATCHLIST_DETAIL_VEHICLE_ID,
      inPortfolio: true,
      matchedVehicleId: WATCHLIST_DETAIL_VEHICLE_ID,
      matchedVehicleName: "Vanguard Global Stock Index",
      benchmarkKey: null,
      isBenchmark: false,
      description: "Fondo indexado de réplica física global.",
      notes: "Menor comisión para posición core.",
      links: [
        {
          id: "55555555-5555-4555-8555-555555555555",
          provider: "morningstar",
          label: "Morningstar",
          url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000X06T",
          sortOrder: 0,
        },
      ],
      tags: ["RV Global", "Core"],
      annualYearsCount: 2,
      monthlyRecordsCount: 14,
      firstYear: 2025,
      lastYear: 2026,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      ...overrides,
    },
    availableYears: [2026, 2025],
    selectedYear,
    yearRows: [
      {
        year: 2026,
        months: months2026,
        explicitAnnualReturnBps: null,
        explicitAnnualSource: null,
        effectiveAnnualReturnBps: null,
        annualOrigin: "missing",
        monthsWithReturnCount: 2,
      },
      {
        year: 2025,
        months: months2025,
        explicitAnnualReturnBps: null,
        explicitAnnualSource: null,
        effectiveAnnualReturnBps: 662,
        annualOrigin: "computed_monthly",
        monthsWithReturnCount: 12,
      },
    ],
    selectedYearSeries: selectedYear === 2025 ? months2025 : months2026,
    summary: {
      yearsWithData: 1,
      positiveYearsCount: 1,
      cagrBps: 662,
      bestYear: { year: 2025, returnBps: 662 },
      worstYear: { year: 2025, returnBps: 662 },
      positiveYearsRatio: 1,
    },
  };
}

export function createWatchlistProfilePreviewFixture() {
  return {
    yahooTicker: "VWCE.DE",
    shortName: "Fidelity MSCI World Index Fund",
    currency: "EUR",
    availableCount: 2,
    totalCount: 6,
    fields: [
      {
        key: "assetManager",
        label: "Gestora",
        currentDisplay: "Fidelity International",
        yahooDisplay: "Fidelity",
        status: "conflict",
        selectable: true,
        defaultSelected: false,
      },
      {
        key: "category",
        label: "Categoría",
        currentDisplay: null,
        yahooDisplay: "RV Global Cap. Grande Blend",
        status: "new",
        selectable: true,
        defaultSelected: true,
      },
      {
        key: "terBps",
        label: "TER anual",
        currentDisplay: "0,12%",
        yahooDisplay: "0,12%",
        status: "unchanged",
        selectable: false,
        defaultSelected: false,
      },
      {
        key: "aum",
        label: "Patrimonio (AUM)",
        currentDisplay: null,
        yahooDisplay: "29.450 M€",
        status: "new",
        selectable: true,
        defaultSelected: true,
      },
      {
        key: "dividendYieldBps",
        label: "Rentabilidad por dividendo",
        currentDisplay: null,
        yahooDisplay: null,
        status: "unavailable",
        selectable: false,
        defaultSelected: false,
      },
      {
        key: "description",
        label: "Descripción",
        currentDisplay: "Fondo indexado de réplica física global.",
        yahooDisplay: null,
        status: "unavailable",
        selectable: false,
        defaultSelected: false,
      },
    ],
    proposedPatch: {
      assetManager: "Fidelity",
      category: "RV Global Cap. Grande Blend",
      terBps: 12,
      aumMillions: 29450,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      description: null,
    },
  };
}
