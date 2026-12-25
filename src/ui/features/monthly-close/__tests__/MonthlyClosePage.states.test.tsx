import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type ListAccountsResponseDto } from "@/shared/contracts/accounts.contract";
import {
  type CloseEmptyMonthResponseDto,
  type GetMonthlyCloseDraftResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import { type ListVehiclesResponseDto } from "@/shared/contracts/vehicles.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { MonthlyClosePage } from "@/ui/features/monthly-close/MonthlyClosePage";
import {
  SAMPLE_DRAFT,
  EMPTY_DRAFT,
  createJsonResponse,
  installMonthlyCloseTestPolyfills,
} from "./fixtures/monthly-close-page.fixtures";
import userEvent from "@testing-library/user-event";

beforeAll(() => {
  installMonthlyCloseTestPolyfills();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/monthly-close"]}>
        <Routes>
          <Route path="/monthly-close" element={<MonthlyClosePage />} />
          <Route
            path="/accounts"
            element={<div>Destino Cuentas y Flujo</div>}
          />
          <Route path="/portfolio" element={<div>Destino Cartera</div>} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("MonthlyClosePage (estados Loading, Empty, Error y meses saltados)", () => {
  it("muestra estado Loading (TableSkeleton) mientras carga el borrador", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(() => new Promise(() => {})),
    );

    renderPage();

    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
  });

  it("muestra estado Empty si no existen cuentas ni vehículos y navega a /accounts", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => createJsonResponse(EMPTY_DRAFT)),
    );

    renderPage();

    expect(
      await screen.findByText(/Aún no tienes cuentas ni vehículos activos/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Ir a Cuentas y Flujo/i }),
    );

    expect(
      await screen.findByText("Destino Cuentas y Flujo"),
    ).toBeInTheDocument();
  });

  it("muestra estado Error al fallar el borrador y permite reintentar", async () => {
    const user = userEvent.setup();
    let draftCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.startsWith("/api/monthly-close/draft")) {
          draftCalls += 1;
          if (draftCalls === 1) {
            return createJsonResponse(
              {
                code: "INTERNAL_ERROR",
                message: "Base de datos bloqueada temporalmente.",
              },
              500,
            );
          }
          return createJsonResponse(SAMPLE_DRAFT);
        }
        if (url.startsWith("/api/accounts")) {
          return createJsonResponse({
            accounts: [],
            totalActiveBalanceCents: 0,
          } satisfies ListAccountsResponseDto);
        }
        if (url.startsWith("/api/vehicles")) {
          return createJsonResponse({
            vehicles: [],
            totalActiveValueCents: 0,
            availableInstitutions: [],
          } satisfies ListVehiclesResponseDto);
        }
        return createJsonResponse({}, 404);
      }),
    );

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Base de datos bloqueada temporalmente.",
    );

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(
      await screen.findByText(/Cierre Mensual — Noviembre 2026/i),
    ).toBeInTheDocument();
    expect(draftCalls).toBe(2);
  });

  it("renderiza el aviso de meses saltados y permite cerrar el mes saltado sin actividad", async () => {
    const user = userEvent.setup();
    let closedEmptyPayload: Record<string, unknown> | null = null;
    let isOctClosed = false;

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();

        if (url.startsWith("/api/monthly-close/draft")) {
          return createJsonResponse({
            ...SAMPLE_DRAFT,
            skippedMonths: isOctClosed ? [] : ["2026-10"],
          } satisfies GetMonthlyCloseDraftResponseDto);
        }

        if (
          url === "/api/monthly-close/close-empty" &&
          init?.method === "POST"
        ) {
          closedEmptyPayload = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          isOctClosed = true;
          return createJsonResponse({
            yearMonth: "2026-10",
            closedAccountsCount: 1,
            carriedValuationsCount: 1,
          } satisfies CloseEmptyMonthResponseDto);
        }

        return createJsonResponse({}, 404);
      }),
    );

    renderPage();

    const closeEmptyBtn = await screen.findByRole("button", {
      name: /Cerrar Octubre 2026 sin actividad/i,
    });
    expect(closeEmptyBtn).toBeInTheDocument();

    await user.click(closeEmptyBtn);

    await waitFor(() => {
      expect(closedEmptyPayload).toEqual({ yearMonth: "2026-10" });
    });

    await waitFor(() => {
      expect(
        screen.queryByRole("button", {
          name: /Cerrar Octubre 2026 sin actividad/i,
        }),
      ).not.toBeInTheDocument();
    });
  });
});
