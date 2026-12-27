import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ReportsMetadataResponseDto } from "@/shared/contracts/reports.contract";
import { ReportsPage } from "@/ui/features/reports/ReportsPage";

const METADATA_WITH_DATA: ReportsMetadataResponseDto = {
  currentMonth: "2026-12",
  latestClosedMonth: "2026-11",
  earliestMonth: "2025-01",
  availableYears: [2026, 2025],
  hasData: true,
};

const METADATA_NO_CLOSED: ReportsMetadataResponseDto = {
  currentMonth: "2026-12",
  latestClosedMonth: null,
  earliestMonth: "2026-06",
  availableYears: [2026],
  hasData: true,
};

const METADATA_EMPTY: ReportsMetadataResponseDto = {
  currentMonth: "2026-12",
  latestClosedMonth: null,
  earliestMonth: null,
  availableYears: [2026],
  hasData: false,
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location-probe">
      {location.pathname}
      {location.search}
    </div>
  );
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

function renderReportsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/reports"]}>
        <Routes>
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/reports/executive/print" element={<LocationProbe />} />
          <Route path="/accounts" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ReportsPage — estados, presets, bloques, navegación y descarga Excel", () => {
  it("muestra estado Loading y gestiona estado Error de API con botón Reintentar", async () => {
    const user = userEvent.setup();
    const pending: { resolve: ((response: Response) => void) | null } = {
      resolve: null,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            pending.resolve = resolve;
          }),
      )
      .mockResolvedValueOnce(createJsonResponse(METADATA_WITH_DATA));
    vi.stubGlobal("fetch", fetchMock);

    renderReportsPage();

    expect(
      screen.getByRole("status", { name: /Cargando informes/i }),
    ).toBeInTheDocument();

    pending.resolve?.(
      createJsonResponse(
        {
          code: "INTERNAL_ERROR",
          message: "No se pudieron obtener los metadatos de informes",
        },
        500,
      ),
    );

    expect(
      await screen.findByText(
        "No se pudieron obtener los metadatos de informes",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(
      await screen.findByText("Dossier de situación y evolución"),
    ).toBeInTheDocument();
    expect(screen.getByText("Libro contable y cartera")).toBeInTheDocument();
  });

  it("muestra estado Empty cuando hasData es false y navega con el CTA a /accounts", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(createJsonResponse(METADATA_EMPTY)),
    );

    renderReportsPage();

    expect(
      await screen.findByText(/Todavía no hay datos para generar informes/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Ir a Cuentas y Flujo/i }),
    );

    expect(await screen.findByTestId("location-probe")).toHaveTextContent(
      "/accounts",
    );
  });

  it("permite alternar presets, muestra aviso de fallback sin cierre, valida rango personalizado con Zod y navega con query params exactos", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(createJsonResponse(METADATA_NO_CLOSED)),
    );

    renderReportsPage();

    expect(
      await screen.findByText(/Enero 2026 – Diciembre 2026 \(12 meses\)/i),
    ).toBeInTheDocument();

    // Preset Último mes cerrado sin cierres → fallback al mes actual
    await user.click(
      screen.getByRole("button", { name: "Último mes cerrado" }),
    );
    expect(screen.getByText(/Diciembre 2026 \(1 mes\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Aún no hay meses cerrados/i),
    ).toBeInTheDocument();

    // Preset Trimestre
    await user.click(screen.getByRole("button", { name: "Trimestre" }));
    expect(
      screen.getByText(/Octubre 2026 – Diciembre 2026 \(3 meses\)/i),
    ).toBeInTheDocument();

    // Preset Personalizado + validación Zod de rango invertido
    await user.click(screen.getByRole("button", { name: "Personalizado" }));
    const fromInput = screen.getByLabelText("Desde");
    const toInput = screen.getByLabelText("Hasta");
    const openPrintButton = screen.getByRole("button", {
      name: /Abrir vista previa e imprimir PDF/i,
    });

    await user.clear(fromInput);
    await user.type(fromInput, "2026-10");
    await user.clear(toInput);
    await user.type(toInput, "2026-04");

    expect(
      screen.getByText(/El mes inicial no puede ser posterior al mes final/i),
    ).toBeInTheDocument();
    expect(fromInput).toHaveAttribute("aria-invalid", "true");
    expect(openPrintButton).toBeDisabled();

    // Corregir a rango válido y desmarcar el bloque de objetivos
    await user.clear(fromInput);
    await user.type(fromInput, "2026-06");
    await user.clear(toInput);
    await user.type(toInput, "2026-10");

    expect(openPrintButton).toBeEnabled();
    expect(
      screen.getByText(/Junio 2026 – Octubre 2026 \(5 meses\)/i),
    ).toBeInTheDocument();

    const goalsCheckbox = screen.getByRole("checkbox", {
      name: /Estado de objetivos anuales/i,
    });
    expect(goalsCheckbox).toBeChecked();
    await user.click(goalsCheckbox);
    expect(goalsCheckbox).not.toBeChecked();

    await user.click(openPrintButton);

    expect(await screen.findByTestId("location-probe")).toHaveTextContent(
      "/reports/executive/print?fromMonth=2026-06&toMonth=2026-10&blocks=buckets%2Caccounts_savings%2Cvehicles",
    );
  });

  it("descarga el libro Excel vía Blob con cabeceras de seguridad, estado de carga y manejo de error de API", async () => {
    const user = userEvent.setup();
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:http://localhost/fintrack-xlsx");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    const pendingDownload: { resolve: ((response: Response) => void) | null } =
      { resolve: null };

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/reports/metadata") {
        return createJsonResponse(METADATA_WITH_DATA);
      }
      if (url.startsWith("/api/reports/ledger.xlsx")) {
        return new Promise<Response>((resolve) => {
          pendingDownload.resolve = resolve;
        });
      }
      return createJsonResponse(
        { code: "NOT_FOUND", message: "No encontrado" },
        404,
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderReportsPage();

    expect(await screen.findByText("1. Resumen")).toBeInTheDocument();
    expect(screen.getByText("8. Cubos y rebalanceo")).toBeInTheDocument();

    const downloadButton = screen.getByRole("button", {
      name: /Descargar libro Excel/i,
    });
    await user.click(downloadButton);

    await waitFor(() => {
      expect(downloadButton).toBeDisabled();
    });

    pendingDownload.resolve?.(
      new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition":
            'attachment; filename="fintrack-libro-contable-2026-12.xlsx"',
        },
      }),
    );

    await waitFor(() => {
      expect(downloadButton).toBeEnabled();
    });

    const ledgerCall = fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith("/api/reports/ledger.xlsx"),
    );
    expect(ledgerCall?.[0]).toBe("/api/reports/ledger.xlsx?asOfMonth=2026-12");
    const ledgerHeaders = new Headers(ledgerCall?.[1]?.headers);
    expect(ledgerHeaders.get("X-Cierre-Client")).toBe("web");

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
      "blob:http://localhost/fintrack-xlsx",
    );

    // Segundo intento fallido: muestra InlineBanner con ApiClientError.message
    fetchMock.mockImplementationOnce(async () =>
      createJsonResponse(
        {
          code: "INTERNAL_ERROR",
          message: "No se pudo generar el libro Excel",
        },
        500,
      ),
    );

    await user.click(downloadButton);

    expect(
      await screen.findByText("No se pudo generar el libro Excel"),
    ).toBeInTheDocument();
  });
});
