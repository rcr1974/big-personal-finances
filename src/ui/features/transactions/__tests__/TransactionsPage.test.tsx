import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  AccountDto,
  ListAccountsResponseDto,
} from "@/shared/contracts/accounts.contract";
import type {
  ListTransactionsResponseDto,
  TransactionDto,
} from "@/shared/contracts/transactions.contract";
import type {
  ListVehiclesResponseDto,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { TransactionsPage } from "@/ui/features/transactions/TransactionsPage";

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

const ACCOUNT_NOMINA: AccountDto = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Cuenta Nómina",
  institution: "ING",
  type: "checking",
  initialBalanceCents: 300000,
  currentBalanceCents: 350000,
  startMonth: "2026-01",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const ACCOUNT_REMUNERADA: AccountDto = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Cuenta Remunerada",
  institution: "MyInvestor",
  type: "savings",
  initialBalanceCents: 1000000,
  currentBalanceCents: 1200000,
  startMonth: "2026-01",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const VEHICLE_MSCI: VehicleDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Fidelity MSCI World",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: null,
  type: "fund",
  institution: "MyInvestor",
  initialValueCents: 1000000,
  currentValueCents: 1150000,
  startMonth: "2026-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const VEHICLE_SP500: VehicleDto = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Vanguard S&P 500 ETF",
  isinOrTicker: "IE00B3XXRP09",
  yahooTicker: null,
  type: "etf",
  institution: "Interactive Brokers",
  initialValueCents: 500000,
  currentValueCents: 0,
  startMonth: "2026-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: "2026-11-18T10:00:00.000Z",
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-11-18T10:00:00.000Z",
};

const TX_BUY: TransactionDto = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  date: "2026-11-05",
  yearMonth: "2026-11",
  type: "buy",
  sourceAccountId: ACCOUNT_NOMINA.id,
  sourceAccountName: ACCOUNT_NOMINA.name,
  targetAccountId: null,
  targetAccountName: null,
  sourceVehicleId: null,
  sourceVehicleName: null,
  targetVehicleId: VEHICLE_MSCI.id,
  targetVehicleName: VEHICLE_MSCI.name,
  amountCents: 120000,
  isFullLiquidation: false,
  notes: "DCA mensual automático",
  createdAt: "2026-11-05T10:00:00.000Z",
};

const TX_FULL_SELL: TransactionDto = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  date: "2026-11-18",
  yearMonth: "2026-11",
  type: "sell",
  sourceAccountId: null,
  sourceAccountName: null,
  targetAccountId: ACCOUNT_REMUNERADA.id,
  targetAccountName: ACCOUNT_REMUNERADA.name,
  sourceVehicleId: VEHICLE_SP500.id,
  sourceVehicleName: VEHICLE_SP500.name,
  targetVehicleId: null,
  targetVehicleName: null,
  amountCents: 145000,
  isFullLiquidation: true,
  notes: null,
  createdAt: "2026-11-18T10:00:00.000Z",
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderTransactionsPage() {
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
        <TransactionsPage />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function selectRadixOption(
  user: ReturnType<typeof userEvent.setup>,
  labelText: string,
  optionText: RegExp | string,
) {
  const trigger = await screen.findByLabelText(labelText);
  await user.click(trigger);
  const option = await screen.findByRole("option", { name: optionText });
  await user.click(option);
}

describe("TransactionsPage", () => {
  it("muestra estado Loading (TableSkeleton) mientras carga los movimientos", () => {
    const fetchMock = vi.fn<typeof fetch>((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/transactions")) {
        return new Promise<Response>(() => {});
      }
      if (url.startsWith("/api/accounts")) {
        return Promise.resolve(
          createJsonResponse({
            accounts: [ACCOUNT_NOMINA],
            totalActiveBalanceCents: 350000,
          } satisfies ListAccountsResponseDto),
        );
      }
      return Promise.resolve(
        createJsonResponse({
          vehicles: [VEHICLE_MSCI],
          totalActiveValueCents: 1150000,
          availableInstitutions: ["MyInvestor"],
        } satisfies ListVehiclesResponseDto),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderTransactionsPage();

    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
  });

  it("muestra estado Empty sin movimientos y abre el drawer con '+ Registrar primer movimiento'", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.startsWith("/api/accounts")) {
          return createJsonResponse({
            accounts: [ACCOUNT_NOMINA],
            totalActiveBalanceCents: 350000,
          } satisfies ListAccountsResponseDto);
        }
        if (url.startsWith("/api/vehicles")) {
          return createJsonResponse({
            vehicles: [VEHICLE_MSCI],
            totalActiveValueCents: 1150000,
            availableInstitutions: ["MyInvestor"],
          } satisfies ListVehiclesResponseDto);
        }
        return createJsonResponse({
          transactions: [],
          totalCount: 0,
        } satisfies ListTransactionsResponseDto);
      }),
    );

    renderTransactionsPage();

    expect(
      await screen.findByText("Aún no hay movimientos de capital"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /\+ Registrar primer movimiento/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Nueva Transacción" }),
    ).toBeInTheDocument();
  });

  it("muestra estado Error de API con mensaje exacto y permite reintentar", async () => {
    const user = userEvent.setup();
    let txAttempts = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.startsWith("/api/accounts")) {
          return createJsonResponse({
            accounts: [ACCOUNT_NOMINA],
            totalActiveBalanceCents: 350000,
          } satisfies ListAccountsResponseDto);
        }
        if (url.startsWith("/api/vehicles")) {
          return createJsonResponse({
            vehicles: [VEHICLE_MSCI],
            totalActiveValueCents: 1150000,
            availableInstitutions: ["MyInvestor"],
          } satisfies ListVehiclesResponseDto);
        }

        txAttempts += 1;
        if (txAttempts === 1) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Error al leer el libro de movimientos",
            },
            500,
          );
        }

        return createJsonResponse({
          transactions: [TX_BUY],
          totalCount: 1,
        } satisfies ListTransactionsResponseDto);
      }),
    );

    renderTransactionsPage();

    expect(
      await screen.findByText("Error al leer el libro de movimientos"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("DCA mensual automático")).toBeInTheDocument();
    expect(txAttempts).toBe(2);
  });

  it("pinta columnas DTO, filtra por tipo/fechas y muestra Empty de filtros con 'Limpiar filtros'", async () => {
    const user = userEvent.setup();

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = new URL(
          typeof input === "string" ? input : input.toString(),
          "http://localhost",
        );

        if (url.pathname === "/api/accounts") {
          return createJsonResponse({
            accounts: [ACCOUNT_NOMINA, ACCOUNT_REMUNERADA],
            totalActiveBalanceCents: 1550000,
          } satisfies ListAccountsResponseDto);
        }
        if (url.pathname === "/api/vehicles") {
          return createJsonResponse({
            vehicles: [VEHICLE_MSCI, VEHICLE_SP500],
            totalActiveValueCents: 1150000,
            availableInstitutions: ["Interactive Brokers", "MyInvestor"],
          } satisfies ListVehiclesResponseDto);
        }

        const type = url.searchParams.get("type");
        const fromDate = url.searchParams.get("fromDate");
        const all = [TX_FULL_SELL, TX_BUY];
        const filtered = all.filter((tx) => {
          if (type !== null && tx.type !== type) {
            return false;
          }
          if (fromDate !== null && tx.date < fromDate) {
            return false;
          }
          return true;
        });

        return createJsonResponse({
          transactions: filtered,
          totalCount: filtered.length,
        } satisfies ListTransactionsResponseDto);
      }),
    );

    renderTransactionsPage();

    expect(await screen.findByText("05/11/2026")).toBeInTheDocument();
    expect(screen.getByText("18/11/2026")).toBeInTheDocument();
    expect(screen.getByText("Liquidación total")).toBeInTheDocument();
    expect(screen.getByText("DCA mensual automático")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();

    const amountCell = screen.getByText("1.200,00 €");
    expect(amountCell).toHaveClass("tabular-nums", "font-semibold");

    // Filtrar por tipo Venta
    await selectRadixOption(user, "Filtrar por tipo de operación", "Venta");

    await waitFor(() => {
      expect(
        screen.queryByText("DCA mensual automático"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText("18/11/2026")).toBeInTheDocument();

    // Filtrar por fecha posterior para obtener Empty de filtros
    const fromInput = screen.getByLabelText("Fecha desde");
    await user.type(fromInput, "2026-12-01");

    expect(
      await screen.findByText("No hay movimientos con estos filtros"),
    ).toBeInTheDocument();

    await user.click(
      screen.getAllByRole("button", { name: "Limpiar filtros" })[0]!,
    );

    expect(await screen.findByText("DCA mensual automático")).toBeInTheDocument();
    expect(fromInput).toHaveValue("");
  });

  it("permite registrar una Venta Total con confirmación, editar y eliminar con ConfirmDialog destructivo", async () => {
    const user = userEvent.setup();
    let transactions: TransactionDto[] = [TX_BUY];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.startsWith("/api/accounts")) {
        return createJsonResponse({
          accounts: [ACCOUNT_NOMINA, ACCOUNT_REMUNERADA],
          totalActiveBalanceCents: 1550000,
        } satisfies ListAccountsResponseDto);
      }

      if (url.startsWith("/api/vehicles")) {
        return createJsonResponse({
          vehicles: [VEHICLE_MSCI],
          totalActiveValueCents: 1150000,
          availableInstitutions: ["MyInvestor"],
        } satisfies ListVehiclesResponseDto);
      }

      if (url === "/api/transactions" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        const created: TransactionDto = {
          ...TX_FULL_SELL,
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          sourceVehicleId: VEHICLE_MSCI.id,
          sourceVehicleName: VEHICLE_MSCI.name,
          targetAccountId: ACCOUNT_NOMINA.id,
          targetAccountName: ACCOUNT_NOMINA.name,
          amountCents: Number(body.amountCents),
          isFullLiquidation: Boolean(body.isFullLiquidation),
          notes: "Liquidación completa",
        };
        transactions = [created, ...transactions];
        return createJsonResponse(created, 201);
      }

      if (init?.method === "PATCH" && url.includes(TX_BUY.id)) {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        const updated: TransactionDto = {
          ...TX_BUY,
          amountCents:
            typeof body.amountCents === "number"
              ? body.amountCents
              : TX_BUY.amountCents,
          notes: typeof body.notes === "string" ? body.notes : TX_BUY.notes,
        };
        transactions = transactions.map((item) =>
          item.id === TX_BUY.id ? updated : item,
        );
        return createJsonResponse(updated, 200);
      }

      if (init?.method === "DELETE" && url.includes(TX_BUY.id)) {
        transactions = transactions.filter((item) => item.id !== TX_BUY.id);
        return new Response(null, { status: 204 });
      }

      return createJsonResponse({
        transactions,
        totalCount: transactions.length,
      } satisfies ListTransactionsResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderTransactionsPage();

    expect(await screen.findByText("DCA mensual automático")).toBeInTheDocument();

    // 1. Registrar Venta Total
    await user.click(screen.getByRole("button", { name: /Nuevo movimiento/i }));
    await user.click(await screen.findByRole("button", { name: "Venta" }));
    await selectRadixOption(user, "Vehículo origen", /Fidelity MSCI World/i);
    await selectRadixOption(user, "Cuenta destino", /Cuenta Nómina/i);

    const amountInput = screen.getByLabelText("Importe (€)");
    await user.type(amountInput, "11500,00");
    await user.click(
      screen.getByRole("switch", { name: /Liquidación total/i }),
    );
    await user.click(screen.getByRole("button", { name: "Guardar movimiento" }));

    expect(
      await screen.findByText("¿Confirmar liquidación total?"),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Confirmar venta total" }),
    );

    expect(await screen.findByText("11.500,00 €")).toBeInTheDocument();

    // 2. Editar movimiento existente desde el menú de acciones
    await user.click(
      screen.getByRole("button", {
        name: "Acciones del movimiento del 05/11/2026",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Editar" }));

    expect(
      await screen.findByRole("heading", { name: "Editar movimiento" }),
    ).toBeInTheDocument();
    const editAmountInput = screen.getByLabelText("Importe (€)");
    await user.clear(editAmountInput);
    await user.type(editAmountInput, "1350,00");
    const editNotesInput = screen.getByLabelText("Notas opcionales");
    await user.clear(editNotesInput);
    await user.type(editNotesInput, "DCA ajustado noviembre");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(
      await screen.findByText("DCA ajustado noviembre"),
    ).toBeInTheDocument();
    expect(screen.getByText("1.350,00 €")).toBeInTheDocument();

    // 3. Eliminar movimiento existente con ConfirmDialog destructivo
    await user.click(
      screen.getByRole("button", {
        name: "Acciones del movimiento del 05/11/2026",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Eliminar" }));

    expect(
      await screen.findByText("¿Eliminar este movimiento?"),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Eliminar movimiento" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText("DCA ajustado noviembre"),
      ).not.toBeInTheDocument();
    });
  });
});
