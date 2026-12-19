import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NetWorthHistoryPointDto } from "@/shared/contracts/dashboard.contract";
import {
  NetWorthChart,
  NetWorthTooltipContent,
} from "@/ui/features/dashboard/NetWorthChart";

afterEach(() => {
  cleanup();
});

const SAMPLE_POINTS: NetWorthHistoryPointDto[] = [
  {
    yearMonth: "2026-10",
    liquidityCents: 2150000,
    portfolioCents: 11200000,
    netWorthCents: 13350000,
    isEstimated: false,
  },
  {
    yearMonth: "2026-11",
    liquidityCents: 2300000,
    portfolioCents: 11740000,
    netWorthCents: 14040000,
    isEstimated: false,
  },
  {
    yearMonth: "2026-12",
    liquidityCents: 2431000,
    portfolioCents: 11854000,
    netWorthCents: 14285000,
    isEstimated: true,
  },
];

describe("NetWorthChart (Gráfica 1)", () => {
  it("muestra estados Loading, Empty y Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const { rerender } = render(
      <NetWorthChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={true}
      />,
    );
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();

    rerender(
      <NetWorthChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={false}
      />,
    );
    expect(
      screen.getByText(/Sin evolución patrimonial todavía/i),
    ).toBeInTheDocument();

    rerender(
      <NetWorthChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={false}
        error="Error al cargar la evolución patrimonial"
        onRetry={onRetry}
      />,
    );
    expect(
      screen.getByText("Error al cargar la evolución patrimonial"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renderiza el área apilada en jsdom con leyenda y permite cambiar rango (6M | 1A | Todo)", async () => {
    const user = userEvent.setup();
    const onRangeChange = vi.fn();

    render(
      <NetWorthChart
        points={SAMPLE_POINTS}
        range="1y"
        onRangeChange={onRangeChange}
        isLoading={false}
      />,
    );

    expect(screen.getByText("Evolución del patrimonio")).toBeInTheDocument();
    expect(screen.getByText("Liquidez")).toBeInTheDocument();
    expect(screen.getByText("Cartera")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "6M" }));
    expect(onRangeChange).toHaveBeenCalledWith("6m");

    await user.click(screen.getByRole("button", { name: "Todo" }));
    expect(onRangeChange).toHaveBeenCalledWith("all");
  });

  it("formatea el tooltip con Patrimonio neto, Liquidez, Cartera y aviso '(mes abierto / estimado)'", () => {
    const { rerender } = render(
      <NetWorthTooltipContent
        active={true}
        payload={[{ payload: SAMPLE_POINTS[2] }]}
      />,
    );

    expect(screen.getByText("Diciembre 2026")).toBeInTheDocument();
    expect(screen.getByText("(mes abierto / estimado)")).toBeInTheDocument();
    expect(screen.getByText("142.850,00 €")).toBeInTheDocument();
    expect(screen.getByText("24.310,00 €")).toBeInTheDocument();
    expect(screen.getByText("118.540,00 €")).toBeInTheDocument();

    rerender(
      <NetWorthTooltipContent
        active={true}
        payload={[{ payload: SAMPLE_POINTS[0] }]}
      />,
    );

    expect(screen.getByText("Octubre 2026")).toBeInTheDocument();
    expect(
      screen.queryByText("(mes abierto / estimado)"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("133.500,00 €")).toBeInTheDocument();
    expect(screen.getByText("21.500,00 €")).toBeInTheDocument();
    expect(screen.getByText("112.000,00 €")).toBeInTheDocument();
  });

  it("no renderiza nada en el tooltip cuando active es false o el payload es inválido", () => {
    const { container, rerender } = render(
      <NetWorthTooltipContent
        active={false}
        payload={[{ payload: SAMPLE_POINTS[0] }]}
      />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(
      <NetWorthTooltipContent active={true} payload={[{ payload: { bad: 1 } }]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renderiza correctamente puntos con liquidez negativa (descubierto) y cartera positiva", () => {
    const overdraftPoint: NetWorthHistoryPointDto = {
      yearMonth: "2026-12",
      liquidityCents: -100000,
      portfolioCents: 500000,
      netWorthCents: 400000,
      isEstimated: false,
    };

    render(
      <NetWorthChart
        points={[overdraftPoint]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={false}
      />,
    );
    expect(screen.getByText("Evolución del patrimonio")).toBeInTheDocument();

    render(
      <NetWorthTooltipContent
        active={true}
        payload={[{ payload: overdraftPoint }]}
      />,
    );
    expect(screen.getByText("-1.000,00 €")).toBeInTheDocument();
    expect(screen.getByText("5.000,00 €")).toBeInTheDocument();
    expect(screen.getByText("4.000,00 €")).toBeInTheDocument();
  });
});
