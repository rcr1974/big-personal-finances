import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  InstrumentDetailYearRowDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";
import { MonthlyMatrixTable } from "@/ui/features/analysis/MonthlyMatrixTable";

afterEach(() => {
  cleanup();
});

function makeYearMonths(
  year: number,
  values: Record<number, { bps: number | null; price: string | null }>,
): MonthlyCellDto[] {
  return Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const item = values[month];
    const bps = item?.bps ?? null;
    const price = item?.price ?? null;
    return {
      month,
      yearMonth: `${year}-${String(month).padStart(2, "0")}`,
      closePrice: price,
      storedReturnBps: bps,
      effectiveReturnBps: bps,
      returnOrigin: bps !== null ? "stored" : "missing",
      source: bps !== null || price !== null ? "csv" : null,
    };
  });
}

const SAMPLE_ROWS: InstrumentDetailYearRowDto[] = [
  {
    year: 2026,
    months: makeYearMonths(2026, {
      1: { bps: 215, price: "213.629" },
      12: { bps: -298, price: "217.572" },
    }),
    explicitAnnualReturnBps: null,
    explicitAnnualSource: null,
    effectiveAnnualReturnBps: null,
    annualOrigin: "missing",
    monthsWithReturnCount: 2,
  },
  {
    year: 2025,
    months: makeYearMonths(
      2025,
      Object.fromEntries(
        Array.from({ length: 12 }, (_, i) => [
          i + 1,
          { bps: 100, price: `${200 + i}.500` },
        ]),
      ),
    ),
    explicitAnnualReturnBps: null,
    explicitAnnualSource: null,
    effectiveAnnualReturnBps: 1268,
    annualOrigin: "computed_monthly",
    monthsWithReturnCount: 12,
  },
  {
    year: 2024,
    months: makeYearMonths(
      2024,
      Object.fromEntries(
        Array.from({ length: 12 }, (_, i) => [
          i + 1,
          { bps: 200, price: `${180 + i}.000` },
        ]),
      ),
    ),
    explicitAnnualReturnBps: 3285,
    explicitAnnualSource: "manual",
    effectiveAnnualReturnBps: 3285,
    annualOrigin: "explicit",
    monthsWithReturnCount: 12,
  },
  {
    year: 2023,
    months: makeYearMonths(2023, {}),
    explicitAnnualReturnBps: 2210,
    explicitAnnualSource: "manual",
    effectiveAnnualReturnBps: 2210,
    annualOrigin: "explicit",
    monthsWithReturnCount: 0,
  },
];

describe("MonthlyMatrixTable", () => {
  it("renderiza Año × 12 Meses + Anual con subtítulos de origen (Compuesto 12m, Explícito, Manual, 2/12 m) y N/D", () => {
    render(
      <MonthlyMatrixTable
        yearRows={SAMPLE_ROWS}
        isLoading={false}
        onEditYear={vi.fn()}
      />,
    );

    expect(screen.getByText("Matriz mensual por año")).toBeInTheDocument();

    const headers = screen
      .getAllByRole("columnheader")
      .map((th) => th.textContent?.trim());
    expect(headers).toEqual([
      "Año",
      "Ene",
      "Feb",
      "Mar",
      "Abr",
      "May",
      "Jun",
      "Jul",
      "Ago",
      "Sep",
      "Oct",
      "Nov",
      "Dic",
      "Anual",
      "Acciones",
    ]);

    expect(screen.getByText("+2,15%")).toBeInTheDocument();
    expect(screen.getByText("-2,98%")).toBeInTheDocument();
    expect(screen.getByText("2/12 m")).toBeInTheDocument();
    expect(screen.getByText("+12,68%")).toBeInTheDocument();
    expect(screen.getByText("Compuesto 12m")).toBeInTheDocument();
    expect(screen.getByText("+32,85%")).toBeInTheDocument();
    expect(screen.getByText("Explícito")).toBeInTheDocument();
    expect(screen.getByText("+22,10%")).toBeInTheDocument();
    expect(screen.getByText("Manual")).toBeInTheDocument();

    // Verifica N/D en meses sin dato (nunca 0,00% inventado)
    expect(screen.getAllByText("N/D").length).toBeGreaterThan(10);
  });

  it("permite conmutar entre Mostrar % var. y Mostrar Último", async () => {
    const user = userEvent.setup();

    render(
      <MonthlyMatrixTable
        yearRows={SAMPLE_ROWS}
        isLoading={false}
        onEditYear={vi.fn()}
      />,
    );

    const varBtn = screen.getByRole("button", { name: "Mostrar % var." });
    const priceBtn = screen.getByRole("button", { name: "Mostrar Último" });

    expect(varBtn).toHaveAttribute("aria-pressed", "true");
    expect(priceBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText("217,572")).not.toBeInTheDocument();

    await user.click(priceBtn);

    expect(varBtn).toHaveAttribute("aria-pressed", "false");
    expect(priceBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("213,629")).toBeInTheDocument();
    expect(screen.getByText("217,572")).toBeInTheDocument();
  });

  it("dispara onEditYear con el año correspondiente al pulsar el lápiz de la fila", async () => {
    const user = userEvent.setup();
    const onEditYear = vi.fn();

    render(
      <MonthlyMatrixTable
        yearRows={SAMPLE_ROWS}
        isLoading={false}
        onEditYear={onEditYear}
      />,
    );

    const row2025 = screen.getByText("2025").closest("tr");
    expect(row2025).not.toBeNull();
    const editBtn = within(row2025!).getByRole("button", {
      name: /Editar mensuales de 2025/i,
    });
    await user.click(editBtn);

    expect(onEditYear).toHaveBeenCalledWith(2025);
  });

  it("muestra EmptyState cuando no hay filas históricas", () => {
    render(
      <MonthlyMatrixTable
        yearRows={[]}
        isLoading={false}
        onEditYear={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/Aún no hay históricos registrados para este instrumento/i),
    ).toBeInTheDocument();
  });
});
