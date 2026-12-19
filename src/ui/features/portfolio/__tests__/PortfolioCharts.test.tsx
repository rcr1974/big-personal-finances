import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  PortfolioHistoryPointDto,
  VehicleHistoryPointDto,
} from "@/shared/contracts/portfolio.contract";
import {
  PortfolioEvolutionChart,
  PortfolioEvolutionTooltipContent,
  PortfolioValueDot,
} from "@/ui/features/portfolio/PortfolioEvolutionChart";
import {
  VehicleHistoryChart,
  VehicleHistoryTooltipContent,
} from "@/ui/features/portfolio/VehicleHistoryChart";

afterEach(() => {
  cleanup();
});

const PORTFOLIO_POINTS: PortfolioHistoryPointDto[] = [
  {
    yearMonth: "2026-10",
    totalValueCents: 11200000,
    netContributedCents: 10000000,
    gainLossCents: 1200000,
    gainLossRatio: 0.12,
    isEstimated: false,
  },
  {
    yearMonth: "2026-11",
    totalValueCents: 12022000,
    netContributedCents: 10128000,
    gainLossCents: 1894000,
    gainLossRatio: 0.187006,
    isEstimated: true,
  },
];

const VEHICLE_POINTS: VehicleHistoryPointDto[] = [
  {
    yearMonth: "2026-10",
    totalValueCents: 4500000,
    netContributedCents: 3850000,
    gainLossCents: 650000,
    gainLossRatio: 0.168831,
    isEstimated: false,
    monthlyChangeCents: null,
  },
  {
    yearMonth: "2026-11",
    totalValueCents: 4622000,
    netContributedCents: 3850000,
    gainLossCents: 772000,
    gainLossRatio: 0.200519,
    isEstimated: true,
    monthlyChangeCents: 122000,
  },
];

describe("PortfolioEvolutionChart (Gráfica 3)", () => {
  it("muestra estados Loading, Empty y Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const { rerender } = render(
      <PortfolioEvolutionChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={true}
      />,
    );
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();

    rerender(
      <PortfolioEvolutionChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={false}
      />,
    );
    expect(
      screen.getByText(/Sin historial de cartera todavía/i),
    ).toBeInTheDocument();

    rerender(
      <PortfolioEvolutionChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={false}
        error="Error al consultar evolución"
        onRetry={onRetry}
      />,
    );
    expect(
      screen.getByText("Error al consultar evolución"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renderiza la gráfica con datos en jsdom y permite cambiar de rango (6M | 1A | Todo)", async () => {
    const user = userEvent.setup();
    const onRangeChange = vi.fn();

    render(
      <PortfolioEvolutionChart
        points={PORTFOLIO_POINTS}
        range="1y"
        onRangeChange={onRangeChange}
        isLoading={false}
      />,
    );

    expect(screen.getByText("Evolución de cartera")).toBeInTheDocument();
    expect(screen.getByText("Valor de cartera")).toBeInTheDocument();
    expect(screen.getByText("Aportado neto")).toBeInTheDocument();
    expect(screen.getByText(/Estimado por arrastre/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "6M" }));
    expect(onRangeChange).toHaveBeenCalledWith("6m");

    await user.click(screen.getByRole("button", { name: "Todo" }));
    expect(onRangeChange).toHaveBeenCalledWith("all");
  });

  it("formatea el tooltip de cartera incluyendo etiqueta '(estimado por arrastre)' y ratio nulo", () => {
    const { rerender } = render(
      <PortfolioEvolutionTooltipContent
        active={true}
        payload={[{ payload: PORTFOLIO_POINTS[1] }]}
      />,
    );

    expect(screen.getByText("Noviembre 2026")).toBeInTheDocument();
    expect(screen.getByText("(estimado por arrastre)")).toBeInTheDocument();
    expect(screen.getByText("120.220,00 €")).toBeInTheDocument();
    expect(screen.getByText("101.280,00 €")).toBeInTheDocument();
    expect(screen.getByText("+18.940,00 €")).toBeInTheDocument();
    expect(screen.getByText("+18,7%")).toBeInTheDocument();

    rerender(
      <PortfolioEvolutionTooltipContent
        active={true}
        payload={[
          {
            payload: {
              ...PORTFOLIO_POINTS[0],
              netContributedCents: 0,
              gainLossCents: 0,
              gainLossRatio: null,
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("Octubre 2026")).toBeInTheDocument();
    expect(
      screen.queryByText("(estimado por arrastre)"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("renderiza punto hueco en carry-forward (isEstimated=true) y punto sólido cuando es valoración confirmada", () => {
    const { container, rerender } = render(
      <svg>
        <PortfolioValueDot
          cx={100}
          cy={50}
          payload={{ isEstimated: true }}
        />
      </svg>,
    );

    const estimatedCircle = container.querySelector("circle");
    expect(estimatedCircle).toHaveAttribute("fill", "var(--color-surface)");
    expect(estimatedCircle).toHaveAttribute("stroke", "var(--color-brand)");
    expect(estimatedCircle).toHaveAttribute("data-estimated", "true");

    rerender(
      <svg>
        <PortfolioValueDot
          cx={100}
          cy={50}
          payload={{ isEstimated: false }}
        />
      </svg>,
    );

    const confirmedCircle = container.querySelector("circle");
    expect(confirmedCircle).toHaveAttribute("fill", "var(--color-brand)");
    expect(confirmedCircle).toHaveAttribute("data-estimated", "false");
  });
});

describe("VehicleHistoryChart (Gráfica 4)", () => {
  it("renderiza estados Empty y datos con selector de rango", async () => {
    const user = userEvent.setup();
    const onRangeChange = vi.fn();

    const { rerender } = render(
      <VehicleHistoryChart
        points={[]}
        range="1y"
        onRangeChange={onRangeChange}
        isLoading={false}
      />,
    );

    expect(
      screen.getByText(/Sin historial registrado todavía/i),
    ).toBeInTheDocument();

    rerender(
      <VehicleHistoryChart
        points={VEHICLE_POINTS}
        range="1y"
        onRangeChange={onRangeChange}
        isLoading={false}
      />,
    );

    expect(screen.getByText("Histórico del vehículo")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "6M" }));
    expect(onRangeChange).toHaveBeenCalledWith("6m");
  });

  it("incluye variación mensual y estado '(estimado por arrastre)' en el tooltip del vehículo", () => {
    const { rerender } = render(
      <VehicleHistoryTooltipContent
        active={true}
        payload={[{ payload: VEHICLE_POINTS[1] }]}
      />,
    );

    expect(screen.getByText("Noviembre 2026")).toBeInTheDocument();
    expect(screen.getByText("(estimado por arrastre)")).toBeInTheDocument();
    expect(screen.getByText("46.220,00 €")).toBeInTheDocument();
    expect(screen.getByText("38.500,00 €")).toBeInTheDocument();
    expect(screen.getByText("+1.220,00 €")).toBeInTheDocument();
    expect(screen.getByText("+20,1%")).toBeInTheDocument();

    rerender(
      <VehicleHistoryTooltipContent
        active={true}
        payload={[{ payload: VEHICLE_POINTS[0] }]}
      />,
    );

    expect(screen.getByText("Octubre 2026")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
