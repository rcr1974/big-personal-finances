import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AccountDto,
  ListAccountsResponseDto,
} from "@/shared/contracts/accounts.contract";
import type {
  GetMonthlyFlowsHistoryResponseDto,
  GetMonthlyFlowsResponseDto,
} from "@/shared/contracts/monthly-flows.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { AccountsPage } from "@/ui/features/accounts/AccountsPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ACTIVE_ACCOUNT: AccountDto = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Cuenta Nómina",
  institution: "ING",
  type: "checking",
  initialBalanceCents: 443000,
  currentBalanceCents: 485000,
  startMonth: "2026-01",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const NEGATIVE_ACCOUNT: AccountDto = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Efectivo Bróker",
  institution: "Interactive Brokers",
  type: "broker_cash",
  initialBalanceCents: -12050,
  currentBalanceCents: -12050,
  startMonth: "2026-03",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2026-03-01T10:00:00.000Z",
  updatedAt: "2026-03-01T10:00:00.000Z",
};

const ARCHIVED_ACCOUNT: AccountDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Cuenta Antigua",
  institution: "BBVA",
  type: "savings",
  initialBalanceCents: 0,
  currentBalanceCents: 0,
  startMonth: "2025-06",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: "2026-02-15T12:00:00.000Z",
  createdAt: "2025-06-01T10:00:00.000Z",
  updatedAt: "2026-02-15T12:00:00.000Z",
};

const SAMPLE_FLOWS: GetMonthlyFlowsResponseDto = {
  yearMonth: "2026-11",
  rows: [
    {
      accountId: ACTIVE_ACCOUNT.id,
      accountName: ACTIVE_ACCOUNT.name,
      institution: ACTIVE_ACCOUNT.institution,
      accountType: ACTIVE_ACCOUNT.type,
      isArchived: false,
      yearMonth: "2026-11",
      openingBalanceCents: 443000,
      incomeCents: 385000,
      expenseCents: 218000,
      netCapitalMovementsCents: -124550,
      adjustmentCents: -450,
      closingBalanceCents: 485000,
      isClosed: false,
    },
  ],
  totals: {
    openingBalanceCents: 443000,
    incomeCents: 385000,
    expenseCents: 218000,
    netCapitalMovementsCents: -124550,
    adjustmentCents: -450,
    closingBalanceCents: 485000,
    netSavingsCents: 167000,
    savingsRateRatio: 0.433766,
  },
  isMonthClosed: false,
};

const EMPTY_HISTORY: GetMonthlyFlowsHistoryResponseDto = {
  range: "1y",
  points: [],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderAccountsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AccountsPage />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AccountsPage", () => {
  it("abre por defecto en la pestaña Flujo Mensual conectada a la API real y permite pasar al Catálogo", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes("/api/monthly-flows/history")) {
          return createJsonResponse(EMPTY_HISTORY);
        }
        if (url.includes("/api/monthly-flows")) {
          return createJsonResponse(SAMPLE_FLOWS);
        }
        return createJsonResponse({
          accounts: [ACTIVE_ACCOUNT],
          totalActiveBalanceCents: 485000,
        } satisfies ListAccountsResponseDto);
      }),
    );

    renderAccountsPage();

    expect(
      screen.getByRole("tab", { name: "Flujo Mensual" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("Desglose por cuenta")).toBeInTheDocument();
    expect(screen.getByText("Cuenta Nómina")).toBeInTheDocument();
    expect(
      screen.getByText("Evolución de ingresos, gastos y ahorro"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Catálogo de Cuentas" }));
    expect(await screen.findByText("Catálogo de cuentas")).toBeInTheDocument();
  });

  it("muestra estado Loading (TableSkeleton) mientras carga la lista de cuentas en Catálogo", async () => {
    const user = userEvent.setup();
    const pendingFetch = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", pendingFetch);

    renderAccountsPage();

    await user.click(screen.getByRole("tab", { name: "Catálogo de Cuentas" }));
    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
  });

  it("muestra estado Empty en Catálogo con CTA '+ Añadir primera cuenta' que abre el drawer", async () => {
    const user = userEvent.setup();
    const emptyResponse: ListAccountsResponseDto = {
      accounts: [],
      totalActiveBalanceCents: 0,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes("/api/monthly-flows/history")) {
          return createJsonResponse(EMPTY_HISTORY);
        }
        if (url.includes("/api/monthly-flows")) {
          return createJsonResponse({
            ...SAMPLE_FLOWS,
            rows: [],
          } satisfies GetMonthlyFlowsResponseDto);
        }
        return createJsonResponse(emptyResponse);
      }),
    );

    renderAccountsPage();

    await user.click(screen.getByRole("tab", { name: "Catálogo de Cuentas" }));

    expect(
      await screen.findByText("Aún no has añadido ninguna cuenta"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /\+ Añadir primera cuenta/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Nueva cuenta" }),
    ).toBeInTheDocument();
  });

  it("muestra estado Error en Catálogo con mensaje del servidor y permite reintentar", async () => {
    const user = userEvent.setup();
    let accountsAttempts = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/api/settings/catalog-options")) {
        return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
      }
      if (url.includes("/api/monthly-flows/history")) {
        return createJsonResponse(EMPTY_HISTORY);
      }
      if (url.includes("/api/monthly-flows")) {
        return createJsonResponse(SAMPLE_FLOWS);
      }
      accountsAttempts += 1;
      if (accountsAttempts === 1) {
        return createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "No se pudo consultar la base de datos local",
          },
          500,
        );
      }
      return createJsonResponse({
        accounts: [ACTIVE_ACCOUNT],
        totalActiveBalanceCents: 485000,
      } satisfies ListAccountsResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAccountsPage();

    await user.click(screen.getByRole("tab", { name: "Catálogo de Cuentas" }));

    expect(
      await screen.findByText("No se pudo consultar la base de datos local"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();
    expect(accountsAttempts).toBe(2);
  });

  it("renderiza cuentas formateadas, saldo negativo en rojo y filtro de archivadas en Catálogo", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/api/monthly-flows/history")) {
        return createJsonResponse(EMPTY_HISTORY);
      }
      if (url.includes("/api/monthly-flows")) {
        return createJsonResponse(SAMPLE_FLOWS);
      }
      if (url.includes("includeArchived=true")) {
        return createJsonResponse({
          accounts: [ACTIVE_ACCOUNT, NEGATIVE_ACCOUNT, ARCHIVED_ACCOUNT],
          totalActiveBalanceCents: 472950,
        } satisfies ListAccountsResponseDto);
      }

      return createJsonResponse({
        accounts: [ACTIVE_ACCOUNT, NEGATIVE_ACCOUNT],
        totalActiveBalanceCents: 472950,
      } satisfies ListAccountsResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAccountsPage();

    await user.click(screen.getByRole("tab", { name: "Catálogo de Cuentas" }));

    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();
    expect(screen.getByText("ING")).toBeInTheDocument();
    expect(screen.getByText("Corriente")).toBeInTheDocument();
    expect(screen.getByText("Ene 26")).toBeInTheDocument();
    expect(screen.getByText("4.850,00 €")).toBeInTheDocument();

    const negativeAmount = screen.getByText("-120,50 €");
    expect(negativeAmount).toHaveClass("text-negative", "tabular-nums");
    expect(screen.getAllByText("4.729,50 €").length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole("switch", { name: "Mostrar archivadas" }));

    expect(await screen.findByText("Cuenta Antigua")).toBeInTheDocument();
    expect(screen.getByText("Archivada")).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes("includeArchived=true"),
      ),
    ).toBe(true);
  });

  it("muestra error exacto 409 ZERO_BALANCE_REQUIRED al archivar cuenta con saldo distinto de cero", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes("/api/monthly-flows/history")) {
        return createJsonResponse(EMPTY_HISTORY);
      }
      if (url.includes("/api/monthly-flows")) {
        return createJsonResponse(SAMPLE_FLOWS);
      }
      if (url.endsWith("/archive") && init?.method === "POST") {
        return createJsonResponse(
          {
            code: "ZERO_BALANCE_REQUIRED",
            message:
              "Para archivar la cuenta el saldo actual debe ser 0,00 € (actual: 4.850,00 €).",
            details: { currentBalanceCents: 485000 },
          },
          409,
        );
      }
      return createJsonResponse({
        accounts: [ACTIVE_ACCOUNT],
        totalActiveBalanceCents: 485000,
      } satisfies ListAccountsResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAccountsPage();

    await user.click(screen.getByRole("tab", { name: "Catálogo de Cuentas" }));
    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Acciones de Cuenta Nómina" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Archivar" }));

    expect(
      await screen.findByText("¿Archivar «Cuenta Nómina»?"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archivar cuenta" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Para archivar la cuenta el saldo actual debe ser 0,00 € (actual: 4.850,00 €).",
    );
  });

  it("deshabilita Eliminar cuando hasHistory=true y permite eliminar físicamente cuando hasHistory=false", async () => {
    const user = userEvent.setup();
    let deleted = false;
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes("/api/monthly-flows/history")) {
        return createJsonResponse(EMPTY_HISTORY);
      }
      if (url.includes("/api/monthly-flows")) {
        return createJsonResponse(SAMPLE_FLOWS);
      }
      if (init?.method === "DELETE" && url.includes(NEGATIVE_ACCOUNT.id)) {
        deleted = true;
        return new Response(null, { status: 204 });
      }

      return createJsonResponse({
        accounts: deleted
          ? [ACTIVE_ACCOUNT]
          : [ACTIVE_ACCOUNT, NEGATIVE_ACCOUNT],
        totalActiveBalanceCents: deleted ? 485000 : 472950,
      } satisfies ListAccountsResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAccountsPage();

    await user.click(screen.getByRole("tab", { name: "Catálogo de Cuentas" }));
    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Acciones de Cuenta Nómina" }),
    );
    const disabledDelete = await screen.findByRole("menuitem", {
      name: /Eliminar/i,
    });
    expect(disabledDelete).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");

    await user.click(
      screen.getByRole("button", { name: "Acciones de Efectivo Bróker" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Eliminar" }));

    expect(
      await screen.findByText("¿Eliminar «Efectivo Bróker»?"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Eliminar cuenta" }));

    await waitFor(() => {
      expect(screen.queryByText("Efectivo Bróker")).not.toBeInTheDocument();
    });
  });

  it("permite reactivar una cuenta archivada desde el menú de acciones", async () => {
    const user = userEvent.setup();
    let reactivated = false;
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes("/api/monthly-flows/history")) {
        return createJsonResponse(EMPTY_HISTORY);
      }
      if (url.includes("/api/monthly-flows")) {
        return createJsonResponse(SAMPLE_FLOWS);
      }
      if (url.endsWith("/unarchive") && init?.method === "POST") {
        reactivated = true;
        return createJsonResponse({
          ...ARCHIVED_ACCOUNT,
          archivedAt: null,
        } satisfies AccountDto);
      }

      if (url.includes("includeArchived=true")) {
        return createJsonResponse({
          accounts: [
            ACTIVE_ACCOUNT,
            reactivated
              ? { ...ARCHIVED_ACCOUNT, archivedAt: null }
              : ARCHIVED_ACCOUNT,
          ],
          totalActiveBalanceCents: 485000,
        } satisfies ListAccountsResponseDto);
      }

      return createJsonResponse({
        accounts: [ACTIVE_ACCOUNT],
        totalActiveBalanceCents: 485000,
      } satisfies ListAccountsResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAccountsPage();

    await user.click(screen.getByRole("tab", { name: "Catálogo de Cuentas" }));
    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Mostrar archivadas" }));
    expect(await screen.findByText("Cuenta Antigua")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Acciones de Cuenta Antigua" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Reactivar" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("Archivada")).not.toBeInTheDocument();
    });
  });
});
