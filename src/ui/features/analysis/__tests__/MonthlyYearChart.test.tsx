import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MonthlyCellDto } from "@/shared/contracts/instruments.contract";
import {
  MonthlyYearChart,
  MonthlyYearTooltipContent,
} from "@/ui/features/analysis/MonthlyYearChart";

afterEach(() => {
  cleanup();
});

function buildSampleSeries(year: number): MonthlyCellDto[] {
  const returnsByMonth: Record<number, number | null> = {
    1: 215,
    2: 140,
    3: -110,
    4: 320,
    5: null,
    6: null,
    7: 185,
    8: 90,
    9: -45,
    10: -54,
    11: -31,
    12: -298,
  };
  const pricesByMonth: Record<number, string | null> = {
    1: "213.629",
    2: "216.620",
    3: "214.237",
    4: "221.093",
    5: null,
    6: null,
    7: "225.183",
    8: "227.210",
    9: "226.188",
    10: "224.967",
    11: "224.260",
    12: "217.572",
  };

  return Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const yearMonth = `${year}-${String(month).padStart(2, "0")}`;
    const ret = returnsByMonth[month] ?? null;
    const price = pricesByMonth[month] ?? null;
    return {
      month,
      yearMonth,
      closePrice: price,
      storedReturnBps: ret,
      effectiveReturnBps: ret,
      returnOrigin: ret !== null ? "stored" : "missing",
      source: ret !== null ? "csv" : null,
    };
  });
}

describe("MonthlyYearChart (Gráfica 7)", () => {
  it("muestra título con año, navegador compacto de años, toggle Variación/Precio y permite navegar con flechas y popover", async () => {
    const user = userEvent.setup();
    const onSelectYear = vi.fn();

    render(
      <MonthlyYearChart
        availableYears={[2026, 2025, 2024]}
        selectedYear={2026}
        series={buildSampleSeries(2026)}
        isLoading={false}
        onSelectYear={onSelectYear}
      />,
    );

    expect(screen.getByText("Detalle mensual · 2026")).toBeInTheDocument();
    expect(
      screen.getByText("Variación mensual (%) respecto al mes anterior"),
    ).toBeInTheDocument();

    const prevButton = screen.getByRole("button", { name: "Año anterior" });
    const nextButton = screen.getByRole("button", { name: "Año siguiente" });
    const yearPickerButton = screen.getByRole("button", {
      name: /Seleccionar año mensual/i,
    });

    expect(yearPickerButton).toHaveTextContent("2026");
    expect(prevButton).toBeEnabled();
    expect(nextButton).toBeDisabled();

    // Navegar al año anterior con flecha izquierda
    await user.click(prevButton);
    expect(onSelectYear).toHaveBeenCalledWith(2025);

    // Abrir selector de años en popover y elegir 2024
    await user.click(yearPickerButton);
    const option2026 = screen.getByRole("button", { name: "2026" });
    const option2024 = screen.getByRole("button", { name: "2024" });
    expect(option2026).toHaveAttribute("aria-pressed", "true");
    expect(option2024).toHaveAttribute("aria-pressed", "false");

    await user.click(option2024);
    expect(onSelectYear).toHaveBeenCalledWith(2024);
    expect(
      screen.queryByRole("button", { name: "2024" }),
    ).not.toBeInTheDocument();

    const varToggle = screen.getByRole("button", { name: "Variación (%)" });
    const priceToggle = screen.getByRole("button", {
      name: "Precio cierre (Último)",
    });
    expect(varToggle).toHaveAttribute("aria-pressed", "true");
    expect(priceToggle).toHaveAttribute("aria-pressed", "false");

    await user.click(priceToggle);
    expect(priceToggle).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByText("Precio de cierre mensual (Último)"),
    ).toBeInTheDocument();
  });

  it("escala con históricos largos (25 años) sin renderizar todos los años en cabecera y respeta límites de flechas", async () => {
    const user = userEvent.setup();
    const onSelectYear = vi.fn();
    const twentyFiveYears = Array.from({ length: 25 }, (_, i) => 2025 - i);

    const { rerender } = render(
      <MonthlyYearChart
        availableYears={twentyFiveYears}
        selectedYear={2001}
        series={buildSampleSeries(2001)}
        isLoading={false}
        onSelectYear={onSelectYear}
      />,
    );

    // Con el popover cerrado, los años del histórico no se renderizan como pills en la cabecera
    expect(screen.queryByRole("button", { name: "2025" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "2011" })).not.toBeInTheDocument();

    // En el año más antiguo (2001): anterior deshabilitado, siguiente habilitado (2002)
    expect(
      screen.getByRole("button", { name: "Año anterior" }),
    ).toBeDisabled();
    const nextButton = screen.getByRole("button", { name: "Año siguiente" });
    expect(nextButton).toBeEnabled();

    await user.click(nextButton);
    expect(onSelectYear).toHaveBeenCalledWith(2002);

    // Al abrir el popover se muestran los 25 años y se puede saltar directo a 2011
    await user.click(
      screen.getByRole("button", { name: /Seleccionar año mensual/i }),
    );
    expect(screen.getByText("25 años")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "2011" }));
    expect(onSelectYear).toHaveBeenCalledWith(2011);

    // Si solo hay un año disponible, ambas flechas están deshabilitadas
    rerender(
      <MonthlyYearChart
        availableYears={[2025]}
        selectedYear={2025}
        series={buildSampleSeries(2025)}
        isLoading={false}
        onSelectYear={onSelectYear}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Año anterior" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Año siguiente" }),
    ).toBeDisabled();
  });

  it("muestra meses ausentes con N/D explícito en la serie mensual sin inventar ceros", () => {
    render(
      <MonthlyYearChart
        availableYears={[2026]}
        selectedYear={2026}
        series={buildSampleSeries(2026)}
        isLoading={false}
        onSelectYear={vi.fn()}
      />,
    );

    // Aviso / resumen accesible de meses N/D sin barra
    expect(
      screen.getByText(/Sin dato \(N\/D\) en: May, Jun/i),
    ).toBeInTheDocument();
  });

  it("muestra estados Loading, Empty sin datos mensuales y Error con Reintentar", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const emptySeries: MonthlyCellDto[] = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      yearMonth: `2023-${String(i + 1).padStart(2, "0")}`,
      closePrice: null,
      storedReturnBps: null,
      effectiveReturnBps: null,
      returnOrigin: "missing",
      source: null,
    }));

    const { rerender } = render(
      <MonthlyYearChart
        availableYears={[]}
        selectedYear={null}
        series={[]}
        isLoading={true}
        onSelectYear={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();

    rerender(
      <MonthlyYearChart
        availableYears={[2023]}
        selectedYear={2023}
        series={emptySeries}
        isLoading={false}
        onSelectYear={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/Sin datos mensuales registrados en 2023/i),
    ).toBeInTheDocument();

    rerender(
      <MonthlyYearChart
        availableYears={[2023]}
        selectedYear={2023}
        series={[]}
        isLoading={false}
        error="Error al cargar la serie mensual"
        onRetry={onRetry}
        onSelectYear={vi.fn()}
      />,
    );
    expect(
      screen.getByText("Error al cargar la serie mensual"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("formatea MonthlyYearTooltipContent con Variación mensual, Precio cierre (Último) y Origen", () => {
    const decCell: MonthlyCellDto = {
      month: 12,
      yearMonth: "2026-12",
      closePrice: "217.572",
      storedReturnBps: -298,
      effectiveReturnBps: -298,
      returnOrigin: "stored",
      source: "csv",
    };

    const { rerender } = render(
      <MonthlyYearTooltipContent active={true} cell={decCell} />,
    );

    expect(screen.getByText("Dic 2026")).toBeInTheDocument();
    expect(screen.getByText("Variación mensual")).toBeInTheDocument();
    expect(screen.getByText("-2,98%")).toBeInTheDocument();
    expect(screen.getByText("Precio cierre (Último)")).toBeInTheDocument();
    expect(screen.getByText("217,572")).toBeInTheDocument();
    expect(screen.getByText("Origen")).toBeInTheDocument();
    expect(screen.getByText("CSV")).toBeInTheDocument();

    const missingCell: MonthlyCellDto = {
      month: 5,
      yearMonth: "2026-05",
      closePrice: null,
      storedReturnBps: null,
      effectiveReturnBps: null,
      returnOrigin: "missing",
      source: null,
    };

    rerender(<MonthlyYearTooltipContent active={true} cell={missingCell} />);
    expect(screen.getByText("May 2026")).toBeInTheDocument();
    expect(screen.getAllByText("N/D")).toHaveLength(2);
    expect(screen.getByText("Sin dato")).toBeInTheDocument();
  });
});
