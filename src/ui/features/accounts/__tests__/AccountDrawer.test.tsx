import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AccountDto,
  CreateAccountInput,
} from "@/shared/contracts/accounts.contract";
import { AccountDrawer } from "@/ui/features/accounts/AccountDrawer";

afterEach(() => {
  cleanup();
});

const SAMPLE_ACCOUNT: AccountDto = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Cuenta Nómina",
  institution: "ING",
  type: "checking",
  initialBalanceCents: 443000,
  currentBalanceCents: 485000,
  startMonth: "2026-01",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

describe("AccountDrawer", () => {
  it("impide enviar si name o institution están vacíos y muestra errores de validación inline", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateAccountInput) => void>();

    render(
      <AccountDrawer
        open={true}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(
      await screen.findByText("El nombre es obligatorio"),
    ).toBeInTheDocument();
    expect(screen.getByText("La entidad es obligatoria")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre de la cuenta")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Entidad")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("valida formato YYYY-MM en mes de inicio", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateAccountInput) => void>();

    render(
      <AccountDrawer
        open={true}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.type(screen.getByLabelText("Nombre de la cuenta"), "Cuenta Ahorro");
    await user.type(screen.getByLabelText("Entidad"), "MyInvestor");
    const monthInput = screen.getByLabelText("Mes de inicio");
    await user.clear(monthInput);
    await user.type(monthInput, "2026-13");

    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(
      await screen.findByText("Formato esperado YYYY-MM"),
    ).toBeInTheDocument();
    expect(monthInput).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("emite initialBalanceCents como entero exacto en céntimos al enviar datos válidos (incluyendo negativos)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateAccountInput) => void>();

    render(
      <AccountDrawer
        open={true}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.type(
      screen.getByLabelText("Nombre de la cuenta"),
      "  Cuenta Descubierto  ",
    );
    await user.type(screen.getByLabelText("Entidad"), "  Openbank  ");

    const balanceInput = screen.getByLabelText("Saldo inicial");
    await user.clear(balanceInput);
    await user.type(balanceInput, "-1234,56");

    const monthInput = screen.getByLabelText("Mes de inicio");
    await user.clear(monthInput);
    await user.type(monthInput, "2026-03");

    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Cuenta Descubierto",
      institution: "Openbank",
      type: "checking",
      initialBalanceCents: -123456,
      startMonth: "2026-03",
      bucketKey: null,
      kidRiskLevel: null,
    });
  });

  it("precarga datos en modo edición y envía los cambios validados", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateAccountInput) => void>();

    render(
      <AccountDrawer
        open={true}
        onOpenChange={vi.fn()}
        account={SAMPLE_ACCOUNT}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText("Editar cuenta")).toBeInTheDocument();
    const nameInput = screen.getByLabelText("Nombre de la cuenta");
    expect(nameInput).toHaveValue("Cuenta Nómina");
    expect(screen.getByLabelText("Entidad")).toHaveValue("ING");
    expect(screen.getByLabelText("Saldo inicial")).toHaveValue("4.430,00");
    expect(screen.getByLabelText("Mes de inicio")).toHaveValue("2026-01");

    await user.clear(nameInput);
    await user.type(nameInput, "Cuenta Nómina Principal");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Cuenta Nómina Principal",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 443000,
      startMonth: "2026-01",
      bucketKey: null,
      kidRiskLevel: null,
    });
  });

  it("permite seleccionar y limpiar cubo patrimonial y nivel KID", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(values: CreateAccountInput) => void>();

    render(
      <AccountDrawer
        open={true}
        onOpenChange={vi.fn()}
        account={{
          ...SAMPLE_ACCOUNT,
          bucketKey: "safety_liquidity",
          kidRiskLevel: 1,
        }}
        onSubmit={onSubmit}
      />,
    );

    const kidGroup = screen.getByRole("group", {
      name: "Nivel de riesgo KID (0 a 7)",
    });
    expect(
      within(kidGroup).getByRole("button", { name: "1" }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(within(kidGroup).getByRole("button", { name: "0" }));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucketKey: "safety_liquidity",
        kidRiskLevel: 0,
      }),
    );
  });
});
