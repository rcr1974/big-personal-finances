import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InlineMoneyCell } from "@/ui/components/InlineMoneyCell";

afterEach(() => {
  cleanup();
});

describe("InlineMoneyCell", () => {
  it("activa MoneyInput al hacer clic, emite 250000 al escribir '2500,00' y pulsar Enter", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <InlineMoneyCell
        valueCents={100000}
        onSave={onSave}
        ariaLabel="Ingresos de Cuenta Nómina"
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Ingresos de Cuenta Nómina",
    });
    expect(trigger).toHaveTextContent("1.000,00 €");
    expect(trigger).toHaveClass("tabular-nums");

    await user.click(trigger);

    const input = screen.getByRole("textbox", {
      name: "Ingresos de Cuenta Nómina",
    });
    await user.clear(input);
    await user.type(input, "2500,00{Enter}");

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(250000);
  });

  it("cancela la edición con Escape sin emitir cambios", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <InlineMoneyCell
        valueCents={100000}
        onSave={onSave}
        ariaLabel="Gastos de Cuenta Nómina"
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Gastos de Cuenta Nómina" }),
    );
    const input = screen.getByRole("textbox", {
      name: "Gastos de Cuenta Nómina",
    });
    await user.clear(input);
    await user.type(input, "999,00{Escape}");

    expect(onSave).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Gastos de Cuenta Nómina" }),
    ).toHaveTextContent("1.000,00 €");
  });

  it("confirma la edición válida al perder foco (onBlur)", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <div>
        <InlineMoneyCell
          valueCents={0}
          onSave={onSave}
          ariaLabel="Ingresos de Cuenta Ahorro"
        />
        <button type="button">Fuera</button>
      </div>,
    );

    await user.click(
      screen.getByRole("button", { name: "Ingresos de Cuenta Ahorro" }),
    );
    const input = screen.getByRole("textbox", {
      name: "Ingresos de Cuenta Ahorro",
    });
    await user.clear(input);
    await user.type(input, "35,40");
    await user.click(screen.getByRole("button", { name: "Fuera" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(3540);
  });

  it("impide guardar texto inválido mostrando error de validación", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <InlineMoneyCell
        valueCents={10000}
        onSave={onSave}
        allowNegative={false}
        ariaLabel="Ingresos de Cuenta Nómina"
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Ingresos de Cuenta Nómina" }),
    );
    const input = screen.getByRole("textbox", {
      name: "Ingresos de Cuenta Nómina",
    });
    await user.clear(input);
    await user.type(input, "abc{Enter}");

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/importe/i);
  });
});
