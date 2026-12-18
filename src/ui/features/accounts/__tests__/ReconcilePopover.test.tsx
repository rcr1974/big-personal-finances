import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReconcilePopover } from "@/ui/features/accounts/ReconcilePopover";

afterEach(() => {
  cleanup();
});

describe("ReconcilePopover", () => {
  it("calcula en vivo la diferencia y emite adjustmentCents = -1450 al cuadrar 1.000,00 € con saldo real 985,50 €", async () => {
    const user = userEvent.setup();
    const onReconcile = vi.fn();

    render(
      <ReconcilePopover
        accountName="Cuenta Nómina"
        baseBalanceCents={100000}
        currentAdjustmentCents={0}
        onReconcile={onReconcile}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Cuadrar saldo de Cuenta Nómina" }),
    );

    expect(await screen.findByText("Cuadrar saldo")).toBeInTheDocument();
    expect(screen.getByText("1.000,00 €")).toBeInTheDocument();

    const input = screen.getByLabelText("Saldo real en el banco");
    await user.clear(input);
    await user.type(input, "985,50");

    expect(screen.getByText("-14,50 €")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Aplicar cuadre" }));

    expect(onReconcile).toHaveBeenCalledTimes(1);
    expect(onReconcile).toHaveBeenCalledWith(-1450);
  });

  it("permite saldo real negativo y valida cuando el campo está vacío", async () => {
    const user = userEvent.setup();
    const onReconcile = vi.fn();

    render(
      <ReconcilePopover
        accountName="Efectivo Bróker"
        baseBalanceCents={5000}
        currentAdjustmentCents={0}
        onReconcile={onReconcile}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Cuadrar saldo de Efectivo Bróker" }),
    );

    const input = await screen.findByLabelText("Saldo real en el banco");
    await user.clear(input);

    await user.click(screen.getByRole("button", { name: "Aplicar cuadre" }));
    expect(onReconcile).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/importe válido/i);

    await user.type(input, "-10,00");
    expect(screen.getByText("-60,00 €")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Aplicar cuadre" }));
    expect(onReconcile).toHaveBeenCalledTimes(1);
    expect(onReconcile).toHaveBeenCalledWith(-6000);
  });
});
