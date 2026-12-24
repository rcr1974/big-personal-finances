import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  AccountDto,
  ListAccountsResponseDto,
} from "@/shared/contracts/accounts.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import type {
  ListVehiclesResponseDto,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { TransactionDrawer } from "@/ui/components/domain/TransactionDrawer";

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

const ACCOUNT_1: AccountDto = {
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

const ACCOUNT_2: AccountDto = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Cuenta Remunerada",
  institution: "MyInvestor",
  type: "savings",
  initialBalanceCents: 1000000,
  currentBalanceCents: 1200000,
  startMonth: "2026-01",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const VEHICLE_1: VehicleDto = {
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

const VEHICLE_2: VehicleDto = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Vanguard S&P 500 ETF",
  isinOrTicker: "IE00B3XXRP09",
  yahooTicker: null,
  type: "etf",
  institution: "Interactive Brokers",
  initialValueCents: 500000,
  currentValueCents: 550000,
  startMonth: "2026-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const EXISTING_SELL_TX: TransactionDto = {
  id: "55555555-5555-4555-8555-555555555555",
  date: "2026-11-10",
  yearMonth: "2026-11",
  type: "sell",
  sourceAccountId: null,
  sourceAccountName: null,
  targetAccountId: ACCOUNT_1.id,
  targetAccountName: ACCOUNT_1.name,
  sourceVehicleId: VEHICLE_1.id,
  sourceVehicleName: VEHICLE_1.name,
  targetVehicleId: null,
  targetVehicleName: null,
  amountCents: 145000,
  isFullLiquidation: true,
  notes: "Reembolso íntegro del fondo",
  createdAt: "2026-11-10T10:00:00.000Z",
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createCatalogFetchMock(
  onMutation?: (url: string, init?: RequestInit) => Promise<Response> | Response,
) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();

    if (url.startsWith("/api/accounts")) {
      return createJsonResponse({
        accounts: [ACCOUNT_1, ACCOUNT_2],
        totalActiveBalanceCents: 1550000,
      } satisfies ListAccountsResponseDto);
    }

    if (url.startsWith("/api/vehicles")) {
      return createJsonResponse({
        vehicles: [VEHICLE_1, VEHICLE_2],
        totalActiveValueCents: 1700000,
        availableInstitutions: ["Interactive Brokers", "MyInvestor"],
      } satisfies ListVehiclesResponseDto);
    }

    if (onMutation !== undefined) {
      return onMutation(url, init);
    }

    return createJsonResponse(EXISTING_SELL_TX, 201);
  });
}

function renderDrawer(props?: {
  transaction?: TransactionDto | null;
  defaultDate?: string;
  onOpenChange?: (open: boolean) => void;
  onSuccess?: () => void;
}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const onOpenChange = props?.onOpenChange ?? vi.fn();
  const onSuccess = props?.onSuccess ?? vi.fn();

  const view = render(
    <QueryClientProvider client={queryClient}>
      <TransactionDrawer
        open={true}
        onOpenChange={onOpenChange}
        transaction={props?.transaction ?? null}
        {...(props?.defaultDate !== undefined
          ? { defaultDate: props.defaultDate }
          : {})}
        onSuccess={onSuccess}
      />
      <Toaster />
    </QueryClientProvider>,
  );

  return { ...view, onOpenChange, onSuccess };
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

describe("TransactionDrawer", () => {
  it("cambia los selectores Origen/Destino al alternar entre Transferencia, Compra, Venta y Traspaso", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", createCatalogFetchMock());

    renderDrawer({ defaultDate: "2026-11-15" });

    // Por defecto: Transferencia -> Cuenta origen + Cuenta destino
    expect(await screen.findByLabelText("Cuenta origen")).toBeInTheDocument();
    expect(screen.getByLabelText("Cuenta destino")).toBeInTheDocument();
    expect(screen.queryByLabelText("Vehículo origen")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Vehículo destino")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /Liquidación total/i }),
    ).not.toBeInTheDocument();

    // Compra -> Cuenta origen + Vehículo destino
    await user.click(screen.getByRole("button", { name: "Compra" }));
    expect(screen.getByLabelText("Cuenta origen")).toBeInTheDocument();
    expect(screen.getByLabelText("Vehículo destino")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cuenta destino")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Vehículo origen")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /Liquidación total/i }),
    ).not.toBeInTheDocument();

    // Venta -> Vehículo origen + Cuenta destino + switch Liquidación total
    await user.click(screen.getByRole("button", { name: "Venta" }));
    expect(screen.getByLabelText("Vehículo origen")).toBeInTheDocument();
    expect(screen.getByLabelText("Cuenta destino")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cuenta origen")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Vehículo destino")).not.toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: /Liquidación total/i }),
    ).toBeInTheDocument();

    // Traspaso -> Vehículo origen + Vehículo destino (sin Liquidación total)
    await user.click(screen.getByRole("button", { name: "Traspaso" }));
    expect(screen.getByLabelText("Vehículo origen")).toBeInTheDocument();
    expect(screen.getByLabelText("Vehículo destino")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cuenta origen")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Cuenta destino")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /Liquidación total/i }),
    ).not.toBeInTheDocument();
  });

  it("muestra el aviso informativo al activar Liquidación total, pide ConfirmDialog y envía isFullLiquidation=true", async () => {
    const user = userEvent.setup();
    let capturedBody: Record<string, unknown> | null = null;

    const fetchMock = createCatalogFetchMock(async (url, init) => {
      if (url === "/api/transactions" && init?.method === "POST") {
        capturedBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return createJsonResponse(EXISTING_SELL_TX, 201);
      }
      return createJsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { onOpenChange, onSuccess } = renderDrawer({
      defaultDate: "2026-11-15",
    });

    await user.click(await screen.findByRole("button", { name: "Venta" }));

    const liquidationSwitch = screen.getByRole("switch", {
      name: /Liquidación total/i,
    });
    expect(
      screen.queryByText(/se valorará el vehículo a 0,00 €/i),
    ).not.toBeInTheDocument();

    await user.click(liquidationSwitch);

    expect(
      screen.getByText(
        "Al guardar, se valorará el vehículo a 0,00 € en este mes y se archivará automáticamente",
      ),
    ).toBeInTheDocument();

    await selectRadixOption(user, "Vehículo origen", /Fidelity MSCI World/i);
    await selectRadixOption(user, "Cuenta destino", /Cuenta Nómina/i);

    const amountInput = screen.getByLabelText("Importe (€)");
    await user.type(amountInput, "1450,00");

    await user.click(screen.getByRole("button", { name: "Guardar movimiento" }));

    // Debe aparecer ConfirmDialog antes de lanzar el POST
    expect(
      await screen.findByText("¿Confirmar liquidación total?"),
    ).toBeInTheDocument();
    expect(capturedBody).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Confirmar venta total" }),
    );

    await waitFor(() => {
      expect(capturedBody).not.toBeNull();
    });

    expect(capturedBody).toEqual({
      date: "2026-11-15",
      type: "sell",
      sourceAccountId: null,
      targetAccountId: ACCOUNT_1.id,
      sourceVehicleId: VEHICLE_1.id,
      targetVehicleId: null,
      amountCents: 145000,
      isFullLiquidation: true,
      notes: null,
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("impide enviar si amountCents <= 0 o si origen y destino coinciden en transfer y switch", async () => {
    const user = userEvent.setup();
    const mutationSpy = vi.fn();
    vi.stubGlobal(
      "fetch",
      createCatalogFetchMock(async (url, init) => {
        mutationSpy(url, init);
        return createJsonResponse(EXISTING_SELL_TX, 201);
      }),
    );

    renderDrawer({ defaultDate: "2026-11-15" });

    // 1. Transferencia con importe 0 y misma cuenta origen y destino
    await selectRadixOption(user, "Cuenta origen", /Cuenta Nómina/i);
    await selectRadixOption(user, "Cuenta destino", /Cuenta Nómina/i);
    const amountInput = screen.getByLabelText("Importe (€)");
    await user.type(amountInput, "0,00");

    await user.click(screen.getByRole("button", { name: "Guardar movimiento" }));

    expect(
      await screen.findByText("El importe debe ser mayor que 0,00 €"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("La cuenta destino debe ser distinta de la origen"),
    ).toBeInTheDocument();
    expect(mutationSpy).not.toHaveBeenCalled();

    // 2. Traspaso con mismo vehículo origen y destino
    await user.click(screen.getByRole("button", { name: "Traspaso" }));
    await selectRadixOption(user, "Vehículo origen", /Fidelity MSCI World/i);
    await selectRadixOption(user, "Vehículo destino", /Fidelity MSCI World/i);

    await user.clear(amountInput);
    await user.type(amountInput, "500,00");

    await user.click(screen.getByRole("button", { name: "Guardar movimiento" }));

    expect(
      await screen.findByText("El vehículo destino debe ser distinto del origen"),
    ).toBeInTheDocument();
    expect(mutationSpy).not.toHaveBeenCalled();

    // 3. Fecha vacía o inválida
    const dateInput = screen.getByLabelText("Fecha");
    await user.clear(dateInput);
    await user.click(screen.getByRole("button", { name: "Guardar movimiento" }));
    expect(
      await screen.findByText("Formato esperado YYYY-MM-DD"),
    ).toBeInTheDocument();
    expect(dateInput).toHaveAttribute("aria-invalid", "true");
    expect(mutationSpy).not.toHaveBeenCalled();
  });

  it("en modo edición precarga los datos, impide alternar isFullLiquidation y envía PATCH sin isFullLiquidation", async () => {
    const user = userEvent.setup();
    let capturedPatchBody: Record<string, unknown> | null = null;
    let capturedUrl = "";

    vi.stubGlobal(
      "fetch",
      createCatalogFetchMock(async (url, init) => {
        if (init?.method === "PATCH") {
          capturedUrl = url;
          capturedPatchBody = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return createJsonResponse({
            ...EXISTING_SELL_TX,
            amountCents: 150000,
            notes: "Nota actualizada",
          } satisfies TransactionDto);
        }
        return createJsonResponse({}, 404);
      }),
    );

    const { onOpenChange, onSuccess } = renderDrawer({
      transaction: EXISTING_SELL_TX,
    });

    expect(await screen.findByText("Editar movimiento")).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /Liquidación total/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/liquidación total/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Transferencia" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Compra" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Venta" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Traspaso" })).toBeDisabled();
    expect(screen.getByLabelText("Importe (€)")).toHaveValue("1.450,00");
    expect(screen.getByLabelText("Notas opcionales")).toHaveValue(
      "Reembolso íntegro del fondo",
    );

    const amountInput = screen.getByLabelText("Importe (€)");
    await user.clear(amountInput);
    await user.type(amountInput, "1500,00");

    const notesInput = screen.getByLabelText("Notas opcionales");
    await user.clear(notesInput);
    await user.type(notesInput, "Nota actualizada");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(capturedPatchBody).not.toBeNull();
    });

    expect(capturedUrl).toBe(`/api/transactions/${EXISTING_SELL_TX.id}`);
    expect(capturedPatchBody).not.toHaveProperty("isFullLiquidation");
    expect(capturedPatchBody).toMatchObject({
      date: "2026-11-10",
      type: "sell",
      sourceVehicleId: VEHICLE_1.id,
      targetAccountId: ACCOUNT_1.id,
      amountCents: 150000,
      notes: "Nota actualizada",
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("muestra el error exacto de negocio devuelto por la API (409) en InlineBanner dentro del drawer", async () => {
    const user = userEvent.setup();

    vi.stubGlobal(
      "fetch",
      createCatalogFetchMock(async (url, init) => {
        if (url === "/api/transactions" && init?.method === "POST") {
          return createJsonResponse(
            {
              code: "CONFLICT",
              message:
                "La cuenta origen está archivada. Reactívala antes de registrar movimientos.",
            },
            409,
          );
        }
        return createJsonResponse({}, 404);
      }),
    );

    const { onOpenChange } = renderDrawer({ defaultDate: "2026-11-15" });

    await selectRadixOption(user, "Cuenta origen", /Cuenta Nómina/i);
    await selectRadixOption(user, "Cuenta destino", /Cuenta Remunerada/i);

    const amountInput = screen.getByLabelText("Importe (€)");
    await user.type(amountInput, "250,00");

    await user.click(screen.getByRole("button", { name: "Guardar movimiento" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "La cuenta origen está archivada. Reactívala antes de registrar movimientos.",
    );
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
