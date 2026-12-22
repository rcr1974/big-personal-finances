import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstrumentComparisonRowDto } from "@/shared/contracts/instruments.contract";
import {
  AnnualBarTooltipContent,
  AnnualComparisonBarChart,
} from "@/ui/features/analysis/AnnualComparisonBarChart";
import {
  AnnualComparisonLineChart,
  AnnualLineTooltipContent,
} from "@/ui/features/analysis/AnnualComparisonLineChart";
import { assignInstrumentColors } from "@/ui/features/analysis/utils";

afterEach(() => {
  cleanup();
});

function makeRow(
  id: string,
  name: string,
  options?: {
    isBenchmark?: boolean;
    returns?: Record<number, number | null>;
    base100?: Record<number, number | null>;
  },
): InstrumentComparisonRowDto {
  const years = [2022, 2023, 2024, 2025];
  const cellsByYear: InstrumentComparisonRowDto["cellsByYear"] = {};
  const base100ByYear: Record<string, number | null> = {};

  for (const year of years) {
    const val = options?.returns?.[year] ?? null;
    cellsByYear[String(year)] = {
      year,
      returnBps: val,
      origin: val !== null ? "explicit" : "missing",
      source: val !== null ? (options?.isBenchmark ? "system_seed" : "manual") : null,
    };
    base100ByYear[String(year)] = options?.base100?.[year] ?? null;
  }

  return {
    instrument: {
      id,
      name,
      isinOrTicker: null,
      type: options?.isBenchmark ? "index" : "fund",
      linkedVehicleId: null,
      linkedVehicleName: null,
      benchmarkKey: options?.isBenchmark ? "msci_world_eur" : null,
      isBenchmark: options?.isBenchmark ?? false,
      notes: null,
      annualYearsCount: 4,
      monthlyRecordsCount: 0,
      firstYear: 2022,
      lastYear: 2025,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    cellsByYear,
    base100ByYear,
    summary: {
      yearsWithData: 4,
      positiveYearsCount: 3,
      cagrBps: 1185,
      bestYear: { year: 2024, returnBps: 2660 },
      worstYear: { year: 2022, returnBps: -1278 },
      positiveYearsRatio: 0.75,
    },
  };
}

const SIX_ROWS: InstrumentComparisonRowDto[] = [
  makeRow("msci", "MSCI World (EUR, Acumulación)", {
    isBenchmark: true,
    returns: { 2022: -1278, 2023: 1960, 2024: 2660, 2025: 677 },
    base100: { 2022: 87.22, 2023: 104.32, 2024: 132.07, 2025: 141.01 },
  }),
  makeRow("f1", "Fidelity MSCI World", {
    returns: { 2022: -1295, 2023: 1948, 2024: 2641, 2025: 662 },
    base100: { 2022: 87.05, 2023: 104.01, 2024: 131.48, 2025: 140.18 },
  }),
  makeRow("f2", "Vanguard S&P 500 ETF", {
    returns: { 2022: -1304, 2023: 2210, 2024: 3320, 2025: 1015 },
    base100: { 2022: 86.96, 2023: 106.18, 2024: 141.43, 2025: 155.79 },
  }),
  makeRow("f3", "Indexa Acciones PP", {
    returns: { 2022: -1410, 2023: 1680, 2024: 2290, 2025: 540 },
    base100: { 2022: 85.9, 2023: 100.33, 2024: 123.31, 2025: 129.97 },
  }),
  makeRow("f4", "ASML Holding N.V.", {
    returns: { 2022: null, 2023: 3620, 2024: -80, 2025: 1450 },
    base100: { 2022: null, 2023: 136.2, 2024: 135.11, 2025: 154.7 },
  }),
  makeRow("f5", "Groupama Trésorerie IC", {
    returns: { 2022: null, 2023: 345, 2024: 382, 2025: 295 },
    base100: { 2022: null, 2023: 103.45, 2024: 107.4, 2025: 110.57 },
  }),
];

const YEARS = [2022, 2023, 2024, 2025];

describe("AnnualComparisonBarChart (Gráfica 5)", () => {
  it("selecciona MSCI World por defecto + 4 siguientes (límite 5), permite deseleccionar MSCI World y bloquea un 6.º", async () => {
    const user = userEvent.setup();
    const colorMap = assignInstrumentColors(SIX_ROWS);

    render(
      <AnnualComparisonBarChart
        years={YEARS}
        rows={SIX_ROWS}
        colorByInstrumentId={colorMap}
        isLoading={false}
      />,
    );

    expect(screen.getByText("Rentabilidad anual comparada")).toBeInTheDocument();
    expect(screen.getByText("Máx. 5 instrumentos")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Elegir \(5\/5\)$/i }),
    ).toBeInTheDocument();

    // Los 5 primeros tienen chip activo y el 6.º (Groupama) no
    expect(
      screen.getByRole("button", {
        name: /Quitar MSCI World \(EUR, Acumulación\)/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Quitar Groupama Trésorerie IC/i }),
    ).not.toBeInTheDocument();

    // Abrir selector con 5/5: el 6.º está deshabilitado por límite máximo
    await user.click(
      screen.getByRole("button", { name: /^Elegir \(5\/5\)$/i }),
    );
    const groupamaOption = screen.getByRole("checkbox", {
      name: /Groupama Trésorerie IC/i,
    });
    expect(groupamaOption).toBeDisabled();

    // Cerrar popover y deseleccionar MSCI World
    await user.keyboard("{Escape}");
    await user.click(
      screen.getByRole("button", {
        name: /Quitar MSCI World \(EUR, Acumulación\)/i,
      }),
    );

    expect(
      screen.queryByRole("button", {
        name: /Quitar MSCI World \(EUR, Acumulación\)/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Elegir \(4\/5\)$/i }),
    ).toBeInTheDocument();

    // Ahora sí se puede seleccionar Groupama (5/5)
    await user.click(
      screen.getByRole("button", { name: /^Elegir \(4\/5\)$/i }),
    );
    const groupamaEnabled = screen.getByRole("checkbox", {
      name: /Groupama Trésorerie IC/i,
    });
    expect(groupamaEnabled).not.toBeDisabled();
    await user.click(groupamaEnabled);
    await user.keyboard("{Escape}");

    expect(
      screen.getByRole("button", { name: /Quitar Groupama Trésorerie IC/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Elegir \(5\/5\)$/i }),
    ).toBeInTheDocument();
  });

  it("muestra estados Loading, Empty y Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const colorMap = assignInstrumentColors(SIX_ROWS);

    const { rerender } = render(
      <AnnualComparisonBarChart
        years={[]}
        rows={[]}
        colorByInstrumentId={colorMap}
        isLoading={true}
      />,
    );
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();

    rerender(
      <AnnualComparisonBarChart
        years={[]}
        rows={SIX_ROWS}
        colorByInstrumentId={colorMap}
        isLoading={false}
      />,
    );
    expect(
      screen.getByText(/Sin datos anuales en el rango seleccionado/i),
    ).toBeInTheDocument();

    rerender(
      <AnnualComparisonBarChart
        years={[]}
        rows={[]}
        colorByInstrumentId={colorMap}
        isLoading={false}
        error="Error del servidor"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByText("Error del servidor")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("formatea el tooltip de barras mostrando porcentajes con signo y N/D para valores nulos", () => {
    const colorMap = assignInstrumentColors(SIX_ROWS);
    const selectedRows = [SIX_ROWS[0]!, SIX_ROWS[4]!];

    render(
      <AnnualBarTooltipContent
        active={true}
        label={2022}
        rows={selectedRows}
        colorByInstrumentId={colorMap}
      />,
    );

    expect(screen.getByText("2022")).toBeInTheDocument();
    expect(screen.getByText("Rentabilidad anual")).toBeInTheDocument();
    expect(screen.getByText("-12,78%")).toBeInTheDocument();
    expect(screen.getByText("N/D")).toBeInTheDocument();
  });
});

describe("AnnualComparisonLineChart (Gráfica 6)", () => {
  it("muestra todos los instrumentos seleccionados por defecto, permite ocultar cualquiera y reactivarlo", async () => {
    const user = userEvent.setup();
    const colorMap = assignInstrumentColors(SIX_ROWS);

    render(
      <AnnualComparisonLineChart
        years={YEARS}
        rows={SIX_ROWS}
        colorByInstrumentId={colorMap}
        isLoading={false}
      />,
    );

    expect(
      screen.getByText("Evolución anual multi-instrumento"),
    ).toBeInTheDocument();

    // Los 6 instrumentos están activos por defecto (incluido el 6.º y MSCI World)
    for (const row of SIX_ROWS) {
      expect(
        screen.getByRole("button", {
          name: new RegExp(`Ocultar ${row.instrument.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"),
        }),
      ).toBeInTheDocument();
    }
    expect(
      screen.queryByRole("button", { name: /Mostrar ocultos/i }),
    ).not.toBeInTheDocument();

    // Ocultar MSCI World y Groupama
    await user.click(
      screen.getByRole("button", {
        name: /Ocultar MSCI World \(EUR, Acumulación\)/i,
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: /Ocultar Groupama Trésorerie IC/i,
      }),
    );

    const hiddenBtn = screen.getByRole("button", {
      name: /^Mostrar ocultos \(2\)$/i,
    });
    expect(hiddenBtn).toBeInTheDocument();

    // Abrir popover de ocultos y reactivar todos
    await user.click(hiddenBtn);
    const popover = screen.getByRole("dialog");
    expect(
      within(popover).getByText(/MSCI World \(EUR, Acumulación\)/i),
    ).toBeInTheDocument();
    await user.click(
      within(popover).getByRole("button", { name: /Mostrar todos/i }),
    );

    expect(
      screen.queryByRole("button", { name: /Mostrar ocultos/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /Ocultar MSCI World \(EUR, Acumulación\)/i,
      }),
    ).toBeInTheDocument();
  });

  it("permite alternar entre Rentabilidad anual (%) y Base 100 acumulada", async () => {
    const user = userEvent.setup();
    const colorMap = assignInstrumentColors(SIX_ROWS);

    render(
      <AnnualComparisonLineChart
        years={YEARS}
        rows={SIX_ROWS}
        colorByInstrumentId={colorMap}
        isLoading={false}
      />,
    );

    const pctBtn = screen.getByRole("button", {
      name: "Rentabilidad anual (%)",
    });
    const base100Btn = screen.getByRole("button", {
      name: "Base 100 acumulada",
    });

    expect(pctBtn).toHaveAttribute("aria-pressed", "true");
    expect(base100Btn).toHaveAttribute("aria-pressed", "false");

    await user.click(base100Btn);
    expect(pctBtn).toHaveAttribute("aria-pressed", "false");
    expect(base100Btn).toHaveAttribute("aria-pressed", "true");
  });

  it("formatea el tooltip de líneas en modo % anual y en modo Base 100 acumulada con N/D", () => {
    const colorMap = assignInstrumentColors(SIX_ROWS);
    const selectedRows = [SIX_ROWS[0]!, SIX_ROWS[4]!];

    const { rerender } = render(
      <AnnualLineTooltipContent
        active={true}
        label={2022}
        mode="return_pct"
        rows={selectedRows}
        colorByInstrumentId={colorMap}
      />,
    );

    expect(screen.getByText("2022")).toBeInTheDocument();
    expect(screen.getByText("Rentabilidad anual (%)")).toBeInTheDocument();
    expect(screen.getByText("-12,78%")).toBeInTheDocument();
    expect(screen.getByText("N/D")).toBeInTheDocument();

    rerender(
      <AnnualLineTooltipContent
        active={true}
        label={2022}
        mode="base100"
        rows={selectedRows}
        colorByInstrumentId={colorMap}
      />,
    );

    expect(screen.getByText("Base 100 acumulada")).toBeInTheDocument();
    expect(screen.getByText("87,22")).toBeInTheDocument();
    expect(screen.getByText("N/D")).toBeInTheDocument();
  });
});
