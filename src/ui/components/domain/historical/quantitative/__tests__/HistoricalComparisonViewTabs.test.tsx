import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HistoricalComparisonViewTabs } from "@/ui/components/domain/historical/quantitative/HistoricalComparisonViewTabs";

afterEach(() => {
  cleanup();
});

describe("HistoricalComparisonViewTabs", () => {
  it("renderiza las 3 pestañas con estado seleccionado y notifica cambios", async () => {
    const user = userEvent.setup();
    const onChangeTab = vi.fn();

    render(
      <HistoricalComparisonViewTabs
        activeTab="annual"
        onChangeTab={onChangeTab}
      />,
    );

    const annualTab = screen.getByRole("tab", { name: "Resumen anual" });
    const riskTab = screen.getByRole("tab", { name: "Riesgo y Benchmark" });
    const corrTab = screen.getByRole("tab", { name: "Correlación y Rolling" });

    expect(annualTab).toHaveAttribute("aria-selected", "true");
    expect(riskTab).toHaveAttribute("aria-selected", "false");
    expect(corrTab).toHaveAttribute("aria-selected", "false");

    await user.click(riskTab);
    expect(onChangeTab).toHaveBeenCalledWith("risk_benchmark");

    await user.click(corrTab);
    expect(onChangeTab).toHaveBeenCalledWith("correlation_rolling");
  });
});
