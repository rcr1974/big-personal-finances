import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ListAccountsResponseDto } from "@/shared/contracts/accounts.contract";
import type { GetDashboardSnapshotResponseDto } from "@/shared/contracts/dashboard.contract";
import type { GoalDto } from "@/shared/contracts/goals.contract";
import type { ListVehiclesResponseDto } from "@/shared/contracts/vehicles.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { DashboardPage } from "@/ui/features/dashboard/DashboardPage";

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const GOAL_EXCEEDED: GoalDto = {
  id: "11111111-1111-4111-8111-111111111111",
  year: 2026,
  name: "Techo de gasto anual",
  type: "spending_cap",
  scope: "global",
  scopeIds: [],
  scopeLabels: ["Global"],
  targetCents: 2400000,
  priorAccumulatedCents: 0,
  currentCents: 2520000,
  remainingCents: 0,
  progressRatio: 1.05,
  expectedPaceRatio: 11 / 12,
  projectedYearEndCents: 2749091,
  status: "exceeded",
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

const GOAL_ON_TRACK: GoalDto = {
  id: "22222222-2222-4222-8222-222222222222",
  year: 2026,
  name: "Aportar 12.000 € a Fondos",
  type: "annual_savings",
  scope: "vehicle_types",
  scopeIds: ["fund"],
  scopeLabels: ["Fondo de inversión"],
  targetCents: 1200000,
  priorAccumulatedCents: 0,
  currentCents: 1100000,
  remainingCents: 100000,
  progressRatio: 1100000 / 1200000,
  expectedPaceRatio: 11 / 12,
  projectedYearEndCents: 1200000,
  status: "on_track",
  createdAt: "2026-01-02T10:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

const POPULATED_SNAPSHOT: GetDashboardSnapshotResponseDto = {
  asOfMonth: "2026-12",
  range: "1y",
  hasData: true,
  pendingCloseMonth: "2026-11",
  kpis: {
    netWorthCents: 14285000,
    netWorthMoMDeltaCents: 245000,
    netWorthMoMDeltaRatio: 0.01745,
    hasEstimatedValues: true,
    liquidityCents: 2431000,
    liquidityShareRatio: 0.170178,
    portfolioCents: 11854000,
    portfolioGainLossCents: 1854000,
    portfolioGainLossRatio: 0.1854,
    monthlySavingsCents: 128000,
    savingsRateRatio: 0.3422,
    savingsReferenceMonth: "2026-11",
    isSavingsMonthClosed: true,
  },
  netWorthHistory: [
    {
      yearMonth: "2026-11",
      liquidityCents: 2300000,
      portfolioCents: 11740000,
      netWorthCents: 14040000,
      isEstimated: false,
    },
    {
      yearMonth: "2026-12",
      liquidityCents: 2431000,
      portfolioCents: 11854000,
      netWorthCents: 14285000,
      isEstimated: true,
    },
  ],
  distribution: {
    totalPositiveAssetsCents: 14285000,
    byAssetType: [
      {
        key: "fund",
        label: "Fondos de inversión",
        amountCents: 7842000,
        shareRatio: 0.548967,
      },
      {
        key: "liquidity",
        label: "Liquidez",
        amountCents: 2431000,
        shareRatio: 0.170178,
      },
      {
        key: "etf",
        label: "ETFs",
        amountCents: 2212000,
        shareRatio: 0.154848,
      },
      {
        key: "pension_plan",
        label: "Planes de pensiones",
        amountCents: 1800000,
        shareRatio: 0.126006,
      },
    ],
    byInstitution: [
      {
        key: "MyInvestor",
        label: "MyInvestor",
        amountCents: 7842000,
        shareRatio: 0.548967,
      },
      {
        key: "ING",
        label: "ING",
        amountCents: 2431000,
        shareRatio: 0.170178,
      },
      {
        key: "Interactive Brokers",
        label: "Interactive Brokers",
        amountCents: 2212000,
        shareRatio: 0.154848,
      },
      {
        key: "Indexa Capital",
        label: "Indexa Capital",
        amountCents: 1800000,
        shareRatio: 0.126006,
      },
    ],
  },
  goalsPulse: {
    year: 2026,
    totalGoalsCount: 5,
    topGoals: [GOAL_EXCEEDED, GOAL_ON_TRACK],
  },
  accountsSummary: [
    {
      accountId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      name: "Cuenta Nómina",
      institution: "ING",
      type: "checking",
      closingBalanceCents: 1248000,
      isClosed: true,
    },
    {
      accountId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      name: "Cuenta Remunerada",
      institution: "Trade Republic",
      type: "savings",
      closingBalanceCents: 1183000,
      isClosed: false,
    },
  ],
};

const EMPTY_SNAPSHOT: GetDashboardSnapshotResponseDto = {
  asOfMonth: "2026-12",
  range: "1y",
  hasData: false,
  pendingCloseMonth: null,
  kpis: {
    netWorthCents: 0,
    netWorthMoMDeltaCents: null,
    netWorthMoMDeltaRatio: null,
    hasEstimatedValues: false,
    liquidityCents: 0,
    liquidityShareRatio: null,
    portfolioCents: 0,
    portfolioGainLossCents: 0,
    portfolioGainLossRatio: null,
    monthlySavingsCents: 0,
    savingsRateRatio: null,
    savingsReferenceMonth: null,
    isSavingsMonthClosed: false,
  },
  netWorthHistory: [],
  distribution: {
    totalPositiveAssetsCents: 0,
    byAssetType: [],
    byInstitution: [],
  },
  goalsPulse: {
    year: 2026,
    totalGoalsCount: 0,
    topGoals: [],
  },
  accountsSummary: [],
};

const SAMPLE_ACCOUNTS: ListAccountsResponseDto = {
  accounts: [],
  totalActiveBalanceCents: 0,
};

const SAMPLE_VEHICLES: ListVehiclesResponseDto = {
  vehicles: [],
  totalActiveValueCents: 0,
  availableInstitutions: [],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderDashboard(initialEntries: string[] = ["/"]) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/accounts" element={<div>Pantalla Cuentas</div>} />
          <Route path="/settings" element={<div>Pantalla Ajustes</div>} />
          <Route
            path="/monthly-close"
            element={<div>Pantalla Cierre Mensual</div>}
          />
          <Route path="/goals" element={<div>Pantalla Objetivos</div>} />
        </Routes>
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  );
}

describe("DashboardPage", () => {
  it("muestra estado Loading con skeletons en KPIs, gráfica y bloques mientras carga GET /api/dashboard", () => {
    const fetchMock = vi.fn<typeof fetch>(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);

    renderDashboard();

    expect(screen.getAllByLabelText("Cargando indicador")).toHaveLength(4);
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Cargando distribución patrimonial"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Cargando pulso de objetivos"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
  });

  it("muestra estado Error con mensaje exacto del servidor y permite reintentar", async () => {
    const user = userEvent.setup();
    let attempts = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/dashboard")) {
        attempts += 1;
        if (attempts === 1) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "No se pudo calcular el resumen patrimonial",
            },
            500,
          );
        }
        return createJsonResponse(POPULATED_SNAPSHOT);
      }
      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(SAMPLE_ACCOUNTS);
      }
      return createJsonResponse(SAMPLE_VEHICLES);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDashboard();

    expect(
      await screen.findByText("No se pudo calcular el resumen patrimonial"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();
  });

  it("muestra EmptyState de bienvenida cuando hasData es false con accesos a /accounts y /settings", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/dashboard")) {
        return createJsonResponse(EMPTY_SNAPSHOT);
      }
      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(SAMPLE_ACCOUNTS);
      }
      return createJsonResponse(SAMPLE_VEHICLES);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDashboard();

    expect(
      await screen.findByText("Empieza a construir tu foto patrimonial"),
    ).toBeInTheDocument();

    const settingsLink = screen.getByRole("link", {
      name: "Ir a Ajustes para cargar datos demo",
    });
    expect(settingsLink).toHaveAttribute("href", "/settings");

    await user.click(
      screen.getByRole("button", { name: "+ Añadir primera cuenta" }),
    );
    expect(await screen.findByText("Pantalla Cuentas")).toBeInTheDocument();
  });

  it("renderiza los 4 KPIs en es-ES, aviso de pendingCloseMonth, gráficas, pulso de objetivos, cuentas activas y cambio de rango", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/dashboard")) {
        const parsed = new URL(url, "http://localhost");
        const range = parsed.searchParams.get("range");
        return createJsonResponse({
          ...POPULATED_SNAPSHOT,
          range: range === "6m" ? "6m" : "1y",
        });
      }
      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(SAMPLE_ACCOUNTS);
      }
      return createJsonResponse(SAMPLE_VEHICLES);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDashboard();

    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();

    // Cabecera y aviso de cierre pendiente
    expect(
      screen.getByRole("heading", { name: "Resumen patrimonial" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Diciembre 2026").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText(/Cierre mensual pendiente/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Todavía hay cuentas o valoraciones sin cerrar en el mes anterior/i,
      ),
    ).toBeInTheDocument();
    const closeLink = screen.getByRole("link", {
      name: "Ir a Cierre Mensual",
    });
    expect(closeLink).toHaveAttribute("href", "/monthly-close");

    // Mientras el drawer está cerrado no debe consultar /api/accounts ni /api/vehicles
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).startsWith("/api/accounts")),
    ).toBe(false);
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).startsWith("/api/vehicles")),
    ).toBe(false);

    // 4 KPIs formateados en es-ES con tabular-nums
    expect(screen.getAllByText("142.850,00 €")[0]).toHaveClass("tabular-nums");
    expect(screen.getByText("+1,7%")).toBeInTheDocument();
    expect(screen.getByText("Est.")).toBeInTheDocument();
    expect(screen.getByText("+2.450,00 € vs. mes anterior")).toBeInTheDocument();

    expect(screen.getAllByText("24.310,00 €")[0]).toHaveClass("tabular-nums");
    expect(screen.getByText("17,0% del patrimonio")).toBeInTheDocument();

    expect(screen.getByText("118.540,00 €")).toHaveClass("tabular-nums");
    expect(screen.getByText("+18,5%")).toBeInTheDocument();
    expect(screen.getByText("+18.540,00 € acumulado")).toBeInTheDocument();

    expect(screen.getByText("+1.280,00 €")).toHaveClass("tabular-nums");
    expect(screen.getByText("34,2%")).toBeInTheDocument();
    expect(screen.getByText("Noviembre 2026")).toBeInTheDocument();

    // Pulso de objetivos (topGoals + enlace /goals)
    expect(screen.getByText("Techo de gasto anual")).toBeInTheDocument();
    expect(screen.getByText("Aportar 12.000 € a Fondos")).toBeInTheDocument();
    expect(screen.getAllByRole("progressbar")).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: /Ver todos \(5\)/i }),
    ).toHaveAttribute("href", "/goals");

    // Cuentas activas + enlace /accounts
    expect(screen.getByText("12.480,00 €")).toHaveClass("tabular-nums");
    expect(screen.getByText("11.830,00 €")).toHaveClass("tabular-nums");
    expect(screen.getByText("Cerrado")).toBeInTheDocument();
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver flujo/i })).toHaveAttribute(
      "href",
      "/accounts",
    );

    // Cambio en memoria Por tipo -> Por entidad sin nuevas peticiones de dashboard
    const dashboardCallsBefore = fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith("/api/dashboard"),
    ).length;

    await user.click(screen.getByRole("button", { name: "Por entidad" }));
    expect(screen.getByText("MyInvestor")).toBeInTheDocument();

    const dashboardCallsAfterToggle = fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith("/api/dashboard"),
    ).length;
    expect(dashboardCallsAfterToggle).toBe(dashboardCallsBefore);

    // Cambio de rango en Gráfica 1 dispara nueva consulta GET /api/dashboard?range=6m
    await user.click(screen.getByRole("button", { name: "6M" }));

    await waitFor(() => {
      const requested6m = fetchMock.mock.calls.some(
        ([url]) => String(url) === "/api/dashboard?range=6m",
      );
      expect(requested6m).toBe(true);
    });
  });

  it("permite abrir TransactionDrawer desde '+ Añadir movimiento', carga catálogos bajo demanda, invalida dashboard al guardar y oculta el aviso si pendingCloseMonth es null", async () => {
    const user = userEvent.setup();
    let dashboardFetches = 0;

    const activeAccounts: ListAccountsResponseDto = {
      accounts: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          name: "Cuenta Nómina",
          institution: "ING",
          type: "checking",
          initialBalanceCents: 1000000,
          currentBalanceCents: 1000000,
          startMonth: "2026-01",
          bucketKey: null,
          kidRiskLevel: null,
          hasHistory: false,
          archivedAt: null,
          createdAt: "2026-01-01T10:00:00.000Z",
          updatedAt: "2026-01-01T10:00:00.000Z",
        },
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          name: "Cuenta Remunerada",
          institution: "Trade Republic",
          type: "savings",
          initialBalanceCents: 500000,
          currentBalanceCents: 500000,
          startMonth: "2026-01",
          bucketKey: null,
          kidRiskLevel: null,
          hasHistory: false,
          archivedAt: null,
          createdAt: "2026-01-01T10:00:00.000Z",
          updatedAt: "2026-01-01T10:00:00.000Z",
        },
      ],
      totalActiveBalanceCents: 1500000,
    };

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.startsWith("/api/dashboard")) {
        dashboardFetches += 1;
        return createJsonResponse({
          ...POPULATED_SNAPSHOT,
          pendingCloseMonth: null,
          goalsPulse: {
            year: 2026,
            totalGoalsCount: 0,
            topGoals: [],
          },
          accountsSummary: [],
        } satisfies GetDashboardSnapshotResponseDto);
      }
      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(activeAccounts);
      }
      if (url.startsWith("/api/vehicles")) {
        return createJsonResponse(SAMPLE_VEHICLES);
      }
      if (url === "/api/transactions" && init?.method === "POST") {
        return createJsonResponse(
          {
            id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            date: "2026-12-10",
            yearMonth: "2026-12",
            type: "transfer",
            sourceAccountId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            sourceAccountName: "Cuenta Nómina",
            targetAccountId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            targetAccountName: "Cuenta Remunerada",
            sourceVehicleId: null,
            sourceVehicleName: null,
            targetVehicleId: null,
            targetVehicleName: null,
            amountCents: 10000,
            isFullLiquidation: false,
            notes: null,
            createdAt: "2026-12-10T10:00:00.000Z",
          },
          201,
        );
      }
      return createJsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDashboard();

    expect(
      await screen.findByText("Sin objetivos definidos para 2026"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Cierre mensual pendiente/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Sin cuentas activas todavía")).toBeInTheDocument();

    // No debe cargar cuentas/vehículos antes de abrir el drawer
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).startsWith("/api/accounts")),
    ).toBe(false);
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).startsWith("/api/vehicles")),
    ).toBe(false);

    await user.click(
      screen.getByRole("button", { name: /Añadir movimiento/i }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Nueva Transacción" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).startsWith("/api/accounts"),
        ),
      ).toBe(true);
    });

    // Seleccionar cuenta origen, destino, importe y enviar
    const comboboxes = screen.getAllByRole("combobox");
    await user.click(comboboxes[0]!);
    await user.click(
      await screen.findByRole("option", { name: "Cuenta Nómina — ING" }),
    );

    await user.click(comboboxes[1]!);
    await user.click(
      await screen.findByRole("option", {
        name: "Cuenta Remunerada — Trade Republic",
      }),
    );

    const amountInput = screen.getByLabelText(/Importe/i);
    await user.clear(amountInput);
    await user.type(amountInput, "100,00");

    const dashboardFetchesBeforeSubmit = dashboardFetches;
    await user.click(
      screen.getByRole("button", { name: /Guardar movimiento/i }),
    );

    await waitFor(() => {
      expect(dashboardFetches).toBeGreaterThan(dashboardFetchesBeforeSubmit);
    });
  });

  it("muestra estados límite de KPIs: sin mes previo, ahorro negativo en curso y sin flujos registrados", async () => {
    let callCount = 0;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/dashboard")) {
        callCount += 1;
        if (callCount === 1) {
          return createJsonResponse({
            ...POPULATED_SNAPSHOT,
            pendingCloseMonth: null,
            kpis: {
              ...POPULATED_SNAPSHOT.kpis,
              netWorthMoMDeltaCents: null,
              netWorthMoMDeltaRatio: null,
              hasEstimatedValues: false,
              liquidityShareRatio: null,
              monthlySavingsCents: -35000,
              savingsRateRatio: -0.15,
              savingsReferenceMonth: "2026-12",
              isSavingsMonthClosed: false,
            },
          } satisfies GetDashboardSnapshotResponseDto);
        }
        return createJsonResponse({
          ...POPULATED_SNAPSHOT,
          pendingCloseMonth: null,
          kpis: {
            ...POPULATED_SNAPSHOT.kpis,
            monthlySavingsCents: 0,
            savingsRateRatio: null,
            savingsReferenceMonth: null,
            isSavingsMonthClosed: false,
          },
        } satisfies GetDashboardSnapshotResponseDto);
      }
      return createJsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderDashboard();

    expect(
      await screen.findByText("Sin mes anterior de referencia"),
    ).toBeInTheDocument();
    expect(screen.getByText("Sin patrimonio positivo")).toBeInTheDocument();
    expect(screen.getByText("-350,00 €")).toHaveClass("text-negative");
    expect(screen.getByText("Diciembre 2026 (en curso)")).toBeInTheDocument();

    // Cambiar rango para recibir el segundo snapshot sin flujos registrados
    await user.click(screen.getByRole("button", { name: "6M" }));
    expect(
      await screen.findByText("Sin flujos registrados todavía"),
    ).toBeInTheDocument();
  });
});
