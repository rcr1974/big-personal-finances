import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MonthNavigator } from "@/ui/components/MonthNavigator";

afterEach(() => {
  cleanup();
});

describe("MonthNavigator", () => {
  it("muestra el mes formateado en español y avanza de 2026-12 a 2027-01", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<MonthNavigator value="2026-12" onChange={onChange} />);

    expect(screen.getByText("Diciembre 2026")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mes siguiente" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("2027-01");
  });

  it("retrocede de 2026-01 a 2025-12 al pulsar Mes anterior", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<MonthNavigator value="2026-01" onChange={onChange} />);

    expect(screen.getByText("Enero 2026")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mes anterior" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("2025-12");
  });

  it("deshabilita los botones cuando disabled=true", () => {
    render(
      <MonthNavigator value="2026-11" onChange={vi.fn()} disabled={true} />,
    );

    expect(screen.getByRole("button", { name: "Mes anterior" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Mes siguiente" }),
    ).toBeDisabled();
  });
});
