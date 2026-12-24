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
  AnalysisInstrumentDto,
  InstrumentComparisonResponseDto,
} from "@/shared/contracts/instruments.contract";
import { AnalysisPage } from "@/ui/features/analysis/AnalysisPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const MSCI_ID = "11111111-1111-4111-8111-111111111111";
const FUND_ID = "22222222-2222-4222-8222-222222222222";
const NEW_ID = "33333333-3333-4333-8333-333333333333";

const MSCI_INSTRUMENT: AnalysisInstrumentDto = {
  id: MSCI_ID,
  name: "MSCI World (EUR, Acumulación)",
  isinOrTicker: "NDDUWI · Índice neto EUR",
  yahooTicker: null,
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
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const FUND_INSTRUMENT: AnalysisInstrumentDto = {
  id: FUND_ID,
  name: "Fidelity MSCI World Index",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: null,
  type: "fund",
  linkedVehicleId: null,
  linkedVehicleName: null,
  benchmarkKey: null,
  isBenchmark: false,
  notes: null,
  annualYearsCount: 3,
  monthlyRecordsCount: 0,
  firstYear: 2023,
  lastYear: 2025,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function createComparisonResponse(
  overrides?: Partial<InstrumentComparisonResponseDto>,
): InstrumentComparisonResponseDto {
  return {
    years: [2023, 2024, 2025],
    availableMinYear: 2001,
    availableMaxYear: 2025,
    onlyCommonYears: false,
    commonYearsCount: 3,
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

function renderAnalysisPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AnalysisPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AnalysisPage (/analysis)", () => {
  it("muestra cabecera con Importar CSV y Añadir instrumento, enlaces a detalle, filtros de rango/comunes y búsqueda por nombre/ISIN", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/instruments/comparison") {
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

    renderAnalysisPage();

    expect(
      screen.getByRole("heading", { name: "Análisis de instrumentos" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Históricos puros en EUR (acumulación) · No altera tu patrimonio personal",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Añadir instrumento/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Importar CSV/i }),
    ).toBeInTheDocument();

    // Esperar carga de tabla y gráficas
    expect(
      await screen.findByText("Rentabilidades anuales por instrumento"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Fidelity MSCI World Index" }),
    ).toHaveAttribute("href", `/analysis/${FUND_ID}`);

    // Abrir modal Importar CSV desde la cabecera y cerrarlo
    await user.click(screen.getByRole("button", { name: /Importar CSV/i }));
    expect(
      await screen.findByText("Importar históricos desde CSV"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    // Cambiar rango a 5A → envía fromYear=2021&toYear=2025
    await user.click(screen.getByRole("button", { name: "5A" }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/instruments/comparison") &&
            u.includes("fromYear=2021") &&
            u.includes("toYear=2025"),
        ),
      ).toBe(true);
    });

    // Activar switch "Métricas solo en años comunes"
    const commonSwitch = screen.getByRole("switch", {
      name: /Métricas solo en años comunes/i,
    });
    await user.click(commonSwitch);
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/instruments/comparison") &&
            u.includes("onlyCommonYears=true"),
        ),
      ).toBe(true);
    });

    // Buscar por ISIN en la tabla
    const searchInput = screen.getByPlaceholderText(
      "Buscar por nombre o ISIN...",
    );
    await user.type(searchInput, "IE00BYX5NX33");

    const table = screen.getByRole("table");
    expect(
      within(table).getByText("Fidelity MSCI World Index"),
    ).toBeInTheDocument();
    expect(
      within(table).queryByText("MSCI World (EUR, Acumulación)"),
    ).not.toBeInTheDocument();
  });

  it("muestra InlineBanner de error con botón Reintentar cuando falla la API", async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/instruments/comparison") {
        if (shouldFail) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Fallo temporal al cargar el comparador.",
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

    renderAnalysisPage();

    expect(
      await screen.findByText("Fallo temporal al cargar el comparador."),
    ).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText("Rentabilidades anuales por instrumento"),
    ).toBeInTheDocument();
  });

  it("permite crear un instrumento, cargar un año batch y eliminar un instrumento con ConfirmDialog", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://localhost");
        const method = init?.method ?? "GET";

        if (url.pathname === "/api/instruments/comparison" && method === "GET") {
          return createJsonResponse(createComparisonResponse());
        }
        if (url.pathname === "/api/vehicles" && method === "GET") {
          return createJsonResponse({
        vehicles: [],
        totalActiveValueCents: 0,
        availableInstitutions: [],
      });
        }
        if (url.pathname === "/api/instruments" && method === "POST") {
          return createJsonResponse(
            {
              ...FUND_INSTRUMENT,
              id: NEW_ID,
              name: "Vanguard S&P 500 UCITS",
              isinOrTicker: "IE00BFMXXD54",
            },
            201,
          );
        }
        if (
          url.pathname === "/api/instruments/annual-returns/by-year" &&
          method === "PUT"
        ) {
          return createJsonResponse({ year: 2026, upsertedCount: 1 }, 200);
        }
        if (
          url.pathname === `/api/instruments/${FUND_ID}` &&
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

    renderAnalysisPage();

    await screen.findByText("Rentabilidades anuales por instrumento");

    // 1. Crear índice de referencia en Análisis
    await user.click(
      screen.getByRole("button", { name: /Añadir instrumento/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /Índice de referencia/i }),
    );
    await user.type(
      screen.getByLabelText(/Nombre del índice/i),
      "Vanguard S&P 500 UCITS",
    );
    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([arg, init]) =>
            String(arg) === "/api/instruments" && init?.method === "POST",
        ),
      ).toBe(true);
    });

    // 2. + Añadir año (batch)
    await user.click(screen.getByRole("button", { name: /Añadir año/i }));
    const batchDialog = screen.getByRole("dialog");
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
            String(arg) === "/api/instruments/annual-returns/by-year" &&
            init?.method === "PUT",
        ),
      ).toBe(true);
    });

    // 3. Eliminar Fidelity vía menú ⋯ + ConfirmDialog
    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Eliminar" }));

    const confirmDialog = screen.getByRole("dialog");
    expect(
      within(confirmDialog).getByText(/¿Eliminar instrumento\?/i),
    ).toBeInTheDocument();
    await user.click(
      within(confirmDialog).getByRole("button", { name: "Eliminar" }),
    );

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([arg, init]) =>
            String(arg) === `/api/instruments/${FUND_ID}` &&
            init?.method === "DELETE",
        ),
      ).toBe(true);
    });
  });

  it("muestra EmptyState con CTA + Añadir instrumento si la API devuelve 0 filas", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/instruments/comparison") {
        return createJsonResponse(
          createComparisonResponse({
            years: [],
            availableMinYear: null,
            availableMaxYear: null,
            commonYearsCount: 0,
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

    renderAnalysisPage();

    expect(
      await screen.findByText(/Aún no hay instrumentos para analizar/i),
    ).toBeInTheDocument();
  });

  it("evita mostrar años fuera del preset 10A en el arranque y avisa de sobrescritura en + Añadir año para años fuera de la ventana visible", async () => {
    const user = userEvent.setup();
    const fullHistoryResponse = createComparisonResponse({
      years: [2010, 2023, 2024, 2025],
      availableMinYear: 2010,
      availableMaxYear: 2025,
      rows: [
        {
          ...createComparisonResponse().rows[0]!,
          cellsByYear: {
            ...createComparisonResponse().rows[0]!.cellsByYear,
            "2010": {
              year: 2010,
              returnBps: 2050,
              origin: "explicit",
              source: "system_seed",
            },
          },
        },
        createComparisonResponse().rows[1]!,
      ],
    });
    const tenYearResponse = createComparisonResponse({
      years: [2023, 2024, 2025],
      availableMinYear: 2010,
      availableMaxYear: 2025,
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/instruments/comparison") {
        if (url.searchParams.has("fromYear")) {
          return createJsonResponse(tenYearResponse);
        }
        return createJsonResponse(fullHistoryResponse);
      }
      return createJsonResponse({
        vehicles: [],
        totalActiveValueCents: 0,
        availableInstitutions: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAnalysisPage();

    expect(
      await screen.findByText("Rentabilidades anuales por instrumento"),
    ).toBeInTheDocument();

    // La tabla inicial en preset 10A no debe mostrar 2010
    const table = screen.getByRole("table");
    expect(within(table).queryByText("2010")).not.toBeInTheDocument();
    expect(within(table).getByText("2025")).toBeInTheDocument();

    // Abrir + Añadir año e introducir 2010 (existe en histórico completo aunque no en 10A)
    await user.click(screen.getByRole("button", { name: /Añadir año/i }));
    const batchDialog = screen.getByRole("dialog");
    const yearInput = within(batchDialog).getByLabelText(/^Año$/i);
    await user.clear(yearInput);
    await user.type(yearInput, "2010");

    expect(
      await within(batchDialog).findByText(
        /El año 2010 ya tiene registros/i,
      ),
    ).toBeInTheDocument();
  });

  it("muestra error con Reintentar y bloquea Guardar cambios en ManualReturnsDrawer si falla GET /detail", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/instruments/comparison") {
        return createJsonResponse(createComparisonResponse());
      }
      if (url.pathname === `/api/instruments/${FUND_ID}/detail`) {
        return createJsonResponse(
          { code: "INTERNAL_ERROR", message: "Error al leer detalle histórico." },
          500,
        );
      }
      return createJsonResponse({
        vehicles: [],
        totalActiveValueCents: 0,
        availableInstitutions: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAnalysisPage();

    expect(
      await screen.findByRole("link", { name: "Fidelity MSCI World Index" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Acciones para Fidelity MSCI World Index",
      }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Editar mensuales" }),
    );

    const drawer = await screen.findByRole("dialog");
    expect(
      await within(drawer).findByText("Error al leer detalle histórico."),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByRole("button", { name: "Guardar cambios" }),
    ).toBeDisabled();
    expect(
      within(drawer).getByRole("button", { name: "Reintentar" }),
    ).toBeInTheDocument();
  });
});
