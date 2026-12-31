import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WatchlistDetailResponseDto } from "@/shared/contracts/watchlist.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import {
  buildMarketFundSheetResponseFixture,
  buildSyncMarketFundSheetResponseFixture,
} from "@/ui/components/domain/market-sheet/__tests__/market-sheet-test.fixtures";
import {
  createWatchlistDetailResponse as createDetailResponse,
  createWatchlistProfilePreviewFixture,
  WATCHLIST_DETAIL_INSTRUMENT_ID as INSTRUMENT_ID,
  WATCHLIST_DETAIL_VEHICLE_ID as VEHICLE_ID,
} from "@/ui/features/watchlist/__tests__/fixtures/watchlist-detail.fixtures";
import { WatchlistDetailPage } from "@/ui/features/watchlist/WatchlistDetailPage";

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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
        return createJsonResponse(createWatchlistProfilePreviewFixture());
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

  it("muestra la pestaña Ficha de mercado reutilizando MarketFundSheetView y dispara sync en segundo plano al añadir yahooTicker", async () => {
    const user = userEvent.setup();
    const syncBodies: Array<Record<string, unknown>> = [];
    let currentYahooTicker: string | null = null;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://localhost");
        if (url.pathname === `/api/watchlist/${INSTRUMENT_ID}/detail`) {
          return createJsonResponse(
            createDetailResponse(2026, { yahooTicker: currentYahooTicker }),
          );
        }
        if (url.pathname === "/api/watchlist") {
          return createJsonResponse({
            instruments: [
              createDetailResponse(2026, { yahooTicker: currentYahooTicker })
                .instrument,
            ],
          });
        }
        if (url.pathname === "/api/watchlist/comparison") {
          return createJsonResponse({
            years: [2025],
            availableMinYear: 2025,
            availableMaxYear: 2025,
            onlyCommonYears: false,
            commonYearsCount: 1,
            availableTags: ["Core"],
            rows: [],
          });
        }
        if (url.pathname === "/api/settings/catalog-options") {
          return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
        }
        if (
          url.pathname === `/api/watchlist/${INSTRUMENT_ID}` &&
          init?.method === "PATCH"
        ) {
          currentYahooTicker = "VWCE.DE";
          return createJsonResponse(
            createDetailResponse(2026, { yahooTicker: "VWCE.DE" }).instrument,
          );
        }
        if (
          url.pathname === "/api/market-data/yahoo/fund-sheet/sync" &&
          init?.method === "POST"
        ) {
          syncBodies.push(
            JSON.parse(String(init.body)) as Record<string, unknown>,
          );
          return createJsonResponse(
            buildSyncMarketFundSheetResponseFixture("VWCE.DE"),
          );
        }
        if (url.pathname === "/api/market-data/fund-sheet/VWCE.DE") {
          return createJsonResponse(
            buildMarketFundSheetResponseFixture("VWCE.DE"),
          );
        }
        return createJsonResponse({}, 404);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistDetail();

    expect(
      await screen.findByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
        level: 1,
      }),
    ).toBeInTheDocument();

    // 1. Abrir pestaña Ficha de mercado sin ticker -> abrir drawer con CTA
    await user.click(screen.getByRole("tab", { name: "Ficha de mercado" }));
    await user.click(
      await screen.findByRole("button", { name: /Añadir ticker Yahoo/i }),
    );

    const yahooInput = await screen.findByLabelText(/Ticker Yahoo Finance/i);
    await user.type(yahooInput, "VWCE.DE");
    await user.click(
      screen.getByRole("button", { name: "Guardar instrumento" }),
    );

    await waitFor(() => {
      expect(syncBodies).toEqual([
        { yahooTicker: "VWCE.DE", forceRefresh: false },
      ]);
    });

    // 2. La ficha aparece poblada con botón Actualizar y sin duplicar histórico mensual
    expect(
      await screen.findByRole("button", {
        name: /Actualizar desde Yahoo Finance/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Valoración Morningstar: 5 de 5 estrellas"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Histórico mensual de mercado"),
    ).not.toBeInTheDocument();
  });
});
