import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  WatchlistComparisonResponseDto,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { WatchlistPage } from "@/ui/features/watchlist/WatchlistPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const MSCI_ID = "11111111-1111-4111-8111-111111111111";
const FUND_ID = "22222222-2222-4222-8222-222222222222";
const NEW_ID = "33333333-3333-4333-8333-333333333333";
const VEHICLE_ID = "44444444-4444-4444-8444-444444444444";

const MSCI_INSTRUMENT: WatchlistInstrumentDto = {
  id: MSCI_ID,
  name: "MSCI World (EUR, Acumulación)",
  isin: null,
  ticker: "NDDUWI",
  yahooTicker: null,
  morningstarId: null,
  type: "index",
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
  benchmarkKey: "msci_world_eur",
  isBenchmark: true,
  description: null,
  notes: null,
  links: [],
  tags: [],
  annualYearsCount: 25,
  monthlyRecordsCount: 0,
  firstYear: 2001,
  lastYear: 2025,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const FUND_INSTRUMENT: WatchlistInstrumentDto = {
  id: FUND_ID,
  name: "Fidelity MSCI World Index",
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
  benchmarkInstrumentId: MSCI_ID,
  benchmarkInstrumentName: MSCI_INSTRUMENT.name,
  benchmarkLabel: null,
  linkedVehicleId: VEHICLE_ID,
  inPortfolio: true,
  matchedVehicleId: VEHICLE_ID,
  matchedVehicleName: "Fidelity Cartera",
  benchmarkKey: null,
  isBenchmark: false,
  description: "Fondo global",
  notes: "Bajo coste",
  links: [],
  tags: ["RV Global", "Bajo TER"],
  annualYearsCount: 3,
  monthlyRecordsCount: 0,
  firstYear: 2023,
  lastYear: 2025,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function createComparisonResponse(
  overrides?: Partial<WatchlistComparisonResponseDto>,
): WatchlistComparisonResponseDto {
  return {
    years: [2023, 2024, 2025],
    availableMinYear: 2001,
    availableMaxYear: 2025,
    onlyCommonYears: false,
    commonYearsCount: 3,
    availableTags: ["Bajo TER", "RV Global"],
    rows: [
      {
        instrument: MSCI_INSTRUMENT,
        cellsByYear: {
          "2023": {
            year: 2023,
            returnBps: 1960,
            origin: "explicit",
            source: "system_seed",
          },
          "2024": {
            year: 2024,
            returnBps: 2660,
            origin: "explicit",
            source: "system_seed",
          },
          "2025": {
            year: 2025,
            returnBps: 677,
            origin: "explicit",
            source: "system_seed",
          },
        },
        base100ByYear: { "2023": 119.6, "2024": 151.41, "2025": 161.66 },
        summary: {
          yearsWithData: 3,
          positiveYearsCount: 3,
          cagrBps: 1736,
          bestYear: { year: 2024, returnBps: 2660 },
          worstYear: { year: 2025, returnBps: 677 },
          positiveYearsRatio: 1,
        },
      },
      {
        instrument: FUND_INSTRUMENT,
        cellsByYear: {
          "2023": {
            year: 2023,
            returnBps: 1948,
            origin: "explicit",
            source: "manual",
          },
          "2024": {
            year: 2024,
            returnBps: 2641,
            origin: "explicit",
            source: "manual",
          },
          "2025": {
            year: 2025,
            returnBps: 662,
            origin: "explicit",
            source: "manual",
          },
        },
        base100ByYear: { "2023": 119.48, "2024": 151.03, "2025": 161.03 },
        summary: {
          yearsWithData: 3,
          positiveYearsCount: 3,
          cagrBps: 1721,
          bestYear: { year: 2024, returnBps: 2641 },
          worstYear: { year: 2025, returnBps: 662 },
          positiveYearsRatio: 1,
        },
      },
    ],
    ...overrides,
  };
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderWatchlistPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <WatchlistPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WatchlistPage (/watchlist)", () => {
  it("renderiza cabecera con Importar CSV, enlaces a /watchlist/:id, filtros combinados, Gráficas 5 y 6, tabla Excel con badges Watchlist y menú ⋯ completo (sin Drawdown)", async () => {
    const user = userEvent.setup({ delay: null });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/watchlist/comparison") {
        const onlyCommon = url.searchParams.get("onlyCommonYears") === "true";
        return createJsonResponse(
          createComparisonResponse({ onlyCommonYears: onlyCommon }),
        );
      }
      if (url.pathname === "/api/vehicles") {
        return createJsonResponse({
          vehicles: [],
          totalActiveValueCents: 0,
          availableInstitutions: [],
        });
      }
      return createJsonResponse(
        { code: "NOT_FOUND", message: "No encontrada" },
        404,
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistPage();

    // Cabecera y CTAs
    expect(
      screen.getByRole("heading", { name: "Watchlist de instrumentos" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Importar CSV/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Nuevo instrumento/i }),
    ).toBeInTheDocument();

    // Esperar carga completa de tabla y gráficas (tras resolver preset 10A)
    expect(
      await screen.findByText("Rentabilidades anuales por instrumento"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Rentabilidad anual comparada"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Evolución anual multi-instrumento"),
    ).toBeInTheDocument();

    // Sin Drawdown / Máx. DD
    expect(screen.queryByText(/Drawdown/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Máx\. DD/i)).not.toBeInTheDocument();

    // Nombres clickables hacia /watchlist/:id
    expect(
      screen.getByRole("link", { name: "Fidelity MSCI World Index" }),
    ).toHaveAttribute("href", `/watchlist/${FUND_ID}`);
    expect(
      screen.getByRole("link", { name: "MSCI World (EUR, Acumulación)" }),
    ).toHaveAttribute("href", `/watchlist/${MSCI_ID}`);

    const table = screen.getByRole("table");
    expect(within(table).getByText("En cartera")).toBeInTheDocument();
    expect(within(table).getByText("TER 0,12%")).toBeInTheDocument();
    expect(within(table).getByText("#RV Global")).toBeInTheDocument();

    // Menú ⋯ de MSCI World (índice): sin Copiar histórico a Análisis ni Eliminar
    await user.click(
      screen.getByRole("button", {
        name: /Acciones para MSCI World \(EUR, Acumulación\)/i,
      }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Ver ficha completa" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Copiar histórico a Análisis" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Eliminar de Watchlist" }),
    ).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    // Menú ⋯ de Fidelity: completo con Ver ficha completa, Copiar histórico a Análisis, Editar mensuales e Importar CSV
    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Ver ficha completa" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Copiar histórico a Análisis" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Editar ficha" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Editar anuales" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Editar mensuales" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Importar CSV" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Eliminar de Watchlist" }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");

    // Filtro de rango 5A
    await user.click(screen.getByRole("button", { name: "5A" }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/watchlist/comparison") &&
            u.includes("fromYear=2021") &&
            u.includes("toYear=2025"),
        ),
      ).toBe(true);
    });

    // Filtro por tipo (pill Fondo)
    const filterSection = screen.getByLabelText(/Filtros de la Watchlist/i);
    await user.click(
      within(filterSection).getByRole("button", { name: "Fondo" }),
    );
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/watchlist/comparison") && u.includes("type=fund"),
        ),
      ).toBe(true);
    });

    // Filtro por etiqueta (#RV Global)
    await user.click(
      within(filterSection).getByRole("button", { name: "#RV Global" }),
    );
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/watchlist/comparison") &&
            u.includes("tag=RV+Global"),
        ),
      ).toBe(true);
    });

    // Filtro de cartera ("En cartera")
    await user.click(
      within(filterSection).getByRole("button", { name: "En cartera" }),
    );
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/watchlist/comparison") &&
            u.includes("portfolioFilter=in_portfolio"),
        ),
      ).toBe(true);
    });

    // Switch años comunes
    await user.click(
      screen.getByRole("switch", { name: /Métricas solo en años comunes/i }),
    );
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/watchlist/comparison") &&
            u.includes("onlyCommonYears=true"),
        ),
      ).toBe(true);
    });

    // Buscador por Morningstar ID
    const searchInput = screen.getByPlaceholderText(
      /Buscar por nombre, ISIN, ticker o Morningstar/i,
    );
    await user.type(searchInput, "F00000X06T");
    expect(
      within(table).getByText("Fidelity MSCI World Index"),
    ).toBeInTheDocument();
    expect(
      within(table).queryByText("MSCI World (EUR, Acumulación)"),
    ).not.toBeInTheDocument();
  });

  it("muestra estado Loading con skeletons y estado Error de API con botón Reintentar", async () => {
    const user = userEvent.setup({ delay: null });
    let shouldFail = true;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/watchlist/comparison") {
        if (shouldFail) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Error temporal al cargar la Watchlist.",
            },
            500,
          );
        }
        return createJsonResponse(createComparisonResponse());
      }
      return createJsonResponse({
        vehicles: [],
        totalActiveValueCents: 0,
        availableInstitutions: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistPage();

    // Estado Loading: skeletons visibles mientras carga
    expect(screen.getAllByLabelText("Cargando gráfica")).toHaveLength(2);

    expect(
      await screen.findByText("Error temporal al cargar la Watchlist."),
    ).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText("Rentabilidades anuales por instrumento"),
    ).toBeInTheDocument();
  });

  it("muestra EmptyState con CTA + Nuevo instrumento cuando la Watchlist está vacía", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/watchlist/comparison") {
        return createJsonResponse(
          createComparisonResponse({
            years: [],
            availableMinYear: null,
            availableMaxYear: null,
            commonYearsCount: 0,
            availableTags: [],
            rows: [],
          }),
        );
      }
      return createJsonResponse({
        vehicles: [],
        totalActiveValueCents: 0,
        availableInstitutions: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistPage();

    expect(
      await screen.findByText(/Tu Watchlist está vacía/i),
    ).toBeInTheDocument();
  });

  it("permite crear instrumento, añadir año batch, editar anuales y eliminar de Watchlist con ConfirmDialog", async () => {
    const user = userEvent.setup({ delay: null });
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://localhost");
        const method = init?.method ?? "GET";

        if (url.pathname === "/api/watchlist/comparison" && method === "GET") {
          return createJsonResponse(createComparisonResponse());
        }
        if (url.pathname === "/api/watchlist" && method === "GET") {
          return createJsonResponse({
            instruments: [MSCI_INSTRUMENT, FUND_INSTRUMENT],
          });
        }
        if (
          url.pathname === `/api/watchlist/${FUND_ID}/detail` &&
          method === "GET"
        ) {
          return createJsonResponse({
            instrument: FUND_INSTRUMENT,
            availableYears: [2025, 2024, 2023],
            selectedYear: 2025,
            yearRows: [
              {
                year: 2025,
                months: Array.from({ length: 12 }, (_, i) => ({
                  month: i + 1,
                  yearMonth: `2025-${String(i + 1).padStart(2, "0")}`,
                  closePrice: null,
                  storedReturnBps: null,
                  effectiveReturnBps: null,
                  returnOrigin: "missing",
                  source: null,
                })),
                explicitAnnualReturnBps: 662,
                explicitAnnualSource: "manual",
                effectiveAnnualReturnBps: 662,
                annualOrigin: "explicit",
                monthsWithReturnCount: 0,
              },
            ],
            selectedYearSeries: Array.from({ length: 12 }, (_, i) => ({
              month: i + 1,
              yearMonth: `2025-${String(i + 1).padStart(2, "0")}`,
              closePrice: null,
              storedReturnBps: null,
              effectiveReturnBps: null,
              returnOrigin: "missing",
              source: null,
            })),
            summary: {
              yearsWithData: 3,
              positiveYearsCount: 3,
              cagrBps: 1721,
              bestYear: { year: 2024, returnBps: 2641 },
              worstYear: { year: 2025, returnBps: 662 },
              positiveYearsRatio: 1,
            },
          });
        }
        if (url.pathname === "/api/vehicles" && method === "GET") {
          return createJsonResponse({
            vehicles: [],
            totalActiveValueCents: 0,
            availableInstitutions: [],
          });
        }
        if (url.pathname === "/api/watchlist" && method === "POST") {
          return createJsonResponse(
            { ...FUND_INSTRUMENT, id: NEW_ID, name: "Fundsmith Equity T EUR" },
            201,
          );
        }
        if (
          url.pathname === "/api/watchlist/annual-returns/by-year" &&
          method === "PUT"
        ) {
          return createJsonResponse({ year: 2026, upsertedCount: 1 }, 200);
        }
        if (
          url.pathname === `/api/watchlist/${FUND_ID}/annual-returns` &&
          method === "PUT"
        ) {
          return createJsonResponse(
            { instrumentId: FUND_ID, upsertedCount: 3, deletedCount: 0 },
            200,
          );
        }
        if (
          url.pathname === `/api/watchlist/${FUND_ID}` &&
          method === "DELETE"
        ) {
          return new Response(null, { status: 204 });
        }
        return createJsonResponse(
          { code: "NOT_FOUND", message: "No encontrada" },
          404,
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWatchlistPage();

    await screen.findByText("Rentabilidades anuales por instrumento");

    // 1. Crear instrumento
    await user.click(
      screen.getByRole("button", { name: /Nuevo instrumento/i }),
    );
    const drawer = await screen.findByRole("dialog");
    await user.type(
      within(drawer).getByLabelText(/Nombre del instrumento/i),
      "Fundsmith Equity T EUR",
    );
    await user.click(
      within(drawer).getByRole("button", { name: "Crear instrumento" }),
    );
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([arg, init]) =>
            String(arg) === "/api/watchlist" && init?.method === "POST",
        ),
      ).toBe(true);
    });

    // 2. + Añadir año batch
    await user.click(screen.getByRole("button", { name: /Añadir año/i }));
    const batchDialog = await screen.findByRole("dialog");
    await user.type(
      within(batchDialog).getByLabelText(
        /Rentabilidad de MSCI World \(EUR, Acumulación\)/i,
      ),
      "+9,10",
    );
    await user.click(
      within(batchDialog).getByRole("button", { name: "Guardar año" }),
    );
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([arg, init]) =>
            String(arg) === "/api/watchlist/annual-returns/by-year" &&
            init?.method === "PUT",
        ),
      ).toBe(true);
    });

    // 3. Editar anuales vía icono lápiz
    await user.click(
      screen.getByRole("button", {
        name: /Editar anuales de Fidelity MSCI World Index/i,
      }),
    );
    const annualDialog = await screen.findByRole("dialog");
    const saveAnnualBtn = within(annualDialog).getByRole("button", {
      name: "Guardar cambios",
    });
    await waitFor(() => expect(saveAnnualBtn).not.toBeDisabled());
    await user.click(saveAnnualBtn);
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([arg, init]) =>
            String(arg) === `/api/watchlist/${FUND_ID}/annual-returns` &&
            init?.method === "PUT",
        ),
      ).toBe(true);
    });

    // 4. Abrir modal Copiar histórico a Análisis e Importar CSV desde WatchlistPage
    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Copiar histórico a Análisis" }),
    );
    expect(
      await screen.findByText("Copiar histórico a Análisis"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    await user.click(screen.getByRole("button", { name: /Importar CSV/i }));
    expect(
      await screen.findByText("Importar históricos desde CSV"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    // 5. Eliminar de Watchlist con ConfirmDialog
    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Eliminar de Watchlist" }),
    );
    const confirmDialog = await screen.findByRole("dialog");
    await user.click(
      within(confirmDialog).getByRole("button", {
        name: "Eliminar de Watchlist",
      }),
    );
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([arg, init]) =>
            String(arg) === `/api/watchlist/${FUND_ID}` &&
            init?.method === "DELETE",
        ),
      ).toBe(true);
    });
  });
});
