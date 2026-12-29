import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MonthlyCellDto } from "@/shared/contracts/instruments.contract";
import type { WatchlistDetailResponseDto } from "@/shared/contracts/watchlist.contract";
import { WatchlistDetailPage } from "@/ui/features/watchlist/WatchlistDetailPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const INSTRUMENT_ID = "22222222-2222-4222-8222-222222222222";
const BENCHMARK_ID = "11111111-1111-4111-8111-111111111111";
const VEHICLE_ID = "33333333-3333-4333-8333-333333333333";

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

function createDetailResponse(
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
      id: INSTRUMENT_ID,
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
      benchmarkInstrumentId: BENCHMARK_ID,
      benchmarkInstrumentName: "MSCI World (EUR, Acumulación)",
      benchmarkLabel: null,
      linkedVehicleId: VEHICLE_ID,
      inPortfolio: true,
      matchedVehicleId: VEHICLE_ID,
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

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderWatchlistDetail(initialPath = `/watchlist/${INSTRUMENT_ID}`) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/watchlist/:id" element={<WatchlistDetailPage />} />
          <Route path="/watchlist" element={<div>Lista Watchlist</div>} />
          <Route path="/portfolio/:id" element={<div>Detalle Cartera</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WatchlistDetailPage (/watchlist/:id)", () => {
  it("renderiza breadcrumb, cabecera con badge En cartera, dossier con enlace seguro, 4 KPIs (sin Máximo Drawdown), Gráfica 7, matriz y abre modales/drawers", async () => {
    const user = userEvent.setup();
    const detail = createDetailResponse();

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === `/api/watchlist/${INSTRUMENT_ID}/detail`) {
        const yearParam = url.searchParams.get("year");
        const selectedYear = yearParam !== null ? Number(yearParam) : 2026;
        return createJsonResponse(createDetailResponse(selectedYear));
      }
      if (url.pathname === "/api/watchlist") {
        return createJsonResponse({ instruments: [detail.instrument] });
      }
      if (url.pathname === "/api/watchlist/comparison") {
        return createJsonResponse({
          years: [2025],
          availableMinYear: 2025,
          availableMaxYear: 2025,
          onlyCommonYears: false,
          commonYearsCount: 1,
          availableTags: ["Core", "RV Global"],
          rows: [],
        });
      }
      if (url.pathname === "/api/vehicles") {
        return createJsonResponse({
          vehicles: [
            {
              id: VEHICLE_ID,
              name: "Vanguard Global Stock Index",
              isinOrTicker: "IE00BYX5NX33",
              type: "fund",
              institution: "MyInvestor",
              initialValueCents: 500_000,
              currentValueCents: 550_000,
              startMonth: "2025-01",
              infoUnits: null,
              infoUnitPriceCents: null,
              infoUpdatedAt: null,
              hasHistory: false,
              archivedAt: null,
              createdAt: "2025-01-01T00:00:00.000Z",
              updatedAt: "2025-01-01T00:00:00.000Z",
            },
          ],
          totalActiveValueCents: 550_000,
          availableInstitutions: ["MyInvestor"],
        });
      }
      return createJsonResponse(
        { code: "NOT_FOUND", message: "No encontrado" },
        404,
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistDetail();

    expect(
      await screen.findByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
        level: 1,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /Volver a Watchlist/i }),
    ).toHaveAttribute("href", "/watchlist");
    expect(screen.getByText("En cartera")).toBeInTheDocument();
    expect(screen.getByText("Fondo")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Completar desde Yahoo/i }),
    ).toBeDisabled();

    // Dossier completo
    expect(screen.getByText("IE00BYX5NX33")).toBeInTheDocument();
    expect(screen.getByText("F00000X06T")).toBeInTheDocument();
    expect(screen.getByText("0,12%")).toBeInTheDocument();
    const extLink = screen.getByRole("link", { name: /Morningstar/i });
    expect(extLink).toHaveAttribute("target", "_blank");
    expect(extLink).toHaveAttribute("rel", "noopener noreferrer");

    // 4 KPIs exactos de Spec 13 y SIN Máximo Drawdown
    expect(screen.getByText("CAGR (años con datos)")).toBeInTheDocument();
    expect(screen.getByText("Mejor año")).toBeInTheDocument();
    expect(screen.getByText("Peor año")).toBeInTheDocument();
    expect(screen.getByText("Años positivos")).toBeInTheDocument();
    expect(screen.queryByText(/Drawdown/i)).not.toBeInTheDocument();

    // Gráfica 7 + Matriz mensual
    expect(screen.getByText("Detalle mensual · 2026")).toBeInTheDocument();
    expect(screen.getByText("Matriz mensual por año")).toBeInTheDocument();
    expect(screen.getByText("Compuesto 12m")).toBeInTheDocument();

    // Navegar a año anterior
    await user.click(screen.getByRole("button", { name: "Año anterior" }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some((u) =>
          u.includes(`/api/watchlist/${INSTRUMENT_ID}/detail?year=2025`),
        ),
      ).toBe(true);
    });

    // Abrir modal Copiar a Análisis
    await user.click(
      screen.getByRole("button", { name: /Copiar a Análisis/i }),
    );
    expect(
      await screen.findByText("Copiar histórico a Análisis"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    // Abrir drawer Editar históricos
    await user.click(
      screen.getByRole("button", { name: /Editar históricos/i }),
    );
    expect(
      await screen.findByText("Editar históricos manuales"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    // Abrir modal Importar CSV
    await user.click(screen.getByRole("button", { name: /Importar CSV/i }));
    expect(
      await screen.findByText("Importar históricos desde CSV"),
    ).toBeInTheDocument();
  });

  it("oculta el botón Copiar a Análisis cuando el instrumento es un índice/benchmark", async () => {
    const fetchMock = vi.fn(async () =>
      createJsonResponse(
        createDetailResponse(2026, {
          name: "MSCI World (EUR, Acumulación)",
          type: "index",
          isBenchmark: true,
          benchmarkKey: "msci_world_eur",
          inPortfolio: false,
          matchedVehicleId: null,
          matchedVehicleName: null,
          linkedVehicleId: null,
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistDetail();

    expect(
      await screen.findByRole("heading", {
        name: "MSCI World (EUR, Acumulación)",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Copiar a Análisis/i }),
    ).not.toBeInTheDocument();
  });

  it("muestra estado 404 cuando el instrumento no existe y error de API con Reintentar", async () => {
    const user = userEvent.setup();
    let mode: "404" | "500" | "ok" = "404";

    const fetchMock = vi.fn(async () => {
      if (mode === "404") {
        return createJsonResponse(
          { code: "NOT_FOUND", message: "No encontrado en Watchlist." },
          404,
        );
      }
      if (mode === "500") {
        return createJsonResponse(
          { code: "INTERNAL_ERROR", message: "Error temporal en Watchlist." },
          500,
        );
      }
      return createJsonResponse(createDetailResponse());
    });
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = renderWatchlistDetail();

    expect(
      await screen.findByText("Instrumento no encontrado"),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /Volver a Watchlist/i }).length,
    ).toBeGreaterThanOrEqual(1);

    unmount();
    mode = "500";
    renderWatchlistDetail();

    expect(
      await screen.findByText("Error temporal en Watchlist."),
    ).toBeInTheDocument();

    mode = "ok";
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
        level: 1,
      }),
    ).toBeInTheDocument();
  });

  it("muestra estado Loading (skeletons) y estado Empty con N/D y CTA Importar CSV cuando no hay históricos", async () => {
    const deferred: { resolve?: (res: Response) => void } = {};
    const pending = new Promise<Response>((resolve) => {
      deferred.resolve = resolve;
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/settings/catalog-options")) {
        return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
      }
      return pending;
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistDetail();

    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);

    const emptyDetail: WatchlistDetailResponseDto = {
      instrument: {
        ...createDetailResponse().instrument,
        annualYearsCount: 0,
        monthlyRecordsCount: 0,
        firstYear: null,
        lastYear: null,
      },
      availableYears: [],
      selectedYear: null,
      yearRows: [],
      selectedYearSeries: [],
      summary: {
        yearsWithData: 0,
        positiveYearsCount: 0,
        cagrBps: null,
        bestYear: null,
        worstYear: null,
        positiveYearsRatio: null,
      },
    };
    deferred.resolve?.(createJsonResponse(emptyDetail));

    expect(
      await screen.findByText("Sin datos mensuales disponibles"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Aún no hay históricos registrados para este instrumento"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("N/D").length).toBeGreaterThanOrEqual(4);
  });

  it("permite completar ficha desde Yahoo en WatchlistDetailPage vía PATCH selectivo y deshabilita el botón sin yahooTicker", async () => {
    const user = userEvent.setup();
    let capturedPatch: Record<string, unknown> | null = null;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === `/api/watchlist/${INSTRUMENT_ID}/detail`) {
        return createJsonResponse(
          createDetailResponse(2026, {
            yahooTicker: "VWCE.DE",
            category: null,
            aumMillions: null,
            aumCurrency: null,
          }),
        );
      }
      if (url.pathname === "/api/market-data/yahoo/profile/preview") {
        return createJsonResponse({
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
        });
      }
      if (
        url.pathname === `/api/watchlist/${INSTRUMENT_ID}` &&
        init?.method === "PATCH"
      ) {
        capturedPatch = JSON.parse(String(init.body)) as Record<
          string,
          unknown
        >;
        return createJsonResponse({
          ...createDetailResponse(2026, {
            yahooTicker: "VWCE.DE",
            category: "RV Global Cap. Grande Blend",
            aumMillions: 29450,
            aumCurrency: "EUR",
          }).instrument,
        });
      }
      return createJsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistDetail();

    expect(
      await screen.findByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
        level: 1,
      }),
    ).toBeInTheDocument();
    const enrichButton = screen.getByRole("button", {
      name: /Completar desde Yahoo/i,
    });
    expect(enrichButton).toBeEnabled();
    await user.click(enrichButton);

    const applyButton = await screen.findByRole("button", {
      name: /Aplicar 2 campos seleccionados/i,
    });
    await user.click(applyButton);

    await waitFor(() => {
      expect(capturedPatch).toEqual({
        category: "RV Global Cap. Grande Blend",
        aumMillions: 29450,
        aumCurrency: "EUR",
      });
    });
  });
});
