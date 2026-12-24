import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ValuationDto } from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { ValuationDrawer } from "@/ui/features/portfolio/ValuationDrawer";

afterEach(() => {
  cleanup();
});

const SAMPLE_VEHICLE: VehicleDto = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Vanguard S&P 500 UCITS ETF",
  isinOrTicker: "IE00B3XXRP09",
  yahooTicker: null,
  type: "etf",
  institution: "Interactive Brokers",
  initialValueCents: 2640000,
  currentValueCents: 3142000,
  startMonth: "2026-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-10-31T10:00:00.000Z",
};

const EXISTING_VALUATION: ValuationDto = {
  id: "22222222-2222-4222-8222-222222222222",
  vehicleId: SAMPLE_VEHICLE.id,
  yearMonth: "2026-10",
  totalValueCents: 3142000,
  infoUnits: "312.5",
  infoUnitPriceCents: 10054,
  monthlyChangeCents: 502000,
  monthlyChangeRatio: 0.190151,
  updatedAt: "2026-10-31T10:00:00.000Z",
};

describe("ValuationDrawer", () => {
  it("el botón 'Usar Uds × Precio' rellena el valor total solo al pulsarlo y envía el payload correcto", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <ValuationDrawer
        open={true}
        onOpenChange={vi.fn()}
        vehicle={SAMPLE_VEHICLE}
        netContributedCents={2640000}
        currentValueCents={3142000}
        defaultYearMonth="2026-11"
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText("Actualizar valoración")).toBeInTheDocument();
    expect(
      screen.getByText("Vanguard S&P 500 UCITS ETF · IE00B3XXRP09"),
    ).toBeInTheDocument();
    expect(screen.getByText(/26\.400,00 €/)).toBeInTheDocument();

    const totalInput = screen.getByLabelText("Valor total actual (€)");
    expect(totalInput).toHaveValue("31.420,00");

    // Escribir unidades y precio NO debe sobrescribir automáticamente el valor total
    const unitsInput = screen.getByLabelText("Unidades");
    const unitPriceInput = screen.getByLabelText("Precio unitario (€)");

    await user.type(unitsInput, "312,50");
    await user.type(unitPriceInput, "102,72");
    await user.tab();

    expect(totalInput).toHaveValue("31.420,00");

    // Solo al pulsar el botón auxiliar se actualiza el valor total
    await user.click(
      screen.getByRole("button", { name: /Usar Uds × Precio/i }),
    );
    expect(totalInput).toHaveValue("32.100,00");

    await user.click(
      screen.getByRole("button", { name: "Guardar valoración" }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        vehicleId: SAMPLE_VEHICLE.id,
        yearMonth: "2026-11",
        input: {
          totalValueCents: 3210000,
          infoUnits: "312.50",
          infoUnitPriceCents: 10272,
        },
      });
    });
  });

  it("impide enviar valores inválidos: mes mal formateado, mes anterior a startMonth o importe vacío", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <ValuationDrawer
        open={true}
        onOpenChange={vi.fn()}
        vehicle={SAMPLE_VEHICLE}
        defaultYearMonth="2026-11"
        onSubmit={onSubmit}
      />,
    );

    const monthInput = screen.getByLabelText("Mes de valoración");
    const totalInput = screen.getByLabelText("Valor total actual (€)");

    // 1. Formato de mes inválido
    await user.clear(monthInput);
    await user.type(monthInput, "2026-13");
    await user.click(
      screen.getByRole("button", { name: "Guardar valoración" }),
    );

    expect(
      await screen.findByText(/Formato esperado YYYY-MM/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // 2. Mes anterior a vehicle.startMonth (2026-01)
    await user.clear(monthInput);
    await user.type(monthInput, "2025-12");
    await user.click(
      screen.getByRole("button", { name: "Guardar valoración" }),
    );

    expect(
      await screen.findByText(/anterior al inicio del vehículo \(2026-01\)/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // 3. El signo negativo se descarta (allowNegative=false) y dejar el importe vacío falla validación Zod
    await user.clear(monthInput);
    await user.type(monthInput, "2026-11");
    await user.clear(totalInput);
    await user.type(totalInput, "-500");
    await user.tab();
    expect(totalInput).toHaveValue("500,00");

    await user.clear(totalInput);
    await user.tab();
    await user.click(
      screen.getByRole("button", { name: "Guardar valoración" }),
    );

    expect(
      await screen.findByText(/Introduce un importe válido/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("precarga datos en modo edición, bloquea el mes y muestra errores del servidor", () => {
    render(
      <ValuationDrawer
        open={true}
        onOpenChange={vi.fn()}
        vehicle={SAMPLE_VEHICLE}
        initialValuation={EXISTING_VALUATION}
        submitError="No se pudo guardar la valoración en el servidor."
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByText("Editar valoración")).toBeInTheDocument();
    const monthInput = screen.getByLabelText("Mes de valoración");
    expect(monthInput).toHaveValue("2026-10");
    expect(monthInput).toBeDisabled();

    expect(screen.getByLabelText("Valor total actual (€)")).toHaveValue(
      "31.420,00",
    );
    expect(screen.getByLabelText("Unidades")).toHaveValue("312.5");
    expect(screen.getByLabelText("Precio unitario (€)")).toHaveValue("100,54");
    expect(
      screen.getByText("No se pudo guardar la valoración en el servidor."),
    ).toBeInTheDocument();
  });
});
