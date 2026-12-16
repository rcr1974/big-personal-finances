import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MoneyInput } from "@/ui/components/MoneyInput";

afterEach(() => {
  cleanup();
});

function ControlledMoneyInput({
  initialCents = null,
  allowNegative = false,
  error,
  onChangeCentsSpy,
}: {
  initialCents?: number | null;
  allowNegative?: boolean;
  error?: string;
  onChangeCentsSpy: (cents: number | null) => void;
}) {
  const [value, setValue] = useState<number | null>(initialCents);

  return (
    <MoneyInput
      aria-label="Importe"
      valueCents={value}
      allowNegative={allowNegative}
      {...(error !== undefined ? { error } : {})}
      onChangeCents={(next) => {
        setValue(next);
        onChangeCentsSpy(next);
      }}
    />
  );
}

describe("MoneyInput", () => {
  it("emite céntimos enteros exactos al escribir importes decimales en español", async () => {
    const user = userEvent.setup();
    const onChangeCents = vi.fn<(cents: number | null) => void>();

    render(<ControlledMoneyInput onChangeCentsSpy={onChangeCents} />);
    const input = screen.getByLabelText("Importe");

    await user.type(input, "1234,56");
    expect(onChangeCents).toHaveBeenLastCalledWith(123456);

    await user.clear(input);
    await user.type(input, "19,99");
    expect(onChangeCents).toHaveBeenLastCalledWith(1999);
  });

  it("impide valores negativos cuando allowNegative es false", async () => {
    const user = userEvent.setup();
    const onChangeCents = vi.fn<(cents: number | null) => void>();

    render(
      <ControlledMoneyInput
        allowNegative={false}
        onChangeCentsSpy={onChangeCents}
      />,
    );
    const input = screen.getByLabelText("Importe");

    await user.type(input, "-45,50");
    expect(onChangeCents).not.toHaveBeenCalledWith(-4550);
    expect(onChangeCents).toHaveBeenLastCalledWith(4550);
  });

  it("permite valores negativos cuando allowNegative es true", async () => {
    const user = userEvent.setup();
    const onChangeCents = vi.fn<(cents: number | null) => void>();

    render(
      <ControlledMoneyInput
        allowNegative={true}
        onChangeCentsSpy={onChangeCents}
      />,
    );
    const input = screen.getByLabelText("Importe");

    await user.type(input, "-4,50");
    expect(onChangeCents).toHaveBeenLastCalledWith(-450);
  });

  it("muestra el mensaje de error y marca aria-invalid=true cuando recibe prop error", () => {
    const onChangeCents = vi.fn<(cents: number | null) => void>();

    render(
      <MoneyInput
        aria-label="Importe"
        valueCents={null}
        onChangeCents={onChangeCents}
        error="Introduce un importe válido"
      />,
    );

    const input = screen.getByLabelText("Importe");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Introduce un importe válido")).toBeInTheDocument();
  });
});
