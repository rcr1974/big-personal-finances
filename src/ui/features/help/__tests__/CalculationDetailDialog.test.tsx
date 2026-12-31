import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HELP_CALCULATIONS_BY_ID } from "@/ui/features/help/content/calculations";
import { CalculationDetailDialog } from "@/ui/features/help/CalculationDetailDialog";

afterEach(() => {
  cleanup();
});

describe("CalculationDetailDialog", () => {
  const correlationCalc = HELP_CALCULATIONS_BY_ID["correlation-matrix"];

  it("no renderiza contenido del diálogo cuando calculation es null", () => {
    render(
      <CalculationDetailDialog
        calculation={null}
        onClose={vi.fn()}
        onSelectSection={vi.fn()}
        onViewAllCalculations={vi.fn()}
      />,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("muestra badges, qué mide, fórmula, leyenda, pasos, ejemplo tabular-nums y casos borde", () => {
    render(
      <CalculationDetailDialog
        calculation={correlationCalc}
        onClose={vi.fn()}
        onSelectSection={vi.fn()}
        onViewAllCalculations={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Cuantitativa y mercado")).toBeInTheDocument();
    expect(screen.getByText(correlationCalc.precisionBadge)).toBeInTheDocument();
    expect(screen.getByText(correlationCalc.title)).toBeInTheDocument();
    expect(screen.getByText(correlationCalc.whatItMeasures)).toBeInTheDocument();
    expect(screen.getByText(correlationCalc.formula)).toBeInTheDocument();

    for (const legend of correlationCalc.formulaLegend) {
      expect(screen.getByText(legend.symbol)).toBeInTheDocument();
    }

    for (const step of correlationCalc.steps) {
      expect(screen.getByText(step)).toBeInTheDocument();
    }

    expect(
      screen.getByText(correlationCalc.numericExample.title),
    ).toBeInTheDocument();
    expect(
      screen.getByText(correlationCalc.numericExample.takeaway),
    ).toBeInTheDocument();

    const firstRow = correlationCalc.numericExample.rows[0];
    expect(firstRow).toBeDefined();
    if (firstRow !== undefined) {
      const firstRowValue = screen.getByText(firstRow.value);
      expect(firstRowValue).toHaveClass("tabular-nums");
    }

    for (const edgeCase of correlationCalc.edgeCases) {
      expect(screen.getByText(edgeCase)).toBeInTheDocument();
    }
  });

  it("permite navegar a una sección relacionada, ver todos los cálculos y cerrar con Entendido", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSelectSection = vi.fn();
    const onViewAllCalculations = vi.fn();

    render(
      <CalculationDetailDialog
        calculation={correlationCalc}
        onClose={onClose}
        onSelectSection={onSelectSection}
        onViewAllCalculations={onViewAllCalculations}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Análisis" }));
    expect(onSelectSection).toHaveBeenCalledWith("analysis");

    await user.click(
      screen.getByRole("button", { name: "Ver todos los cálculos" }),
    );
    expect(onViewAllCalculations).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Entendido" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
