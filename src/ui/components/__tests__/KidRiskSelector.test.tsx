import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KidRiskSelector } from "@/ui/components/KidRiskSelector";

afterEach(() => {
  cleanup();
});

describe("KidRiskSelector", () => {
  it("renderiza los 8 niveles 0..7 con aria-pressed accesible y selección activa", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<KidRiskSelector value={5} onChange={onChange} />);

    const group = screen.getByRole("group", {
      name: "Nivel de riesgo KID (0 a 7)",
    });

    for (let level = 0; level <= 7; level += 1) {
      const btn = within(group).getByRole("button", { name: String(level) });
      expect(btn).toHaveAttribute(
        "aria-pressed",
        level === 5 ? "true" : "false",
      );
    }

    await user.click(within(group).getByRole("button", { name: "2" }));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("permite limpiar la selección volviendo a pulsar el nivel activo o mediante el botón Limpiar", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <KidRiskSelector
        value={3}
        onChange={onChange}
        allowClear={true}
        showClearButton={true}
      />,
    );

    const group = screen.getByRole("group", {
      name: "Nivel de riesgo KID (0 a 7)",
    });

    await user.click(within(group).getByRole("button", { name: "3" }));
    expect(onChange).toHaveBeenLastCalledWith(null);

    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("no limpia al pulsar el nivel activo si allowClear es false y respeta disabled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { rerender } = render(
      <KidRiskSelector value={1} onChange={onChange} allowClear={false} />,
    );

    const group = screen.getByRole("group", {
      name: "Nivel de riesgo KID (0 a 7)",
    });
    await user.click(within(group).getByRole("button", { name: "1" }));
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <KidRiskSelector
        value={1}
        onChange={onChange}
        disabled={true}
        error="Nivel KID inválido"
      />,
    );

    const button4 = within(group).getByRole("button", { name: "4" });
    expect(button4).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Nivel KID inválido");
  });
});
