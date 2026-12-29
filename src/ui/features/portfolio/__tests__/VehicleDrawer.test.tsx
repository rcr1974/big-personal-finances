import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  CreateVehicleInput,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { VehicleDrawer } from "@/ui/features/portfolio/VehicleDrawer";

afterEach(() => {
  cleanup();
});

const SAMPLE_VEHICLE: VehicleDto = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Vanguard S&P 500 UCITS ETF",
  isinOrTicker: "IE00B3XXRP09",
  yahooTicker: null,
  type: "etf",
  institution: "Interactive Brokers",
  initialValueCents: 2640000,
  currentValueCents: 3210000,
  startMonth: "2026-01",
  infoUnits: "312.5",
  infoUnitPriceCents: 10272,
  infoUpdatedAt: "2026-03-01T10:00:00.000Z",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-03-01T10:00:00.000Z",
};

describe("VehicleDrawer", () => {
  it("impide enviar si name o institution están vacíos y muestra errores de validación inline", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateVehicleInput) => void>();

    render(
      <VehicleDrawer
        open={true}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));

    expect(
      await screen.findByText("El nombre es obligatorio"),
    ).toBeInTheDocument();
    expect(screen.getByText("La entidad es obligatoria")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre del vehículo")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Entidad")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("valida formato YYYY-MM en mes de inicio y formato decimal en participaciones informativas", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateVehicleInput) => void>();

    render(
      <VehicleDrawer
        open={true}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.type(
      screen.getByLabelText("Nombre del vehículo"),
      "Fidelity MSCI World",
    );
    await user.type(screen.getByLabelText("Entidad"), "MyInvestor");

    const monthInput = screen.getByLabelText("Mes de inicio");
    await user.clear(monthInput);
    await user.type(monthInput, "2026-99");

    const unitsInput = screen.getByLabelText("Unidades / participaciones");
    await user.type(unitsInput, "-10,5");

    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));

    expect(
      await screen.findByText("Formato esperado YYYY-MM"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Formato decimal inválido (ej. 12.3456)"),
    ).toBeInTheDocument();
    expect(monthInput).toHaveAttribute("aria-invalid", "true");
    expect(unitsInput).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("no modifica initialValueCents automáticamente al rellenar datos informativos y solo lo actualiza al pulsar 'Usar Uds × Precio'", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateVehicleInput) => void>();

    render(
      <VehicleDrawer
        open={true}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const initialValueInput = screen.getByLabelText("Valor inicial");
    expect(initialValueInput).toHaveValue("0,00");

    const helperButton = screen.getByRole("button", {
      name: "Usar Uds × Precio",
    });
    expect(helperButton).toBeDisabled();

    // Rellenar unidades y precio informativo
    await user.type(
      screen.getByLabelText("Unidades / participaciones"),
      "10,5",
    );
    expect(helperButton).toBeDisabled();

    const priceInput = screen.getByLabelText("Precio unitario");
    await user.type(priceInput, "123,45");

    // El botón se habilita, pero el valor inicial NO ha cambiado automáticamente
    expect(helperButton).toBeEnabled();
    expect(initialValueInput).toHaveValue("0,00");

    // Al pulsar "Usar Uds × Precio" se rellena con 1.296,23 (129623 céntimos)
    await user.click(helperButton);
    expect(initialValueInput).toHaveValue("1.296,23");

    // El usuario puede editar manualmente el valor inicial antes de guardar
    await user.clear(initialValueInput);
    await user.type(initialValueInput, "1300,00");

    await user.type(
      screen.getByLabelText("Nombre del vehículo"),
      "  Fidelity MSCI World  ",
    );
    await user.type(
      screen.getByLabelText("ISIN (opcional)"),
      " ie00byx5nx33 ",
    );
    await user.type(
      screen.getByLabelText("Ticker Yahoo Finance (opcional)"),
      " 0p000185p2.f ",
    );
    await user.type(screen.getByLabelText("Entidad"), " MyInvestor ");

    const monthInput = screen.getByLabelText("Mes de inicio");
    await user.clear(monthInput);
    await user.type(monthInput, "2026-02");

    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Fidelity MSCI World",
      isinOrTicker: "IE00BYX5NX33",
      yahooTicker: "0P000185P2.F",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 130000,
      startMonth: "2026-02",
      infoUnits: "10.5",
      infoUnitPriceCents: 12345,
      bucketKey: null,
      kidRiskLevel: null,
    });
  });

  it("precarga datos en modo edición y permite limpiar los campos informativos enviando null", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateVehicleInput) => void>();

    render(
      <VehicleDrawer
        open={true}
        onOpenChange={vi.fn()}
        vehicle={SAMPLE_VEHICLE}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText("Editar vehículo")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre del vehículo")).toHaveValue(
      "Vanguard S&P 500 UCITS ETF",
    );
    expect(screen.getByLabelText("ISIN (opcional)")).toHaveValue(
      "IE00B3XXRP09",
    );
    expect(screen.getByLabelText("Ticker Yahoo Finance (opcional)")).toHaveValue(
      "",
    );
    expect(screen.getByLabelText("Entidad")).toHaveValue("Interactive Brokers");
    expect(screen.getByLabelText("Valor inicial")).toHaveValue("26.400,00");
    expect(screen.getByLabelText("Mes de inicio")).toHaveValue("2026-01");
    expect(screen.getByLabelText("Unidades / participaciones")).toHaveValue(
      "312.5",
    );
    expect(screen.getByLabelText("Precio unitario")).toHaveValue("102,72");

    await user.clear(screen.getByLabelText("Unidades / participaciones"));
    await user.clear(screen.getByLabelText("Precio unitario"));
    await user.clear(screen.getByLabelText("ISIN (opcional)"));

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Vanguard S&P 500 UCITS ETF",
      isinOrTicker: null,
      yahooTicker: null,
      type: "etf",
      institution: "Interactive Brokers",
      initialValueCents: 2640000,
      startMonth: "2026-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      bucketKey: null,
      kidRiskLevel: null,
    });
  });

  it("precarga y permite actualizar cubo patrimonial y nivel KID en vehículo", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateVehicleInput) => void>();

    render(
      <VehicleDrawer
        open={true}
        onOpenChange={vi.fn()}
        vehicle={{
          ...SAMPLE_VEHICLE,
          bucketKey: "liquid_growth",
          kidRiskLevel: 5,
        }}
        onSubmit={onSubmit}
      />,
    );

    const kidGroup = screen.getByRole("group", {
      name: "Nivel de riesgo KID (0 a 7)",
    });
    expect(
      within(kidGroup).getByRole("button", { name: "5" }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(within(kidGroup).getByRole("button", { name: "6" }));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucketKey: "liquid_growth",
        kidRiskLevel: 6,
      }),
    );
  });

  it("valida formato estricto de Ticker Yahoo Finance y rechaza caracteres inseguros", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateVehicleInput) => void>();

    render(
      <VehicleDrawer
        open={true}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.type(
      screen.getByLabelText("Nombre del vehículo"),
      "Vanguard FTSE All-World",
    );
    await user.type(screen.getByLabelText("Entidad"), "Interactive Brokers");
    const yahooInput = screen.getByLabelText("Ticker Yahoo Finance (opcional)");
    await user.type(yahooInput, "https://bad/ticker");

    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));

    expect(
      await screen.findByText(/Formato de ticker Yahoo no válido/i),
    ).toBeInTheDocument();
    expect(yahooInput).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("muestra tipos personalizados del catálogo y preserva un tipo oculto como '(Oculto)' al editar", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateVehicleInput) => void>();
    const customCatalog: ListCatalogOptionsResponseDto = {
      accountTypes: [],
      vehicleTypes: [
        {
          id: "00000000-0000-4000-8000-000000000101",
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
          id: "00000000-0000-4000-8000-000000000102",
          catalogType: "vehicle_type",
          key: "roboadvisor",
          label: "Roboadvisor",
          shortLabel: "Robo",
          sortOrder: 1,
          isSystem: false,
          isActive: true,
          usageCount: 0,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "00000000-0000-4000-8000-000000000103",
          catalogType: "vehicle_type",
          key: "legacy_plan",
          label: "Plan Antiguo",
          shortLabel: "Antiguo",
          sortOrder: 2,
          isSystem: false,
          isActive: false,
          usageCount: 1,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    };

    const legacyVehicle: VehicleDto = {
      id: "11111111-1111-4111-8111-111111111999",
      name: "Plan Histórico",
      isinOrTicker: null,
      yahooTicker: null,
      type: "legacy_plan",
      institution: "Banco Local",
      initialValueCents: 100000,
      currentValueCents: 100000,
      startMonth: "2026-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: null,
      kidRiskLevel: null,
      archivedAt: null,
      hasHistory: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    render(
      <VehicleDrawer
        open={true}
        onOpenChange={vi.fn()}
        vehicle={legacyVehicle}
        catalogOptions={customCatalog}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByLabelText("Tipo de vehículo"));
    expect(
      await screen.findByRole("option", { name: "Plan Antiguo (Oculto)" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Roboadvisor" }));

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ type: "roboadvisor" }),
    );
  });
});
