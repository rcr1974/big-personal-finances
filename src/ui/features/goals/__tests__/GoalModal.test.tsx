import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import type { CatalogOptionDto } from "@/shared/contracts/catalog-options.contract";
import type {
  CreateGoalInput,
  GoalDto,
} from "@/shared/contracts/goals.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { GoalModal } from "@/ui/features/goals/GoalModal";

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
});

const ACCOUNT_1: AccountDto = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Cuenta Nómina",
  institution: "ING",
  type: "checking",
  initialBalanceCents: 300000,
  currentBalanceCents: 450000,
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
};

const VEHICLE_1: VehicleDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Fidelity MSCI World",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: null,
  type: "fund",
  institution: "MyInvestor",
  initialValueCents: 1000000,
  currentValueCents: 1200000,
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

const EXISTING_GOAL: GoalDto = {
  id: "44444444-4444-4444-8444-444444444444",
  year: 2026,
  name: "Aportar a Fondos y ETFs",
  type: "annual_savings",
  scope: "vehicle_types",
  scopeIds: ["fund", "etf"],
  scopeLabels: ["Fondo de inversión", "ETF"],
  targetCents: 1200000,
  priorAccumulatedCents: 200000,
  currentCents: 1150000,
  remainingCents: 50000,
  progressRatio: 0.9583,
  expectedPaceRatio: 11 / 12,
  projectedYearEndCents: 1254545,
  status: "ahead",
  createdAt: "2026-01-05T10:00:00.000Z",
  updatedAt: "2026-11-05T10:00:00.000Z",
};

describe("GoalModal", () => {
  it("impide enviar si name está vacío o targetCents es 0 mostrando errores inline", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateGoalInput) => void>();

    render(
      <GoalModal
        open={true}
        onOpenChange={vi.fn()}
        defaultYear={2026}
        accounts={[ACCOUNT_1, ACCOUNT_2]}
        vehicles={[VEHICLE_1]}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Crear objetivo" }));

    expect(
      await screen.findByText("El nombre es obligatorio"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("El importe objetivo debe ser mayor que 0,00 €"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre del objetivo")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Importe objetivo")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("al elegir spending_cap impide seleccionar ámbitos de vehículos y resetea el ámbito a Global si venía de vehículos", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateGoalInput) => void>();

    render(
      <GoalModal
        open={true}
        onOpenChange={vi.fn()}
        defaultYear={2026}
        accounts={[ACCOUNT_1, ACCOUNT_2]}
        vehicles={[VEHICLE_1]}
        onSubmit={onSubmit}
      />,
    );

    // Primero elegimos ámbito "Vehículos específicos"
    await user.click(screen.getByLabelText("Ámbito"));
    await user.click(
      await screen.findByRole("option", { name: "Vehículos específicos" }),
    );
    expect(screen.getByText("Fidelity MSCI World")).toBeInTheDocument();

    // Cambiamos tipo a "Techo de gasto anual" (spending_cap)
    await user.click(screen.getByLabelText("Tipo de objetivo"));
    await user.click(
      await screen.findByRole("option", { name: "Techo de gasto anual" }),
    );

    // Debe haber reseteado a Global y ocultado la lista de vehículos
    expect(screen.queryByText("Fidelity MSCI World")).not.toBeInTheDocument();

    // Al abrir el selector de ámbito, NO deben existir las opciones de vehículos
    await user.click(screen.getByLabelText("Ámbito"));
    expect(
      await screen.findByRole("option", { name: "Global" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Cuentas específicas" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Vehículos específicos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Tipos de vehículo" }),
    ).not.toBeInTheDocument();
  });

  it("al elegir net_worth_target oculta priorAccumulatedCents y envía 0 en el payload", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateGoalInput) => void>();

    render(
      <GoalModal
        open={true}
        onOpenChange={vi.fn()}
        defaultYear={2026}
        accounts={[ACCOUNT_1]}
        vehicles={[VEHICLE_1]}
        onSubmit={onSubmit}
      />,
    );

    await user.type(
      screen.getByLabelText("Nombre del objetivo"),
      "Patrimonio Neto 155.000 €",
    );

    const priorInput = screen.getByLabelText("Acumulado previo a la app");
    await user.clear(priorInput);
    await user.type(priorInput, "1500");

    // Cambiamos a net_worth_target
    await user.click(screen.getByLabelText("Tipo de objetivo"));
    await user.click(
      await screen.findByRole("option", {
        name: "Meta de patrimonio / colchón",
      }),
    );

    expect(
      screen.queryByLabelText("Acumulado previo a la app"),
    ).not.toBeInTheDocument();

    const targetInput = screen.getByLabelText("Importe objetivo");
    await user.clear(targetInput);
    await user.type(targetInput, "155000");

    await user.click(screen.getByRole("button", { name: "Crear objetivo" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      year: 2026,
      name: "Patrimonio Neto 155.000 €",
      type: "net_worth_target",
      scope: "global",
      scopeIds: [],
      targetCents: 15500000,
      priorAccumulatedCents: 0,
    });
  });

  it("impide enviar si scope es accounts sin elementos seleccionados y envía correctamente al marcar una cuenta", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateGoalInput) => void>();

    render(
      <GoalModal
        open={true}
        onOpenChange={vi.fn()}
        defaultYear={2026}
        accounts={[ACCOUNT_1, ACCOUNT_2]}
        vehicles={[VEHICLE_1]}
        onSubmit={onSubmit}
      />,
    );

    await user.type(
      screen.getByLabelText("Nombre del objetivo"),
      "Ahorro en cuenta remunerada",
    );

    const targetInput = screen.getByLabelText("Importe objetivo");
    await user.clear(targetInput);
    await user.type(targetInput, "10000");

    await user.click(screen.getByLabelText("Ámbito"));
    await user.click(
      await screen.findByRole("option", { name: "Cuentas específicas" }),
    );

    await user.click(screen.getByRole("button", { name: "Crear objetivo" }));

    expect(
      await screen.findByText(
        "Debe seleccionar al menos un elemento para este ámbito",
      ),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("checkbox", { name: /Cuenta Remunerada/i }),
    );
    await user.click(screen.getByRole("button", { name: "Crear objetivo" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      year: 2026,
      name: "Ahorro en cuenta remunerada",
      type: "annual_savings",
      scope: "accounts",
      scopeIds: [ACCOUNT_2.id],
      targetCents: 1000000,
      priorAccumulatedCents: 0,
    });
  });

  it("en modo edición precarga los datos del objetivo y envía los cambios", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateGoalInput) => void>();

    render(
      <GoalModal
        open={true}
        onOpenChange={vi.fn()}
        defaultYear={2026}
        goal={EXISTING_GOAL}
        accounts={[ACCOUNT_1]}
        vehicles={[VEHICLE_1]}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByDisplayValue("Aportar a Fondos y ETFs")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Fondo de inversión" }),
    ).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "ETF" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Acción" })).not.toBeChecked();

    await user.click(screen.getByRole("checkbox", { name: "Acción" }));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      year: 2026,
      name: "Aportar a Fondos y ETFs",
      type: "annual_savings",
      scope: "vehicle_types",
      scopeIds: ["fund", "etf", "stock"],
      targetCents: 1200000,
      priorAccumulatedCents: 200000,
    });
  });

  it("en modo edición permite visualizar y desmarcar cuentas o vehículos huérfanos eliminados", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateGoalInput) => void>();
    const DELETED_ACCOUNT_ID = "55555555-5555-4555-8555-555555555555";

    const goalWithDeletedAccount: GoalDto = {
      ...EXISTING_GOAL,
      name: "Ahorro con cuenta borrada",
      scope: "accounts",
      scopeIds: [DELETED_ACCOUNT_ID, ACCOUNT_1.id],
      scopeLabels: ["Cuenta eliminada", ACCOUNT_1.name],
    };

    render(
      <GoalModal
        open={true}
        onOpenChange={vi.fn()}
        defaultYear={2026}
        goal={goalWithDeletedAccount}
        accounts={[ACCOUNT_1]}
        vehicles={[VEHICLE_1]}
        onSubmit={onSubmit}
      />,
    );

    const orphanCheckbox = screen.getByRole("checkbox", {
      name: /Cuenta eliminada/i,
    });
    expect(orphanCheckbox).toBeChecked();

    await user.click(orphanCheckbox);
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      year: 2026,
      name: "Ahorro con cuenta borrada",
      type: "annual_savings",
      scope: "accounts",
      scopeIds: [ACCOUNT_1.id],
      targetCents: 1200000,
      priorAccumulatedCents: 200000,
    });
  });

  it("muestra submitError y errores de carga del catálogo de cuentas/vehículos con opción de reintentar", async () => {
    const user = userEvent.setup();
    const onRetryAccounts = vi.fn();

    render(
      <GoalModal
        open={true}
        onOpenChange={vi.fn()}
        defaultYear={2026}
        accounts={[]}
        vehicles={[VEHICLE_1]}
        accountsError="Error al cargar el catálogo de cuentas"
        onRetryAccounts={onRetryAccounts}
        submitError="Error de negocio del servidor"
        onSubmit={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Error de negocio del servidor"),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Ámbito"));
    await user.click(
      await screen.findByRole("option", { name: "Cuentas específicas" }),
    );

    expect(
      await screen.findByText("Error al cargar el catálogo de cuentas"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetryAccounts).toHaveBeenCalledTimes(1);
  });

  it("muestra tipos de vehículo personalizados y preserva tipos ocultos seleccionados en ámbito vehicle_types", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateGoalInput) => void>();
    const customVehicleTypes: CatalogOptionDto[] = [
      {
        id: "00000000-0000-4000-8000-000000000201",
        catalogType: "vehicle_type",
        key: "fund_portfolio",
        label: "Cartera de fondos",
        shortLabel: "Cartera",
        sortOrder: 0,
        isSystem: true,
        isActive: true,
        usageCount: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "00000000-0000-4000-8000-000000000202",
        catalogType: "vehicle_type",
        key: "roboadvisor",
        label: "Roboadvisor",
        shortLabel: "Robo",
        sortOrder: 1,
        isSystem: false,
        isActive: false,
        usageCount: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ];

    const existingGoal: GoalDto = {
      ...EXISTING_GOAL,
      id: "44444444-4444-4444-8444-444444444444",
      name: "Meta carteras y robo",
      scope: "vehicle_types",
      scopeIds: ["roboadvisor"],
      scopeLabels: ["Roboadvisor"],
      targetCents: 600000,
      priorAccumulatedCents: 0,
    };

    render(
      <GoalModal
        open={true}
        onOpenChange={vi.fn()}
        defaultYear={2026}
        goal={existingGoal}
        accounts={[ACCOUNT_1]}
        vehicles={[VEHICLE_1]}
        vehicleTypes={customVehicleTypes}
        onSubmit={onSubmit}
      />,
    );

    expect(
      screen.getByRole("checkbox", { name: /Roboadvisor \(Oculto\)/i }),
    ).toBeChecked();

    await user.click(
      screen.getByRole("checkbox", { name: /Cartera de fondos/i }),
    );
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: "vehicle_types",
        scopeIds: ["roboadvisor", "fund_portfolio"],
      }),
    );
  });
});
