import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ListAccountsResponseDto } from "@/shared/contracts/accounts.contract";
import type {
  CloseEmptyMonthResponseDto,
  ExecuteMonthlyCloseResponseDto,
  GetMonthlyCloseDraftResponseDto,
  PreviewMonthlyCloseResponseDto,
  SaveMonthlyCloseDraftResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import type { ListVehiclesResponseDto } from "@/shared/contracts/vehicles.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { MonthlyClosePage } from "@/ui/features/monthly-close/MonthlyClosePage";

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

const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const VEHICLE_ID = "22222222-2222-4222-8222-222222222222";
const TX_ID = "33333333-3333-4333-8333-333333333333";

const SAMPLE_DRAFT: GetMonthlyCloseDraftResponseDto = {
  yearMonth: "2026-11",
  isMonthClosed: false,
  skippedMonths: ["2026-10"],
  transactions: [
    {
      id: TX_ID,
      date: "2026-11-05",
      yearMonth: "2026-11",
      type: "buy",
      sourceAccountId: ACCOUNT_ID,
      sourceAccountName: "Cuenta Nómina",
      targetAccountId: null,
      targetAccountName: null,
      sourceVehicleId: null,
      sourceVehicleName: null,
      targetVehicleId: VEHICLE_ID,
      targetVehicleName: "MSCI World ETF",
      amountCents: 100000,
      isFullLiquidation: false,
      notes: "Aportación mensual",
      createdAt: "2026-11-05T10:00:00.000Z",
    },
  ],
  accountFlows: [
    {
      accountId: ACCOUNT_ID,
      accountName: "Cuenta Nómina",
      institution: "ING",
      accountType: "checking",
      isArchived: false,
      yearMonth: "2026-11",
      openingBalanceCents: 400000,
      incomeCents: 300000,
      expenseCents: 200000,
      netCapitalMovementsCents: -100000,
      adjustmentCents: 0,
      closingBalanceCents: 400000,
      isClosed: false,
    },
  ],
  vehicleValuations: [
    {
      vehicleId: VEHICLE_ID,
      vehicleName: "MSCI World ETF",
      isinOrTicker: "IE00B4L5Y983",
      institution: "MyInvestor",
      isArchived: false,
      previousValueCents: 1000000,
      netVehicleFlowsInMonthCents: 100000,
      totalValueCents: 1000000,
      hasExplicitValuation: false,
      infoUnits: null,
      infoUnitPriceCents: null,
    },
  ],
};

const EMPTY_DRAFT: GetMonthlyCloseDraftResponseDto = {
  yearMonth: "2026-11",
  isMonthClosed: false,
  skippedMonths: [],
  transactions: [],
  accountFlows: [],
  vehicleValuations: [],
};

const SAMPLE_PREVIEW: PreviewMonthlyCloseResponseDto = {
  yearMonth: "2026-11",
  before: {
    liquidityCents: 400000,
    portfolioCents: 1000000,
    netWorthCents: 1400000,
  },
  after: {
    liquidityCents: 450000,
    portfolioCents: 1450000,
    netWorthCents: 1900000,
  },
  netWorthDeltaCents: 500000,
  netWorthDeltaRatio: 0.357143,
  monthlySavingsCents: 150000,
  savingsRateRatio: 0.428571,
  anomalies: [
    {
      code: "VEHICLE_VALUATION_ANOMALY",
      entityId: VEHICLE_ID,
      entityName: "MSCI World ETF",
      baselineCents: 1100000,
      proposedCents: 1450000,
      deviationRatio: 0.318182,
      thresholdPct: 25,
      message:
        "MSCI World ETF varió +31,8% respecto a la base esperada del mes.",
    },
  ],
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

describe("MonthlyClosePage", () => {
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

  it("recorre los 4 pasos, abre TransactionDrawer, edita flujos/valoraciones, guarda borrador, muestra alertas ±25% y confirma cierre", async () => {
    const user = userEvent.setup();
    let capturedSaveDraft: Record<string, unknown> | null = null;
    let capturedPreview: Record<string, unknown> | null = null;
    let capturedExecute: Record<string, unknown> | null = null;
    let isClosed = false;

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();

        if (url.startsWith("/api/monthly-close/draft") && init?.method === "PUT") {
          capturedSaveDraft = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return createJsonResponse({
            yearMonth: "2026-11",
            savedFlowsCount: 1,
            savedValuationsCount: 1,
          } satisfies SaveMonthlyCloseDraftResponseDto);
        }

        if (url.startsWith("/api/monthly-close/draft")) {
          return createJsonResponse({
            ...SAMPLE_DRAFT,
            isMonthClosed: isClosed,
          } satisfies GetMonthlyCloseDraftResponseDto);
        }

        if (url === "/api/monthly-close/preview" && init?.method === "POST") {
          capturedPreview = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return createJsonResponse(SAMPLE_PREVIEW);
        }

        if (url === "/api/monthly-close/execute" && init?.method === "POST") {
          capturedExecute = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          isClosed = true;
          return createJsonResponse({
            yearMonth: "2026-11",
            closedAccountsCount: 1,
            savedValuationsCount: 1,
            summary: SAMPLE_PREVIEW,
          } satisfies ExecuteMonthlyCloseResponseDto);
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

    // Paso 1: Movimientos de capital
    expect(
      await screen.findByText(/Cierre Mensual — Noviembre 2026/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Aportación mensual")).toBeInTheDocument();

    // Abrir TransactionDrawer desde Paso 1 (sin doble signo '+') y cerrarlo
    const recordButton = screen.getByRole("button", {
      name: /^Registrar movimiento$/i,
    });
    expect(recordButton.textContent).not.toContain("+");
    await user.click(recordButton);
    expect(await screen.findByText("Nueva Transacción")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    // Avanzar al Paso 2: Cuentas bancarias
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Cuentas bancarias/i }),
    );
    expect(
      await screen.findByText("Cuentas bancarias y liquidez"),
    ).toBeInTheDocument();

    // Editar ingresos de Cuenta Nómina de 3.000 € a 3.500 €
    await user.click(
      screen.getByRole("button", { name: "Ingresos de Cuenta Nómina" }),
    );
    const incomeInput = screen.getByLabelText("Ingresos de Cuenta Nómina");
    await user.clear(incomeInput);
    await user.type(incomeInput, "3500,00{Enter}");

    // Saldo calculado actualizado en vivo: 4.000 + 3.500 - 2.000 - 1.000 = 4.500,00 €
    expect(screen.getAllByText("4.500,00 €").length).toBeGreaterThanOrEqual(1);

    // Cuadrar saldo con ReconcilePopover a 4.495,50 € -> adjustmentCents = -450
    await user.click(
      screen.getByRole("button", { name: "Cuadrar saldo de Cuenta Nómina" }),
    );
    const realBalanceInput = await screen.findByLabelText(
      "Saldo real en el banco",
    );
    await user.clear(realBalanceInput);
    await user.type(realBalanceInput, "4495,50");
    await user.click(screen.getByRole("button", { name: "Aplicar cuadre" }));
    expect(screen.getAllByText("4.495,50 €").length).toBeGreaterThanOrEqual(1);

    // Avanzar al Paso 3: Valoración de cartera
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Valorar cartera/i }),
    );
    expect(await screen.findByText("Sugerido (arrastre)")).toBeInTheDocument();

    // Editar valoración de MSCI World ETF de 10.000 € a 14.500 €
    await user.click(
      screen.getByRole("button", { name: "Valoración de MSCI World ETF" }),
    );
    const valuationInput = screen.getByLabelText(
      "Valoración de MSCI World ETF",
    );
    await user.clear(valuationInput);
    await user.type(valuationInput, "14500,00{Enter}");

    // Guardar borrador
    await user.click(screen.getByRole("button", { name: /Guardar borrador/i }));
    await waitFor(() => {
      expect(capturedSaveDraft).not.toBeNull();
    });
    expect(capturedSaveDraft).toEqual({
      yearMonth: "2026-11",
      flows: [
        {
          accountId: ACCOUNT_ID,
          incomeCents: 350000,
          expenseCents: 200000,
          adjustmentCents: -450,
        },
      ],
      valuations: [
        {
          vehicleId: VEHICLE_ID,
          totalValueCents: 1450000,
          infoUnits: null,
          infoUnitPriceCents: null,
        },
      ],
    });
    expect(
      await screen.findByText(/Borrador guardado · \d{2}:\d{2}/),
    ).toBeInTheDocument();

    // Avanzar al Paso 4: Revisión y cierre
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Revisar y cerrar/i }),
    );

    await waitFor(() => {
      expect(capturedPreview).not.toBeNull();
    });
    expect(capturedPreview).toEqual(capturedSaveDraft);

    // Muestra alerta ±25% sin bloquear cierre
    expect(await screen.findByText(/MSCI World ETF varió/i)).toBeInTheDocument();
    const confirmCloseBtn = screen.getByRole("button", {
      name: /Confirmar y cerrar mes/i,
    });
    expect(confirmCloseBtn).toBeEnabled();

    // Confirmar en diálogo
    await user.click(confirmCloseBtn);
    await user.click(
      await screen.findByRole("button", { name: /Sí, cerrar mes/i }),
    );

    await waitFor(() => {
      expect(capturedExecute).not.toBeNull();
    });
    expect(capturedExecute).toEqual(capturedSaveDraft);
    expect(
      await screen.findByText(/Mes cerrado correctamente \(Noviembre 2026\)/i),
    ).toBeInTheDocument();
  });

  it("conserva íntegro el estado editado del wizard si falla ExecuteMonthlyClose", async () => {
    const user = userEvent.setup();

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();

        if (url.startsWith("/api/monthly-close/draft")) {
          return createJsonResponse(SAMPLE_DRAFT);
        }
        if (url === "/api/monthly-close/preview" && init?.method === "POST") {
          return createJsonResponse(SAMPLE_PREVIEW);
        }
        if (url === "/api/monthly-close/execute" && init?.method === "POST") {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Error temporal al cerrar el mes.",
            },
            500,
          );
        }

        return createJsonResponse({}, 404);
      }),
    );

    renderPage();

    // Ir a Paso 2 y editar ingresos a 3.750,00 €
    await user.click(
      await screen.findByRole("button", {
        name: /Siguiente: Cuentas bancarias/i,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: "Ingresos de Cuenta Nómina" }),
    );
    const incomeInput = screen.getByLabelText("Ingresos de Cuenta Nómina");
    await user.clear(incomeInput);
    await user.type(incomeInput, "3750,00{Enter}");

    // Ir a Paso 3 y editar valoración a 13.200,00 €
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Valorar cartera/i }),
    );
    await user.click(
      screen.getByRole("button", { name: "Valoración de MSCI World ETF" }),
    );
    const valuationInput = screen.getByLabelText(
      "Valoración de MSCI World ETF",
    );
    await user.clear(valuationInput);
    await user.type(valuationInput, "13200,00{Enter}");

    // Ir a Paso 4 y confirmar cierre (falla con 500)
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Revisar y cerrar/i }),
    );
    const confirmBtn = await screen.findByRole("button", {
      name: /Confirmar y cerrar mes/i,
    });
    await waitFor(() => {
      expect(confirmBtn).toBeEnabled();
    });
    await user.click(confirmBtn);
    await user.click(
      await screen.findByRole("button", { name: /Sí, cerrar mes/i }),
    );

    // Debe mostrar el error sin reiniciar el wizard
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Error temporal al cerrar el mes.",
    );

    // Volver al Paso 3 y Paso 2 para comprobar que los valores editados se conservan
    await user.click(
      screen.getByRole("button", { name: /Valoración de cartera/i }),
    );
    expect(
      screen.getByRole("button", { name: "Valoración de MSCI World ETF" }),
    ).toHaveTextContent("13.200,00 €");

    await user.click(
      screen.getByRole("button", { name: /Cuentas bancarias/i }),
    );
    expect(
      screen.getByRole("button", { name: "Ingresos de Cuenta Nómina" }),
    ).toHaveTextContent("3.750,00 €");
  });

  it("ancla el mes en curso tras ExecuteMonthlyClose y CloseEmptyMonth sin saltar silenciosamente al mes siguiente", async () => {
    const user = userEvent.setup();
    let isOctClosed = false;
    let isSepClosed = false;

    const octDraft: GetMonthlyCloseDraftResponseDto = {
      ...SAMPLE_DRAFT,
      yearMonth: "2026-10",
      skippedMonths: ["2026-09"],
      transactions: [],
      accountFlows: SAMPLE_DRAFT.accountFlows.map((row) => ({
        ...row,
        yearMonth: "2026-10",
      })),
    };
    const novDraft: GetMonthlyCloseDraftResponseDto = {
      ...SAMPLE_DRAFT,
      yearMonth: "2026-11",
      skippedMonths: [],
      isMonthClosed: false,
    };

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();

        if (url === "/api/monthly-close/draft") {
          // Simula comportamiento real del backend: tras cerrar 2026-10, auto-draft avanza a 2026-11;
          // tras cerrar 2026-09, auto-draft sugiere 2026-10
          if (isOctClosed) {
            return createJsonResponse(novDraft);
          }
          return createJsonResponse({
            ...octDraft,
            skippedMonths: isSepClosed ? [] : ["2026-09"],
          } satisfies GetMonthlyCloseDraftResponseDto);
        }

        if (url === "/api/monthly-close/draft?yearMonth=2026-10") {
          return createJsonResponse({
            ...octDraft,
            isMonthClosed: isOctClosed,
            skippedMonths: isSepClosed ? [] : ["2026-09"],
          } satisfies GetMonthlyCloseDraftResponseDto);
        }

        if (
          url === "/api/monthly-close/close-empty" &&
          init?.method === "POST"
        ) {
          isSepClosed = true;
          return createJsonResponse({
            yearMonth: "2026-09",
            closedAccountsCount: 1,
            carriedValuationsCount: 1,
          } satisfies CloseEmptyMonthResponseDto);
        }

        if (url === "/api/monthly-close/preview" && init?.method === "POST") {
          return createJsonResponse({
            ...SAMPLE_PREVIEW,
            yearMonth: "2026-10",
          } satisfies PreviewMonthlyCloseResponseDto);
        }

        if (url === "/api/monthly-close/execute" && init?.method === "POST") {
          isOctClosed = true;
          return createJsonResponse({
            yearMonth: "2026-10",
            closedAccountsCount: 1,
            savedValuationsCount: 1,
            summary: { ...SAMPLE_PREVIEW, yearMonth: "2026-10" },
          } satisfies ExecuteMonthlyCloseResponseDto);
        }

        return createJsonResponse({}, 404);
      }),
    );

    renderPage();

    expect(
      await screen.findByText(/Cierre Mensual — Octubre 2026/i),
    ).toBeInTheDocument();

    // Cerrar mes saltado 2026-09 mantiene anclado Octubre 2026
    await user.click(
      screen.getByRole("button", {
        name: /Cerrar Septiembre 2026 sin actividad/i,
      }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("button", {
          name: /Cerrar Septiembre 2026 sin actividad/i,
        }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByText(/Cierre Mensual — Octubre 2026/i),
    ).toBeInTheDocument();

    // Avanzar al Paso 4 y confirmar cierre de Octubre 2026
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Cuentas bancarias/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Valorar cartera/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Revisar y cerrar/i }),
    );

    const confirmBtn = await screen.findByRole("button", {
      name: /Confirmar y cerrar mes/i,
    });
    await waitFor(() => {
      expect(confirmBtn).toBeEnabled();
    });
    await user.click(confirmBtn);
    await user.click(
      await screen.findByRole("button", { name: /Sí, cerrar mes/i }),
    );

    expect(
      await screen.findByText(/Mes cerrado correctamente \(Octubre 2026\)/i),
    ).toBeInTheDocument();

    // La pantalla debe seguir anclada en Octubre 2026 (NUNCA saltar a Noviembre 2026)
    expect(
      screen.getByText(/Cierre Mensual — Octubre 2026/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Cierre Mensual — Noviembre 2026/i),
    ).not.toBeInTheDocument();
  });

  it("muestra vehículos archivados como solo lectura en Paso 3 y los omite del payload de preview/execute", async () => {
    const user = userEvent.setup();
    const ARCHIVED_VEHICLE_ID = "44444444-4444-4444-8444-444444444444";
    const captured: { preview: Record<string, unknown> | null } = {
      preview: null,
    };

    const draftWithArchivedVehicle: GetMonthlyCloseDraftResponseDto = {
      ...SAMPLE_DRAFT,
      skippedMonths: [],
      vehicleValuations: [
        ...SAMPLE_DRAFT.vehicleValuations,
        {
          vehicleId: ARCHIVED_VEHICLE_ID,
          vehicleName: "Fondo Liquidado",
          isinOrTicker: null,
          institution: "MyInvestor",
          isArchived: true,
          previousValueCents: 500_000,
          netVehicleFlowsInMonthCents: -500_000,
          totalValueCents: 0,
          hasExplicitValuation: true,
          infoUnits: null,
          infoUnitPriceCents: null,
        },
      ],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.startsWith("/api/monthly-close/draft")) {
          return createJsonResponse(draftWithArchivedVehicle);
        }
        if (url === "/api/monthly-close/preview" && init?.method === "POST") {
          captured.preview = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return createJsonResponse(SAMPLE_PREVIEW);
        }
        return createJsonResponse({}, 404);
      }),
    );

    renderPage();

    await user.click(
      await screen.findByRole("button", {
        name: /Siguiente: Cuentas bancarias/i,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Valorar cartera/i }),
    );

    expect(await screen.findByText("Archivado")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Valoración de Fondo Liquidado" }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole("button", { name: /Siguiente: Revisar y cerrar/i }),
    );

    await waitFor(() => {
      expect(captured.preview).not.toBeNull();
    });
    expect(captured.preview?.valuations).toEqual([
      {
        vehicleId: VEHICLE_ID,
        totalValueCents: 1_000_000,
        infoUnits: null,
        infoUnitPriceCents: null,
      },
    ]);
  });
});
