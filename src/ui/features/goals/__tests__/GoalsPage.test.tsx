import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ListAccountsResponseDto } from "@/shared/contracts/accounts.contract";
import type {
  GetAnnualGoalsResponseDto,
  GoalDto,
} from "@/shared/contracts/goals.contract";
import type { ListVehiclesResponseDto } from "@/shared/contracts/vehicles.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { GoalsPage } from "@/ui/features/goals/GoalsPage";

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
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

const CURRENT_YEAR = new Date().getFullYear();

const SAVINGS_GOAL: GoalDto = {
  id: "11111111-1111-4111-8111-111111111111",
  year: CURRENT_YEAR,
  name: "Aportar 12.000 € a Fondos y ETFs",
  type: "annual_savings",
  scope: "vehicle_types",
  scopeIds: ["fund", "etf"],
  scopeLabels: ["Fondo de inversión", "ETF"],
  targetCents: 1200000,
  priorAccumulatedCents: 0,
  currentCents: 1150000,
  remainingCents: 50000,
  progressRatio: 1150000 / 1200000,
  expectedPaceRatio: 11 / 12,
  projectedYearEndCents: 1254545,
  status: "ahead",
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

const NET_WORTH_GOAL: GoalDto = {
  id: "22222222-2222-4222-8222-222222222222",
  year: CURRENT_YEAR,
  name: "Colchón en Cuenta Remunerada",
  type: "net_worth_target",
  scope: "accounts",
  scopeIds: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
  scopeLabels: ["Cuenta Remunerada"],
  targetCents: 2000000,
  priorAccumulatedCents: 0,
  currentCents: 2000000,
  remainingCents: 0,
  progressRatio: 1,
  expectedPaceRatio: 11 / 12,
  projectedYearEndCents: null,
  status: "completed",
  createdAt: "2026-01-02T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

const SPENDING_GOAL: GoalDto = {
  id: "33333333-3333-4333-8333-333333333333",
  year: CURRENT_YEAR,
  name: "Límite de gasto anual",
  type: "spending_cap",
  scope: "global",
  scopeIds: [],
  scopeLabels: ["Global"],
  targetCents: 2400000,
  priorAccumulatedCents: 0,
  currentCents: 2340000,
  remainingCents: 60000,
  progressRatio: 0.975,
  expectedPaceRatio: 11 / 12,
  projectedYearEndCents: 2552727,
  status: "warning",
  createdAt: "2026-01-03T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

const POPULATED_RESPONSE: GetAnnualGoalsResponseDto = {
  year: CURRENT_YEAR,
  monthsElapsed: 11,
  expectedPaceRatio: 11 / 12,
  goals: [SAVINGS_GOAL, NET_WORTH_GOAL, SPENDING_GOAL],
  summary: {
    totalCount: 3,
    onTrackOrCompletedCount: 2,
    attentionNeededCount: 1,
  },
};

const EMPTY_RESPONSE: GetAnnualGoalsResponseDto = {
  year: CURRENT_YEAR,
  monthsElapsed: 11,
  expectedPaceRatio: 11 / 12,
  goals: [],
  summary: {
    totalCount: 0,
    onTrackOrCompletedCount: 0,
    attentionNeededCount: 0,
  },
};

const EMPTY_ACCOUNTS: ListAccountsResponseDto = {
  accounts: [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      name: "Cuenta Remunerada",
      institution: "Trade Republic",
      type: "savings",
      initialBalanceCents: 2000000,
      currentBalanceCents: 2000000,
      startMonth: "2026-01",
      bucketKey: null,
      kidRiskLevel: null,
      hasHistory: true,
      archivedAt: null,
      createdAt: "2026-01-01T10:00:00.000Z",
      updatedAt: "2026-01-01T10:00:00.000Z",
    },
  ],
  totalActiveBalanceCents: 2000000,
};

const EMPTY_VEHICLES: ListVehiclesResponseDto = {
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

function renderPage() {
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
        <GoalsPage />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("GoalsPage", () => {
  it("muestra estado Loading con skeletons mientras carga GET /api/goals", () => {
    const fetchMock = vi.fn<typeof fetch>(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(
      screen.getByRole("status", { name: "Cargando objetivos anuales" }),
    ).toBeInTheDocument();
  });

  it("muestra estado Error con mensaje del servidor y permite reintentar", async () => {
    const user = userEvent.setup();
    let goalsAttempts = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/goals")) {
        goalsAttempts += 1;
        if (goalsAttempts === 1) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "No se pudieron cargar los objetivos anuales",
            },
            500,
          );
        }
        return createJsonResponse(POPULATED_RESPONSE);
      }
      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(EMPTY_ACCOUNTS);
      }
      return createJsonResponse(EMPTY_VEHICLES);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(
      await screen.findByText("No se pudieron cargar los objetivos anuales"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText("Aportar 12.000 € a Fondos y ETFs"),
    ).toBeInTheDocument();
  });

  it("muestra estado Empty con CTA que abre el modal de creación", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/goals")) {
        return createJsonResponse(EMPTY_RESPONSE);
      }
      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(EMPTY_ACCOUNTS);
      }
      return createJsonResponse(EMPTY_VEHICLES);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(
      await screen.findByText(
        `Aún no has definido objetivos para ${CURRENT_YEAR}`,
      ),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "+ Crear primer objetivo" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Nuevo objetivo anual" }),
    ).toBeInTheDocument();
  });

  it("muestra secciones agrupadas, semáforos, ProgressBarWithPace, importes tabular-nums y permite navegar entre años", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/goals")) {
        const parsed = new URL(url, "http://localhost");
        const requestedYear = Number(parsed.searchParams.get("year"));
        if (requestedYear === CURRENT_YEAR - 1) {
          return createJsonResponse({
            year: CURRENT_YEAR - 1,
            monthsElapsed: 12,
            expectedPaceRatio: 1,
            goals: [],
            summary: {
              totalCount: 0,
              onTrackOrCompletedCount: 0,
              attentionNeededCount: 0,
            },
          } satisfies GetAnnualGoalsResponseDto);
        }
        return createJsonResponse(POPULATED_RESPONSE);
      }
      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(EMPTY_ACCOUNTS);
      }
      return createJsonResponse(EMPTY_VEHICLES);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(
      await screen.findByText("Aportar 12.000 € a Fondos y ETFs"),
    ).toBeInTheDocument();

    // Cabecera temporal y resumen
    expect(
      screen.getByText(/Mes 11 de 12 · 91,7% del año transcurrido/),
    ).toBeInTheDocument();
    expect(screen.getByText("3 objetivos")).toBeInTheDocument();
    expect(screen.getByText("2 en ritmo o completados")).toBeInTheDocument();
    expect(screen.getByText("1 requiere atención")).toBeInTheDocument();

    // Secciones agrupadas fieles a Stitch 06-goals.png
    expect(
      screen.getByRole("heading", {
        name: "Ahorro y Aportaciones (Acumulativo anual)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Metas de Patrimonio y Colchón (Foto actual)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Techos de Gasto (Límite anual)",
      }),
    ).toBeInTheDocument();

    // Semáforos y barras
    expect(screen.getByText("Adelantado")).toBeInTheDocument();
    expect(screen.getByText("Completado")).toBeInTheDocument();
    expect(screen.getByText("En alerta")).toBeInTheDocument();
    expect(screen.getAllByRole("progressbar")).toHaveLength(3);

    // Importes formateados + restante / margen + proyección
    expect(screen.getByText("11.500,00 €")).toHaveClass("tabular-nums");
    expect(screen.getByText(/Faltan: 500,00 €/)).toBeInTheDocument();
    expect(
      screen.getByText(/Proyección anual: 12\.545,45 €/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Margen disponible: 600,00 €/)).toBeInTheDocument();
    expect(screen.getByText("Objetivo cubierto al 100%")).toBeInTheDocument();

    // Navegación al año anterior
    await user.click(screen.getByRole("button", { name: "Año anterior" }));

    expect(
      await screen.findByText(
        `Aún no has definido objetivos para ${CURRENT_YEAR - 1}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Mes 12 de 12 · 100,0% del año transcurrido/),
    ).toBeInTheDocument();
  });

  it("permite editar y eliminar un objetivo mediante GoalModal y ConfirmDialog", async () => {
    const user = userEvent.setup();
    let goalsState = [SPENDING_GOAL];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.startsWith("/api/goals") && method === "GET") {
        return createJsonResponse({
          ...POPULATED_RESPONSE,
          goals: goalsState,
          summary: {
            totalCount: goalsState.length,
            onTrackOrCompletedCount: 0,
            attentionNeededCount: goalsState.length,
          },
        } satisfies GetAnnualGoalsResponseDto);
      }

      if (url === `/api/goals/${SPENDING_GOAL.id}` && method === "PATCH") {
        const updated: GoalDto = {
          ...SPENDING_GOAL,
          name: "Límite de gasto ajustado",
        };
        goalsState = [updated];
        return createJsonResponse(updated, 200);
      }

      if (url === `/api/goals/${SPENDING_GOAL.id}` && method === "DELETE") {
        goalsState = [];
        return new Response(null, { status: 204 });
      }

      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(EMPTY_ACCOUNTS);
      }

      return createJsonResponse(EMPTY_VEHICLES);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(
      await screen.findByText("Límite de gasto anual"),
    ).toBeInTheDocument();

    // Editar objetivo
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Límite de gasto anual",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Editar" }));

    const nameInput = await screen.findByLabelText("Nombre del objetivo");
    await user.clear(nameInput);
    await user.type(nameInput, "Límite de gasto ajustado");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(
      await screen.findByText("Límite de gasto ajustado"),
    ).toBeInTheDocument();

    // Eliminar objetivo
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Límite de gasto ajustado",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Eliminar" }));

    expect(
      await screen.findByRole("dialog", { name: "Eliminar objetivo" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Eliminar objetivo" }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(`Aún no has definido objetivos para ${CURRENT_YEAR}`),
      ).toBeInTheDocument();
    });
  });

  it("muestra 'Techo superado' en objetivos exceeded y expone errores de API al editar o eliminar", async () => {
    const user = userEvent.setup();
    const exceededGoal: GoalDto = {
      ...SPENDING_GOAL,
      name: "Techo superado en ocio",
      currentCents: 2600000,
      remainingCents: 0,
      progressRatio: 2600000 / 2400000,
      status: "exceeded",
    };

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.startsWith("/api/goals") && method === "GET") {
        return createJsonResponse({
          ...POPULATED_RESPONSE,
          goals: [exceededGoal],
          summary: {
            totalCount: 1,
            onTrackOrCompletedCount: 0,
            attentionNeededCount: 1,
          },
        } satisfies GetAnnualGoalsResponseDto);
      }

      if (url === `/api/goals/${exceededGoal.id}` && method === "PATCH") {
        return createJsonResponse(
          {
            code: "VALIDATION_ERROR",
            message: "No se pudo actualizar el objetivo en servidor",
          },
          400,
        );
      }

      if (url === `/api/goals/${exceededGoal.id}` && method === "DELETE") {
        return createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "Fallo temporal al eliminar el objetivo",
          },
          500,
        );
      }

      if (url.startsWith("/api/accounts")) {
        return createJsonResponse(EMPTY_ACCOUNTS);
      }

      return createJsonResponse(EMPTY_VEHICLES);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(
      await screen.findByText("Techo superado en ocio"),
    ).toBeInTheDocument();
    expect(screen.getByText("Superado")).toBeInTheDocument();
    expect(screen.getByText("Techo superado")).toBeInTheDocument();

    // Error en PATCH mantiene el modal abierto y muestra InlineBanner con el mensaje
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Techo superado en ocio",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Editar" }));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(
      await screen.findByText("No se pudo actualizar el objetivo en servidor"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Editar objetivo" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    // Error en DELETE muestra actionError en página
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Techo superado en ocio",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Eliminar" }));
    await user.click(
      screen.getByRole("button", { name: "Eliminar objetivo" }),
    );

    expect(
      await screen.findByText("Fallo temporal al eliminar el objetivo"),
    ).toBeInTheDocument();
  });
});
