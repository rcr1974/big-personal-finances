import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MonthlyFlowHistoryPointDto } from "@/shared/contracts/monthly-flows.contract";
import {
  IncomeExpenseChart,
  IncomeExpenseTooltipContent,
} from "@/ui/features/accounts/IncomeExpenseChart";

afterEach(() => {
  cleanup();
});

const SAMPLE_POINTS: MonthlyFlowHistoryPointDto[] = [
  {
    yearMonth: "2026-10",
    incomeCents: 350000,
    expenseCents: 200000,
    netSavingsCents: 150000,
    savingsRateRatio: 0.428571,
    isClosed: true,
  },
  {
    yearMonth: "2026-11",
    incomeCents: 385000,
    expenseCents: 218000,
    netSavingsCents: 167000,
    savingsRateRatio: 0.433766,
    isClosed: false,
  },
];

describe("IncomeExpenseChart", () => {
  it("muestra estado Loading mientras carga la serie histórica", () => {
    render(
      <IncomeExpenseChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={true}
      />,
    );

    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();
  });

  it("muestra estado Empty cuando no hay puntos históricos", () => {
    render(
      <IncomeExpenseChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={false}
      />,
    );

    expect(
      screen.getByText("Registra tu primer flujo mensual para ver la evolución"),
    ).toBeInTheDocument();
  });

  it("muestra estado Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <IncomeExpenseChart
        points={[]}
        range="1y"
        onRangeChange={vi.fn()}
        isLoading={false}
        error="Error al consultar el histórico mensual"
        onRetry={onRetry}
      />,
    );

    expect(
      screen.getByText("Error al consultar el histórico mensual"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renderiza la gráfica con datos en jsdom sin fallos y permite cambiar de rango (6M | 1A | Todo)", async () => {
    const user = userEvent.setup();
    const onRangeChange = vi.fn();

    render(
      <IncomeExpenseChart
        points={SAMPLE_POINTS}
        range="1y"
        onRangeChange={onRangeChange}
        isLoading={false}
      />,
    );

    expect(
      screen.getByText("Evolución de ingresos, gastos y ahorro"),
    ).toBeInTheDocument();
    expect(screen.getByText("Ingresos")).toBeInTheDocument();
    expect(screen.getByText("Gastos")).toBeInTheDocument();
    expect(screen.getByText("Ahorro neto")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "6M" }));
    expect(onRangeChange).toHaveBeenCalledWith("6m");

    await user.click(screen.getByRole("button", { name: "Todo" }));
    expect(onRangeChange).toHaveBeenCalledWith("all");
  });

  it("formatea el tooltip personalizado con importes EUR, tasa de ahorro y tabular-nums", () => {
    const { rerender } = render(
      <IncomeExpenseTooltipContent
        active={true}
        payload={[{ payload: SAMPLE_POINTS[1] }]}
      />,
    );

    expect(screen.getByText("Noviembre 2026")).toBeInTheDocument();
    expect(screen.getByText("3.850,00 €")).toBeInTheDocument();
    expect(screen.getByText("2.180,00 €")).toBeInTheDocument();
    expect(screen.getByText("+1.670,00 €")).toBeInTheDocument();
    expect(screen.getByText("43,4%")).toBeInTheDocument();

    rerender(
      <IncomeExpenseTooltipContent
        active={true}
        payload={[
          {
            payload: {
              yearMonth: "2026-09",
              incomeCents: 0,
              expenseCents: 50000,
              netSavingsCents: -50000,
              savingsRateRatio: null,
              isClosed: false,
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("Septiembre 2026")).toBeInTheDocument();
    expect(screen.getByText("-500,00 €")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
