import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  InstrumentDetailResponseDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import {
  buildMarketFundSheetResponseFixture,
  buildSyncMarketFundSheetResponseFixture,
} from "@/ui/components/domain/market-sheet/__tests__/market-sheet-test.fixtures";
import { InstrumentDetailPage } from "@/ui/features/analysis/InstrumentDetailPage";

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const INSTRUMENT_ID = "22222222-2222-4222-8222-222222222222";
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

function createDetailResponse(selectedYear = 2026): InstrumentDetailResponseDto {
  const months2026 = makeMonths(2026, {
    1: { price: "213.629", bps: 215 },
    12: { price: "217.572", bps: -298 },
  });
  const months2025 = makeMonths(
    2025,
    Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [
        i + 1,
        { price: `${200 + i}.000`, bps: 100 },
      ]),
    ),
  );

  return {
    instrument: {
      id: INSTRUMENT_ID,
      name: "Vanguard S&P 500 UCITS ETF",
      isinOrTicker: "IE00B3XXRP09",
      yahooTicker: "VUSA.DE",
      type: "etf",
      linkedVehicleId: VEHICLE_ID,
      linkedVehicleName: "Vanguard S&P 500 Cartera",
      benchmarkKey: null,
      isBenchmark: false,
      notes: null,
      annualYearsCount: 1,
      monthlyRecordsCount: 14,
      firstYear: 2025,
      lastYear: 2026,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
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
        effectiveAnnualReturnBps: 1268,
        annualOrigin: "computed_monthly",
        monthsWithReturnCount: 12,
      },
    ],
    selectedYearSeries: selectedYear === 2025 ? months2025 : months2026,
    summary: {
      yearsWithData: 1,
      positiveYearsCount: 1,
      cagrBps: 1268,
      bestYear: { year: 2025, returnBps: 1268 },
      worstYear: { year: 2025, returnBps: 1268 },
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

function renderDetailPage(initialPath = `/analysis/${INSTRUMENT_ID}`) {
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
          <Route path="/analysis/:id" element={<InstrumentDetailPage />} />
          <Route path="/analysis" element={<div>Lista Análisis</div>} />
          <Route path="/portfolio/:id" element={<div>Detalle Cartera</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("InstrumentDetailPage (/analysis/:id)", () => {
  it("muestra cabecera con Vinculado en Cartera, 4 KPIs, Gráfica 7, matriz mensual y permite abrir drawer y CSV", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === `/api/instruments/${INSTRUMENT_ID}/detail`) {
        const yearParam = url.searchParams.get("year");
        const selectedYear = yearParam !== null ? Number(yearParam) : 2026;
        return createJsonResponse(createDetailResponse(selectedYear));
      }
      if (url.pathname === "/api/instruments") {
        return createJsonResponse({
          instruments: [createDetailResponse().instrument],
        });
      }
      if (url.pathname === "/api/watchlist") {
        return createJsonResponse({ instruments: [] });
      }
      if (url.pathname === "/api/vehicles") {
        return createJsonResponse({
          vehicles: [],
          totalActiveValueCents: 0,
          availableInstitutions: [],
        });
      }
      return createJsonResponse(
        { code: "NOT_FOUND", message: "No encontrado" },
        404,
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDetailPage();

    expect(
      await screen.findByRole("heading", {
        name: "Vanguard S&P 500 UCITS ETF",
        level: 1,
      }),
    ).toBeInTheDocument();

    const backLink = screen.getByRole("link", { name: /Volver a Análisis/i });
    expect(backLink).toHaveAttribute("href", "/analysis");

    const portfolioLink = screen.getByRole("link", {
      name: /Vinculado en Cartera/i,
    });
    expect(portfolioLink).toHaveAttribute("href", `/portfolio/${VEHICLE_ID}`);

    expect(screen.getByText(/IE00B3XXRP09 · EUR \(Acumulación\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Yahoo:\s*VUSA\.DE/i)).toBeInTheDocument();

    // 4 KPIs
    expect(screen.getByText("CAGR (años con datos)")).toBeInTheDocument();
    expect(screen.getByText("Mejor año")).toBeInTheDocument();
    expect(screen.getByText("Peor año")).toBeInTheDocument();
    expect(screen.getByText("Años positivos")).toBeInTheDocument();
    expect(screen.getByText("100,0%")).toBeInTheDocument();

    // Gráfica 7 + Matriz mensual
    expect(screen.getByText("Detalle mensual · 2026")).toBeInTheDocument();
    expect(screen.getByText("Matriz mensual por año")).toBeInTheDocument();
    expect(screen.getByText("Compuesto 12m")).toBeInTheDocument();

    // Cambiar año en Gráfica 7 mediante el navegador de años
    await user.click(screen.getByRole("button", { name: "Año anterior" }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some((u) =>
          u.includes(`/api/instruments/${INSTRUMENT_ID}/detail?year=2025`),
        ),
      ).toBe(true);
    });

    // Abrir drawer en pestaña Mensuales
    await user.click(screen.getByRole("button", { name: "Editar mensuales" }));
    expect(
      await screen.findByText("Editar históricos manuales"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    // Abrir modal Importar CSV
    await user.click(screen.getByRole("button", { name: /Importar CSV/i }));
    expect(
      await screen.findByText("Importar históricos desde CSV"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    // Abrir modal Importar Yahoo
    await user.click(screen.getByRole("button", { name: /Importar Yahoo/i }));
    expect(
      await screen.findByText("Importar datos desde Yahoo Finance"),
    ).toBeInTheDocument();
  });

  it("muestra estado 404 cuando el instrumento no existe y error de API con Reintentar", async () => {
    const user = userEvent.setup();
    let mode: "404" | "500" | "ok" = "404";

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === `/api/instruments/${INSTRUMENT_ID}/detail`) {
        if (mode === "404") {
          return createJsonResponse(
            { code: "NOT_FOUND", message: "Instrumento no encontrado." },
            404,
          );
        }
        if (mode === "500") {
          return createJsonResponse(
            { code: "INTERNAL_ERROR", message: "Error temporal en detalle." },
            500,
          );
        }
        return createJsonResponse(createDetailResponse());
      }
      return createJsonResponse({ instruments: [] });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = renderDetailPage();

    expect(
      await screen.findByText("Instrumento no encontrado"),
    ).toBeInTheDocument();

    unmount();
    mode = "500";
    renderDetailPage();

    expect(
      await screen.findByText("Error temporal en detalle."),
    ).toBeInTheDocument();

    mode = "ok";
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByRole("heading", {
        name: "Vanguard S&P 500 UCITS ETF",
        level: 1,
      }),
    ).toBeInTheDocument();
  });

  it("muestra banner de error con Reintentar si falla el cambio de año aunque existan datos previos en caché (keepPrevious)", async () => {
    const user = userEvent.setup();
    let failYear2025 = true;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === `/api/instruments/${INSTRUMENT_ID}/detail`) {
        const yearParam = url.searchParams.get("year");
        if (yearParam === "2025" && failYear2025) {
          return createJsonResponse(
            { code: "INTERNAL_ERROR", message: "Error al cargar el año 2025." },
            500,
          );
        }
        return createJsonResponse(
          createDetailResponse(yearParam !== null ? Number(yearParam) : 2026),
        );
      }
      return createJsonResponse({ instruments: [] });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDetailPage();

    expect(
      await screen.findByText("Detalle mensual · 2026"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Año anterior" }));

    expect(
      await screen.findByText("Error al cargar el año 2025."),
    ).toBeInTheDocument();

    failYear2025 = false;
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByText("Detalle mensual · 2025"),
    ).toBeInTheDocument();
  });

  it("muestra estado Loading (skeletons) y estado Empty con N/D y CTA Importar CSV cuando el instrumento no tiene históricos", async () => {
    const deferred: { resolve?: (value: Response) => void } = {};
    const pendingPromise = new Promise<Response>((resolve) => {
      deferred.resolve = resolve;
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === `/api/instruments/${INSTRUMENT_ID}/detail`) {
        return pendingPromise;
      }
      return createJsonResponse({ instruments: [] });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDetailPage();

    // Estado Loading: skeletons activos
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);

    const emptyDetail: InstrumentDetailResponseDto = {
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

  it("muestra la pestaña Ficha de mercado en /analysis/:id y dispara sync en segundo plano al cambiar yahooTicker", async () => {
    const user = userEvent.setup();
    const syncBodies: Array<Record<string, unknown>> = [];
    let currentYahooTicker = "VUSA.DE";

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://localhost");
        if (url.pathname === `/api/instruments/${INSTRUMENT_ID}/detail`) {
          const base = createDetailResponse();
          return createJsonResponse({
            ...base,
            instrument: {
              ...base.instrument,
              yahooTicker: currentYahooTicker,
            },
          });
        }
        if (url.pathname === "/api/instruments") {
          const base = createDetailResponse();
          return createJsonResponse({
            instruments: [
              { ...base.instrument, yahooTicker: currentYahooTicker },
            ],
          });
        }
        if (url.pathname === "/api/vehicles") {
          return createJsonResponse({
            vehicles: [
              {
                id: VEHICLE_ID,
                name: "Vanguard S&P 500 Cartera",
                isinOrTicker: "IE00B3XXRP09",
                yahooTicker: currentYahooTicker,
                type: "etf",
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
        if (url.pathname === "/api/settings/catalog-options") {
          return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
        }
        if (
          url.pathname === `/api/instruments/${INSTRUMENT_ID}` &&
          init?.method === "PATCH"
        ) {
          currentYahooTicker = "VWCE.DE";
          const base = createDetailResponse();
          return createJsonResponse({
            ...base.instrument,
            yahooTicker: "VWCE.DE",
          });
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
        if (url.pathname === `/api/market-data/fund-sheet/${currentYahooTicker}`) {
          return createJsonResponse(
            buildMarketFundSheetResponseFixture(currentYahooTicker),
          );
        }
        return createJsonResponse({}, 404);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    renderDetailPage();

    expect(
      await screen.findByRole("heading", {
        name: "Vanguard S&P 500 UCITS ETF",
        level: 1,
      }),
    ).toBeInTheDocument();

    // 1. Pestaña Ficha de mercado reutilizando MarketFundSheetView sin duplicar histórico mensual
    await user.click(screen.getByRole("tab", { name: "Ficha de mercado" }));
    expect(
      await screen.findByRole("button", {
        name: /Actualizar desde Yahoo Finance/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Morningstar")).toBeInTheDocument();
    expect(
      screen.queryByText("Histórico mensual de mercado"),
    ).not.toBeInTheDocument();

    // 2. Cambiar yahooTicker en Editar metadatos -> dispara sync en segundo plano
    await user.click(
      screen.getByRole("button", {
        name: /Más acciones para Vanguard S&P 500 UCITS ETF/i,
      }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: /Editar metadatos/i }),
    );
    const yahooInput = await screen.findByLabelText(/Ticker Yahoo Finance/i);
    await user.clear(yahooInput);
    await user.type(yahooInput, "VWCE.DE");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(syncBodies).toEqual([
        { yahooTicker: "VWCE.DE", forceRefresh: false },
      ]);
    });
  });
});
