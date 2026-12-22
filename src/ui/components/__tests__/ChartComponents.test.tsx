import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BarChart3 } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartRangeSelector } from "@/ui/components/ChartRangeSelector";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { EmptyState } from "@/ui/components/EmptyState";

afterEach(() => {
  cleanup();
});

describe("ChartRangeSelector", () => {
  it("renderiza las opciones 6M, 1A y Todo y emite el rango seleccionado", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<ChartRangeSelector value="1y" onChange={onChange} />);

    expect(screen.getByRole("button", { name: "1A" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "6M" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await user.click(screen.getByRole("button", { name: "6M" }));
    expect(onChange).toHaveBeenCalledWith("6m");

    await user.click(screen.getByRole("button", { name: "Todo" }));
    expect(onChange).toHaveBeenCalledWith("all");
  });
});

describe("ChartTooltip", () => {
  it("muestra título, filas con color, pie resumen y clase tabular-nums", () => {
    const { container } = render(
      <ChartTooltip
        title="Noviembre 2026"
        items={[
          {
            label: "Ingresos",
            value: "3.850,00 €",
            color: "var(--color-positive)",
          },
          {
            label: "Gastos",
            value: "2.180,00 €",
            color: "var(--color-negative)",
          },
        ]}
        footer={{ label: "Tasa de ahorro", value: "43,4%" }}
      />,
    );

    expect(screen.getByText("Noviembre 2026")).toBeInTheDocument();
    expect(screen.getByText("3.850,00 €")).toBeInTheDocument();
    expect(screen.getByText("2.180,00 €")).toBeInTheDocument();
    expect(screen.getByText("Tasa de ahorro")).toBeInTheDocument();
    expect(screen.getByText("43,4%")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("tabular-nums");
  });
});

describe("ChartCard", () => {
  it("muestra estado Loading, Empty, Error y contenido normal", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const { rerender } = render(
      <ChartCard title="Evolución" isLoading={true}>
        <div>Gráfica</div>
      </ChartCard>,
    );
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();
    expect(screen.queryByText("Gráfica")).not.toBeInTheDocument();

    rerender(
      <ChartCard
        title="Evolución"
        isEmpty={true}
        emptyState={
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="Sin datos"
            description="Registra tu primer flujo mensual"
          />
        }
      >
        <div>Gráfica</div>
      </ChartCard>,
    );
    expect(screen.getByText("Sin datos")).toBeInTheDocument();

    rerender(
      <ChartCard
        title="Evolución"
        error="Error al cargar histórico"
        onRetry={onRetry}
      >
        <div>Gráfica</div>
      </ChartCard>,
    );
    expect(screen.getByText("Error al cargar histórico")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <ChartCard
        title="Evolución"
        headerAction={<div data-testid="chart-header-action">Acción</div>}
      >
        <div>Gráfica</div>
      </ChartCard>,
    );
    expect(screen.getByText("Gráfica")).toBeInTheDocument();
    const headerActionWrapper = screen.getByTestId("chart-header-action").parentElement;
    expect(headerActionWrapper).toHaveClass("min-w-0", "max-w-full");
  });
});
