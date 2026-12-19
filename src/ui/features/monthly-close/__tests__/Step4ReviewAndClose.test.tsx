import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreviewMonthlyCloseResponseDto } from "@/shared/contracts/monthly-close.contract";
import { MonthlyCloseStepper } from "@/ui/features/monthly-close/MonthlyCloseStepper";
import { Step4ReviewAndClose } from "@/ui/features/monthly-close/Step4ReviewAndClose";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_PREVIEW_WITH_ANOMALIES: PreviewMonthlyCloseResponseDto = {
  yearMonth: "2026-11",
  before: {
    liquidityCents: 1200000,
    portfolioCents: 1000000,
    netWorthCents: 2200000,
  },
  after: {
    liquidityCents: 1350000,
    portfolioCents: 1312000,
    netWorthCents: 2662000,
  },
  netWorthDeltaCents: 462000,
  netWorthDeltaRatio: 0.21,
  monthlySavingsCents: 150000,
  savingsRateRatio: 0.428571,
  anomalies: [
    {
      code: "VEHICLE_VALUATION_ANOMALY",
      entityId: "11111111-1111-4111-8111-111111111111",
      entityName: "MSCI World ETF",
      baselineCents: 1000000,
      proposedCents: 1312000,
      deviationRatio: 0.312,
      thresholdPct: 25,
      message:
        "MSCI World ETF varió +31,2% respecto a la base esperada del mes.",
    },
    {
      code: "ACCOUNT_BALANCE_ANOMALY",
      entityId: "22222222-2222-4222-8222-222222222222",
      entityName: "Cuenta Nómina",
      baselineCents: 400000,
      proposedCents: 250000,
      deviationRatio: -0.375,
      thresholdPct: 25,
      message: "Cuenta Nómina varió -37,5% respecto al saldo inicial del mes.",
    },
  ],
};

describe("MonthlyCloseStepper", () => {
  it("permite navegar a pasos ya visitados y deshabilita pasos futuros no visitados", async () => {
    const user = userEvent.setup();
    const onStepSelect = vi.fn();

    render(
      <MonthlyCloseStepper
        currentStep={2}
        maxVisitedStep={3}
        onStepSelect={onStepSelect}
      />,
    );

    const step1Btn = screen.getByRole("button", {
      name: /Movimientos de capital/i,
    });
    const step3Btn = screen.getByRole("button", {
      name: /Valoración de cartera/i,
    });
    const step4Btn = screen.getByRole("button", {
      name: /Revisión y cierre/i,
    });

    expect(step1Btn).toBeEnabled();
    expect(step3Btn).toBeEnabled();
    expect(step4Btn).toBeDisabled();

    await user.click(step1Btn);
    await user.click(step3Btn);

    expect(onStepSelect).toHaveBeenNthCalledWith(1, 1);
    expect(onStepSelect).toHaveBeenNthCalledWith(2, 3);
  });
});

describe("Step4ReviewAndClose", () => {
  it("muestra skeletons de carga mientras calcula la previsualización", () => {
    render(
      <Step4ReviewAndClose
        yearMonth="2026-11"
        isMonthClosed={false}
        preview={null}
        isLoading={true}
        previewError={null}
        executeError={null}
        isExecuting={false}
        onRetryPreview={vi.fn()}
        onConfirmClose={vi.fn()}
      />,
    );

    expect(screen.getAllByLabelText("Cargando indicador")).toHaveLength(3);
    expect(
      screen.getByRole("button", { name: /Confirmar y cerrar mes/i }),
    ).toBeDisabled();
  });

  it("muestra error de previsualización con botón Reintentar", async () => {
    const user = userEvent.setup();
    const onRetryPreview = vi.fn();

    render(
      <Step4ReviewAndClose
        yearMonth="2026-11"
        isMonthClosed={false}
        preview={null}
        isLoading={false}
        previewError="Error calculando la simulación del mes."
        executeError={null}
        isExecuting={false}
        onRetryPreview={onRetryPreview}
        onConfirmClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Error calculando la simulación del mes.",
    );

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));
    expect(onRetryPreview).toHaveBeenCalledTimes(1);
  });

  it("muestra KPIs Antes/Después, ahorro del mes y alertas ±25% en InlineBanner warning sin bloquear el botón de cierre", () => {
    render(
      <Step4ReviewAndClose
        yearMonth="2026-11"
        isMonthClosed={false}
        preview={SAMPLE_PREVIEW_WITH_ANOMALIES}
        isLoading={false}
        previewError={null}
        executeError={null}
        isExecuting={false}
        onRetryPreview={vi.fn()}
        onConfirmClose={vi.fn()}
      />,
    );

    // 3 KPIs comparativos
    expect(screen.getByText("Liquidez")).toBeInTheDocument();
    expect(screen.getByText("13.500,00 €")).toBeInTheDocument();
    expect(screen.getByText(/Antes: 12\.000,00 €/)).toBeInTheDocument();

    expect(screen.getByText("Cartera")).toBeInTheDocument();
    expect(screen.getByText("13.120,00 €")).toBeInTheDocument();
    expect(screen.getByText(/Antes: 10\.000,00 €/)).toBeInTheDocument();

    expect(screen.getByText("Patrimonio Neto")).toBeInTheDocument();
    expect(screen.getByText("26.620,00 €")).toBeInTheDocument();
    expect(screen.getByText("+21,0%")).toBeInTheDocument();

    // Bloque ahorro
    expect(screen.getByText("+1.500,00 €")).toBeInTheDocument();
    expect(screen.getByText("42,9%")).toBeInTheDocument();

    // Alertas ±25% en warning banners (role="status")
    const statusBanners = screen.getAllByRole("status");
    expect(statusBanners).toHaveLength(2);
    expect(statusBanners[0]).toHaveTextContent(/MSCI World ETF/);
    expect(statusBanners[0]).toHaveTextContent(/\+31,2%/);
    expect(statusBanners[1]).toHaveTextContent(/Cuenta Nómina/);
    expect(statusBanners[1]).toHaveTextContent(/-37,5%/);

    // Botón de cierre sigue habilitado (alertas NO bloqueantes)
    expect(
      screen.getByRole("button", { name: /Confirmar y cerrar mes/i }),
    ).toBeEnabled();
  });

  it("evita doble envío al confirmar el cierre mientras la petición está en curso y muestra error de ejecución si falla", async () => {
    const user = userEvent.setup();
    const deferred: { resolve: (() => void) | null } = { resolve: null };
    const onConfirmClose = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          deferred.resolve = resolve;
        }),
    );

    const { rerender } = render(
      <Step4ReviewAndClose
        yearMonth="2026-11"
        isMonthClosed={false}
        preview={SAMPLE_PREVIEW_WITH_ANOMALIES}
        isLoading={false}
        previewError={null}
        executeError={null}
        isExecuting={false}
        onRetryPreview={vi.fn()}
        onConfirmClose={onConfirmClose}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Confirmar y cerrar mes/i }),
    );

    const confirmBtn = await screen.findByRole("button", {
      name: /Sí, cerrar mes/i,
    });

    // Dos clics rápidos antes de que resuelva la promesa
    await user.click(confirmBtn);
    await user.click(confirmBtn);

    expect(onConfirmClose).toHaveBeenCalledTimes(1);

    deferred.resolve?.();

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Si hay error de ejecución, se muestra en InlineBanner error conservando KPIs y alertas
    rerender(
      <Step4ReviewAndClose
        yearMonth="2026-11"
        isMonthClosed={false}
        preview={SAMPLE_PREVIEW_WITH_ANOMALIES}
        isLoading={false}
        previewError={null}
        executeError="Error al persistir el cierre en SQLite."
        isExecuting={false}
        onRetryPreview={vi.fn()}
        onConfirmClose={onConfirmClose}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Error al persistir el cierre en SQLite.",
    );
    expect(screen.getByText("26.620,00 €")).toBeInTheDocument();
  });
});
