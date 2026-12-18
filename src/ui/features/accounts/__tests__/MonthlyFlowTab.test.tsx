import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GetMonthlyFlowsHistoryResponseDto,
  GetMonthlyFlowsResponseDto,
  MonthlyFlowRowDto,
  UpsertMonthlyFlowResponseDto,
} from "@/shared/contracts/monthly-flows.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { MonthlyFlowTab } from "@/ui/features/accounts/MonthlyFlowTab";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ACCOUNT_A_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_B_ID = "22222222-2222-4222-8222-222222222222";

const ROW_A: MonthlyFlowRowDto = {
  accountId: ACCOUNT_A_ID,
  accountName: "Cuenta Nómina",
  institution: "ING",
  accountType: "checking",
  isArchived: false,
  yearMonth: "2026-11",
  openingBalanceCents: 443000,
  incomeCents: 385000,
  expenseCents: 218000,
  netCapitalMovementsCents: -124550,
  adjustmentCents: -450,
  closingBalanceCents: 485000,
  isClosed: false,
};

const ROW_B: MonthlyFlowRowDto = {
  accountId: ACCOUNT_B_ID,
  accountName: "Efectivo Bróker",
  institution: "Interactive Brokers",
  accountType: "broker_cash",
  isArchived: false,
  yearMonth: "2026-11",
  openingBalanceCents: 10000,
  incomeCents: 0,
  expenseCents: 25000,
  netCapitalMovementsCents: 0,
  adjustmentCents: 0,
  closingBalanceCents: -15000,
  isClosed: false,
};

const SAMPLE_FLOWS: GetMonthlyFlowsResponseDto = {
  yearMonth: "2026-11",
  rows: [ROW_A, ROW_B],
  totals: {
    openingBalanceCents: 453000,
    incomeCents: 385000,
    expenseCents: 243000,
    netCapitalMovementsCents: -124550,
    adjustmentCents: -450,
    closingBalanceCents: 470000,
    netSavingsCents: 142000,
    savingsRateRatio: 0.368831,
  },
  isMonthClosed: false,
};

const SAMPLE_HISTORY: GetMonthlyFlowsHistoryResponseDto = {
  range: "1y",
  points: [
    {
      yearMonth: "2026-10",
      incomeCents: 350000,
      expenseCents: 200000,
      netSavingsCents: 150000,
      savingsRateRatio: 0.428571,
      isClosed: true,
    },
    {
      yearMonth: "2026-11",
      incomeCents: 385000,
      expenseCents: 243000,
      netSavingsCents: 142000,
      savingsRateRatio: 0.368831,
      isClosed: false,
    },
  ],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderMonthlyFlowTab(options?: {
  initialYearMonth?: string;
  onGoToCatalog?: () => void;
}) {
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
        <MonthlyFlowTab
          initialYearMonth={options?.initialYearMonth ?? "2026-11"}
          onGoToCatalog={options?.onGoToCatalog ?? vi.fn()}
        />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("MonthlyFlowTab", () => {
  it("muestra skeletons en estado Loading mientras cargan los flujos y el histórico", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );

    renderMonthlyFlowTab();

    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();
  });

  it("muestra estado Empty con CTA 'Ir al Catálogo de Cuentas' cuando no hay cuentas visibles", async () => {
    const user = userEvent.setup();
    const onGoToCatalog = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes("/history")) {
          return createJsonResponse({
            range: "1y",
            points: [],
          } satisfies GetMonthlyFlowsHistoryResponseDto);
        }
        return createJsonResponse({
          yearMonth: "2026-11",
          rows: [],
          totals: {
            openingBalanceCents: 0,
            incomeCents: 0,
            expenseCents: 0,
            netCapitalMovementsCents: 0,
            adjustmentCents: 0,
            closingBalanceCents: 0,
            netSavingsCents: 0,
            savingsRateRatio: null,
          },
          isMonthClosed: false,
        } satisfies GetMonthlyFlowsResponseDto);
      }),
    );

    renderMonthlyFlowTab({ onGoToCatalog });

    const cta = await screen.findByRole("button", {
      name: "Ir al Catálogo de Cuentas",
    });
    await user.click(cta);
    expect(onGoToCatalog).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText("Registra tu primer flujo mensual para ver la evolución"),
    ).toBeInTheDocument();
  });

  it("muestra estado Error con mensaje del servidor y permite reintentar", async () => {
    const user = userEvent.setup();
    let failedOnce = false;

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes("/history")) {
          return createJsonResponse(SAMPLE_HISTORY);
        }
        if (!failedOnce) {
          failedOnce = true;
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "No se pudieron calcular los saldos del periodo",
            },
            500,
          );
        }
        return createJsonResponse(SAMPLE_FLOWS);
      }),
    );

    renderMonthlyFlowTab();

    expect(
      await screen.findByText("No se pudieron calcular los saldos del periodo"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();
  });

  it("renderiza filas, totales DTO, enlaces a /transactions, navegación de meses y cambio de rango en gráfica", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/history")) {
        const range = url.includes("range=6m") ? "6m" : "1y";
        return createJsonResponse({
          ...SAMPLE_HISTORY,
          range,
        } satisfies GetMonthlyFlowsHistoryResponseDto);
      }
      if (url.includes("yearMonth=2026-12")) {
        return createJsonResponse({
          ...SAMPLE_FLOWS,
          yearMonth: "2026-12",
          isMonthClosed: true,
        } satisfies GetMonthlyFlowsResponseDto);
      }
      return createJsonResponse(SAMPLE_FLOWS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderMonthlyFlowTab();

    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();
    expect(screen.getByText("Mes abierto")).toBeInTheDocument();
    expect(screen.getByText("+1.420,00 €")).toBeInTheDocument();
    expect(screen.getByText("36,9%")).toBeInTheDocument();
    expect(screen.getByText("4.700,00 €")).toBeInTheDocument();

    const negativeClosing = screen.getByText("-150,00 €");
    expect(negativeClosing).toHaveClass("text-negative", "tabular-nums");

    const txLinks = screen.getAllByRole("link", {
      name: /ver movimientos en transacciones/i,
    });
    expect(txLinks[0]).toHaveAttribute("href", "/transactions");

    // Navegar a Diciembre 2026
    await user.click(screen.getByRole("button", { name: "Mes siguiente" }));
    expect(await screen.findByText("Diciembre 2026")).toBeInTheDocument();
    expect(await screen.findByText("Mes cerrado")).toBeInTheDocument();

    // Cambiar rango de la gráfica a 6M
    await user.click(screen.getByRole("button", { name: "6M" }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).includes("/api/monthly-flows/history?range=6m"),
        ),
      ).toBe(true);
    });
  });

  it("guarda edición en línea de ingresos, muestra warnings retroactivos y aplica cuadre de saldo", async () => {
    const user = userEvent.setup();
    const putBodies: unknown[] = [];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes("/history")) {
        return createJsonResponse(SAMPLE_HISTORY);
      }
      if (init?.method === "PUT") {
        const parsedBody: unknown = JSON.parse(String(init.body ?? "{}"));
        putBodies.push(parsedBody);

        if (putBodies.length === 1) {
          return createJsonResponse({
            row: {
              ...ROW_A,
              incomeCents: 400000,
              closingBalanceCents: 500000,
            },
            warnings: [
              {
                code: "LATER_ADJUSTMENTS_AFFECTED",
                yearMonth: "2026-12",
                message:
                  "El cambio desplaza el saldo arrastrado de Diciembre 2026, que ya tiene un ajuste manual.",
              },
            ],
          } satisfies UpsertMonthlyFlowResponseDto);
        }

        return createJsonResponse({
          row: {
            ...ROW_A,
            adjustmentCents: -1450,
            closingBalanceCents: 484000,
          },
          warnings: [],
        } satisfies UpsertMonthlyFlowResponseDto);
      }
      return createJsonResponse(SAMPLE_FLOWS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderMonthlyFlowTab();

    expect(await screen.findByText("Cuenta Nómina")).toBeInTheDocument();

    // 1. Edición en línea de ingresos
    await user.click(
      screen.getByRole("button", { name: "Ingresos de Cuenta Nómina" }),
    );
    const incomeInput = screen.getByRole("textbox", {
      name: "Ingresos de Cuenta Nómina",
    });
    await user.clear(incomeInput);
    await user.type(incomeInput, "4000,00{Enter}");

    expect(
      await screen.findByText(
        /El cambio desplaza el saldo arrastrado de Diciembre 2026/i,
      ),
    ).toBeInTheDocument();
    expect(putBodies[0]).toEqual({
      incomeCents: 400000,
      expenseCents: 218000,
      adjustmentCents: -450,
    });

    // 2. Cuadrar saldo (baseBalanceCents = closingBalanceCents - adjustmentCents = 485000 - (-450) = 485450)
    await user.click(
      screen.getByRole("button", { name: "Cuadrar saldo de Cuenta Nómina" }),
    );
    const realBalanceInput = await screen.findByLabelText(
      "Saldo real en el banco",
    );
    await user.clear(realBalanceInput);
    await user.type(realBalanceInput, "4840,00");
    await user.click(screen.getByRole("button", { name: "Aplicar cuadre" }));

    await waitFor(() => {
      expect(putBodies).toHaveLength(2);
    });
    expect(putBodies[1]).toEqual({
      incomeCents: 385000,
      expenseCents: 218000,
      adjustmentCents: -1450,
    });
  });
});
