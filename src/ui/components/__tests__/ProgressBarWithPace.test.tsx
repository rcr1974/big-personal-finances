import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProgressBarWithPace } from "@/ui/components/ProgressBarWithPace";

afterEach(cleanup);

describe("ProgressBarWithPace", () => {
  it("renderiza role progressbar con aria-valuenow exacto y marca de ritmo en el 50%", () => {
    render(
      <ProgressBarWithPace
        progressRatio={0.62}
        expectedPaceRatio={0.5}
        status="ahead"
        ariaLabel="Ahorro anual"
      />,
    );

    const progressbar = screen.getByRole("progressbar", {
      name: "Ahorro anual",
    });
    expect(progressbar).toHaveAttribute("aria-valuemin", "0");
    expect(progressbar).toHaveAttribute("aria-valuemax", "100");
    expect(progressbar).toHaveAttribute("aria-valuenow", "62");
    expect(progressbar).toHaveAttribute("aria-valuetext", "62,0%");

    const fill = screen.getByTestId("progress-fill");
    expect(fill).toHaveClass("bg-positive");
    expect(fill).toHaveStyle({ width: "62%" });

    const paceMarker = screen.getByTestId("pace-marker");
    expect(paceMarker).toHaveStyle({ left: "50%" });
    expect(paceMarker).toHaveAttribute("title", "Ritmo esperado: 50,0%");
  });

  it("acota el relleno y aria-valuenow entre 0% y 100% y aplica bg-negative en status exceeded", () => {
    render(
      <ProgressBarWithPace
        progressRatio={1.25}
        expectedPaceRatio={0.75}
        status="exceeded"
      />,
    );

    const progressbar = screen.getByRole("progressbar");
    expect(progressbar).toHaveAttribute("aria-valuenow", "100");
    expect(progressbar).toHaveAttribute("aria-valuetext", "125,0%");

    const fill = screen.getByTestId("progress-fill");
    expect(fill).toHaveClass("bg-negative");
    expect(fill).toHaveStyle({ width: "100%" });
  });

  it("acota valores negativos al 0% y aplica los colores semánticos correctos para on_track y warning", () => {
    const { rerender } = render(
      <ProgressBarWithPace
        progressRatio={-0.15}
        expectedPaceRatio={0.5}
        status="behind"
      />,
    );

    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
    expect(screen.getByTestId("progress-fill")).toHaveStyle({ width: "0%" });
    expect(screen.getByTestId("progress-fill")).toHaveClass("bg-warning");

    rerender(
      <ProgressBarWithPace
        progressRatio={0.5}
        expectedPaceRatio={0.5}
        status="on_track"
      />,
    );
    expect(screen.getByTestId("progress-fill")).toHaveClass("bg-brand");

    rerender(
      <ProgressBarWithPace
        progressRatio={0.92}
        expectedPaceRatio={0.5}
        status="warning"
      />,
    );
    expect(screen.getByTestId("progress-fill")).toHaveClass("bg-warning");
  });

  it("oculta la marca vertical cuando expectedPaceRatio es 0 y soporta modo compact", () => {
    render(
      <ProgressBarWithPace
        progressRatio={0.25}
        expectedPaceRatio={0}
        status="ahead"
        compact
      />,
    );

    expect(screen.queryByTestId("pace-marker")).not.toBeInTheDocument();
    expect(screen.getByTestId("progress-track")).toHaveClass("h-1.5");
  });
});
