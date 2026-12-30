import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ExecutivePrintPage } from "@/ui/features/reports/print/ExecutivePrintPage";
import { buildFullReportDto } from "./executive-print.fixtures";

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}</div>;
}

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderPrintPage(initialUrl: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialUrl]}>
        <Routes>
          <Route
            path="/reports/executive/print"
            element={<ExecutivePrintPage />}
          />
          <Route path="/reports" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ExecutivePrintPage — vista imprimible A4, bloques opcionales, impresión y estados", () => {
  it("muestra error de validación si los query params son inválidos sin consultar la API", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-12&toMonth=2026-01",
    );

    expect(
      screen.getByText(/Parámetros del informe no válidos/i),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /Imprimir \/ Guardar como PDF/i }),
    ).toBeDisabled();
  });

  it("muestra skeleton en Loading y recupera ante Error de API con Reintentar", async () => {
    const user = userEvent.setup();
    const pending: { resolve: ((res: Response) => void) | null } = {
      resolve: null,
    };

    let reportCalls = 0;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/api/settings/catalog-options")) {
        return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
      }
      reportCalls += 1;
      if (reportCalls === 1) {
        return new Promise<Response>((resolve) => {
          pending.resolve = resolve;
        });
      }
      return createJsonResponse(buildFullReportDto(true));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-12",
    );

    expect(
      screen.getByRole("status", { name: /Cargando vista previa del dossier/i }),
    ).toBeInTheDocument();

    pending.resolve?.(
      createJsonResponse(
        { code: "INTERNAL_ERROR", message: "Fallo al construir el dossier" },
        500,
      ),
    );

    expect(
      await screen.findByText("Fallo al construir el dossier"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(
      await screen.findByRole("heading", {
        name: /Dossier de situación y evolución patrimonial/i,
      }),
    ).toBeInTheDocument();
  });

  it("muestra estado Empty cuando hasData es false y permite volver a /reports", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(createJsonResponse(buildFullReportDto(false))),
    );

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-12",
    );

    expect(
      await screen.findByText(/No hay datos patrimoniales en este periodo/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Volver a Informes/i }),
    );
    expect(await screen.findByTestId("location-probe")).toHaveTextContent(
      "/reports",
    );
  });

  it("renderiza el dossier completo, usa terminología no fiscal para liquidaciones y dispara window.print()", async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(createJsonResponse(buildFullReportDto(true))),
    );

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-12&blocks=buckets,accounts_savings,vehicles,goals",
    );

    expect(
      await screen.findByRole("heading", {
        name: /Dossier de situación y evolución patrimonial/i,
      }),
    ).toBeInTheDocument();

    // Cabecera, estimados y KPIs
    expect(screen.getByText("FinTrack")).toBeInTheDocument();
    expect(
      screen.getByText("Incluye mes abierto / estimado"),
    ).toBeInTheDocument();
    expect(screen.getByText("142.850,00 €")).toBeInTheDocument();
    expect(screen.getByText("14.820,00 €")).toBeInTheDocument();

    // Bloques base + 4 bloques opcionales
    expect(screen.getByText(/Distribución al cierre/i)).toBeInTheDocument();
    expect(
      screen.getByText("Cubos patrimoniales y riesgo KID"),
    ).toBeInTheDocument();
    expect(screen.getByText(/KID medio ponderado: 3,82 \/ 7/)).toBeInTheDocument();
    expect(screen.getAllByText(/Sin asignar/).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText("Cuentas y evolución del ahorro"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/1 cuenta archivada con actividad/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Resumen de vehículos en cartera"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Estado de objetivos anuales/)).toBeInTheDocument();

    // Nota de vehículo liquidado con terminología no fiscal
    expect(
      screen.getByText(/Amundi MSCI Europe SRI/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/resultado acumulado registrado: \+840,00 €/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/plusvalía realizada/i)).not.toBeInTheDocument();

    // Impresión
    await user.click(
      screen.getByRole("button", { name: /Imprimir \/ Guardar como PDF/i }),
    );
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("monta condicionalmente solo los bloques solicitados en el query param blocks", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(createJsonResponse(buildFullReportDto(true))),
    );

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-12&blocks=buckets,vehicles",
    );

    expect(
      await screen.findByText("Cubos patrimoniales y riesgo KID"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Resumen de vehículos en cartera"),
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Cuentas y evolución del ahorro"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Estado de objetivos anuales/),
    ).not.toBeInTheDocument();
  });
});
