import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { BucketsComparisonChart } from "@/ui/features/buckets/BucketsComparisonChart";
import { SAMPLE_BUCKETS_OVERVIEW } from "@/ui/features/buckets/__tests__/fixtures";

afterEach(() => {
  cleanup();
});

describe("BucketsComparisonChart", () => {
  it("muestra el título de Gráfica 8 y alterna entre Porcentaje (%) e Importe (€)", async () => {
    const user = userEvent.setup();

    render(
      <BucketsComparisonChart buckets={SAMPLE_BUCKETS_OVERVIEW.buckets} />,
    );

    expect(
      screen.getByText("Distribución real frente a objetivo"),
    ).toBeInTheDocument();

    const pctBtn = screen.getByRole("button", { name: "Porcentaje (%)" });
    const eurBtn = screen.getByRole("button", { name: "Importe (€)" });

    expect(pctBtn).toHaveAttribute("aria-pressed", "true");
    expect(eurBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Real (%)")).toBeInTheDocument();
    expect(screen.getByText("Objetivo (%)")).toBeInTheDocument();

    await user.click(eurBtn);

    expect(pctBtn).toHaveAttribute("aria-pressed", "false");
    expect(eurBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Real (€)")).toBeInTheDocument();
    expect(screen.getByText("Objetivo (€)")).toBeInTheDocument();
  });
});
