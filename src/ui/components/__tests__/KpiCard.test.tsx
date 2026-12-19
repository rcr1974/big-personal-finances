import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { KpiCard } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";

afterEach(() => {
  cleanup();
});

describe("KpiCard", () => {
  it("muestra skeleton estructurado cuando isLoading es true sin renderizar el valor", () => {
    render(
      <KpiCard
        title="Valor actual de cartera"
        value="120.220,00 €"
        subtitle="A fecha de noviembre 2026"
        isLoading={true}
      />,
    );

    expect(screen.getByRole("status", { name: "Cargando indicador" })).toBeInTheDocument();
    expect(screen.queryByText("120.220,00 €")).not.toBeInTheDocument();
  });

  it("renderiza título, valor con tabular-nums, subtítulo y badge en tono por defecto", () => {
    render(
      <KpiCard
        title="Valor actual de cartera"
        value="120.220,00 €"
        subtitle="A fecha de noviembre 2026"
        badge={<PercentBadge variant="warning">Estimado</PercentBadge>}
      />,
    );

    expect(screen.getByText("Valor actual de cartera")).toBeInTheDocument();
    const valueEl = screen.getByText("120.220,00 €");
    expect(valueEl).toHaveClass("tabular-nums", "text-ink-primary");
    expect(screen.getByText("A fecha de noviembre 2026")).toBeInTheDocument();
    expect(screen.getByText("Estimado")).toBeInTheDocument();
  });

  it("aplica los tonos semánticos positive y negative al valor", () => {
    const { rerender } = render(
      <KpiCard
        title="Ganancia / Rentabilidad"
        value="+18.940,00 €"
        tone="positive"
        badge={<PercentBadge variant="positive">+18,7%</PercentBadge>}
      />,
    );

    expect(screen.getByText("+18.940,00 €")).toHaveClass(
      "tabular-nums",
      "text-positive-text",
    );

    rerender(
      <KpiCard
        title="Ganancia / Rentabilidad"
        value="-1.250,00 €"
        tone="negative"
        badge={<PercentBadge variant="negative">-4,2%</PercentBadge>}
      />,
    );

    expect(screen.getByText("-1.250,00 €")).toHaveClass(
      "tabular-nums",
      "text-negative",
    );
  });
});
