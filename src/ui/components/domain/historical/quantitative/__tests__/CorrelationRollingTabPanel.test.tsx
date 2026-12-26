import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuantitativeComparisonAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";
import { CorrelationRollingTabPanel } from "@/ui/components/domain/historical/quantitative/CorrelationRollingTabPanel";

afterEach(() => {
  cleanup();
});

const BM_ID = "11111111-1111-4111-8111-111111111111";
const FUND_ID = "22222222-2222-4222-8222-222222222222";
const GOLD_ID = "33333333-3333-4333-8333-333333333333";

const SAMPLE_ANALYTICS: QuantitativeComparisonAnalyticsResponseDto = {
  benchmarkInstrumentId: BM_ID,
  benchmarkName: "MSCI World EUR",
  benchmarkHasMonthlyData: true,
  benchmarkOptions: [],
  riskFreeRateBps: 200,
  fromMonth: "2021-01",
  toMonth: "2025-12",
  monthsTimeline: ["2021-01", "2023-12", "2024-12", "2025-12"],
  regimeBands: [],
  crisisEpisodes: [],
  rows: [
    {
      instrument: {
        id: BM_ID,
        name: "MSCI World EUR",
        isinOrTicker: "NDDUWI",
        yahooTicker: "IWDA.AS",
        type: "index",
        isBenchmark: true,
      },
      risk: {
        monthsCount: 60,
        hasSufficientMonthlyData: true,
        hasMonthlyGaps: false,
        cagrBps: 1120,
        volatilityBps: 1380,
        sharpeRatio: 0.68,
        sortinoRatio: 0.98,
        calmarRatio: 0.7,
        drawdown: {
          maxDrawdownBps: -1640,
          peakMonth: "2021-12",
          troughMonth: "2022-09",
          recoveryMonth: "2023-11",
          monthsToRecovery: 14,
          totalDurationMonths: 23,
          monthsSinceTrough: 14,
          isRecovered: true,
        },
      },
      benchmark: {
        commonMonthsCount: 60,
        beta: 1,
        alphaBps: 0,
        rSquaredBps: 10000,
        upsideCaptureBps: 10000,
        downsideCaptureBps: 10000,
        upMonthsCount: 38,
        downMonthsCount: 22,
      },
      monthlySeries: [
        { yearMonth: "2021-01", base100: 100, drawdownBps: 0 },
        { yearMonth: "2025-12", base100: 170, drawdownBps: 0 },
      ],
      rolling3y: {
        windowMonths: 36,
        windowsCount: 25,
        worst: { endMonth: "2023-12", cagrBps: 210 },
        medianBps: 1120,
        best: { endMonth: "2024-12", cagrBps: 1785 },
        positiveWindowsRatio: 1,
        points: [
          { endMonth: "2023-12", cagrBps: 210 },
          { endMonth: "2024-12", cagrBps: 1785 },
          { endMonth: "2025-12", cagrBps: 1120 },
        ],
      },
      rolling5y: {
        windowMonths: 60,
        windowsCount: 1,
        worst: { endMonth: "2025-12", cagrBps: 1040 },
        medianBps: 1040,
        best: { endMonth: "2025-12", cagrBps: 1040 },
        positiveWindowsRatio: 1,
        points: [{ endMonth: "2025-12", cagrBps: 1040 }],
      },
    },
    {
      instrument: {
        id: FUND_ID,
        name: "Vanguard Global Stock",
        isinOrTicker: "IE00B03HD191",
        yahooTicker: "0P00000RQC.F",
        type: "fund",
        isBenchmark: false,
      },
      risk: {
        monthsCount: 60,
        hasSufficientMonthlyData: true,
        hasMonthlyGaps: false,
        cagrBps: 1105,
        volatilityBps: 1410,
        sharpeRatio: 0.78,
        sortinoRatio: 1.14,
        calmarRatio: 0.72,
        drawdown: {
          maxDrawdownBps: -1582,
          peakMonth: "2021-12",
          troughMonth: "2022-09",
          recoveryMonth: "2023-10",
          monthsToRecovery: 13,
          totalDurationMonths: 22,
          monthsSinceTrough: 13,
          isRecovered: true,
        },
      },
      benchmark: {
        commonMonthsCount: 60,
        beta: 0.98,
        alphaBps: 42,
        rSquaredBps: 9840,
        upsideCaptureBps: 10100,
        downsideCaptureBps: 9600,
        upMonthsCount: 38,
        downMonthsCount: 22,
      },
      monthlySeries: [
        { yearMonth: "2021-01", base100: 100, drawdownBps: 0 },
        { yearMonth: "2025-12", base100: 168, drawdownBps: 0 },
      ],
      rolling3y: {
        windowMonths: 36,
        windowsCount: 25,
        worst: { endMonth: "2023-12", cagrBps: 195 },
        medianBps: 1105,
        best: { endMonth: "2024-12", cagrBps: 1740 },
        positiveWindowsRatio: 0.92,
        points: [
          { endMonth: "2023-12", cagrBps: 195 },
          { endMonth: "2024-12", cagrBps: 1740 },
          { endMonth: "2025-12", cagrBps: 1105 },
        ],
      },
      rolling5y: {
        windowMonths: 60,
        windowsCount: 0,
        worst: null,
        medianBps: null,
        best: null,
        positiveWindowsRatio: null,
        points: [],
      },
    },
    {
      instrument: {
        id: GOLD_ID,
        name: "Oro Físico ETC",
        isinOrTicker: "IE00B4ND3602",
        yahooTicker: "IGLN.L",
        type: "etf",
        isBenchmark: false,
      },
      risk: {
        monthsCount: 18,
        hasSufficientMonthlyData: true,
        hasMonthlyGaps: false,
        cagrBps: 720,
        volatilityBps: 1150,
        sharpeRatio: 0.45,
        sortinoRatio: 0.65,
        calmarRatio: 0.55,
        drawdown: {
          maxDrawdownBps: -1120,
          peakMonth: "2024-06",
          troughMonth: "2024-11",
          recoveryMonth: "2025-04",
          monthsToRecovery: 5,
          totalDurationMonths: 10,
          monthsSinceTrough: 5,
          isRecovered: true,
        },
      },
      benchmark: {
        commonMonthsCount: 18,
        beta: -0.1,
        alphaBps: 310,
        rSquaredBps: 140,
        upsideCaptureBps: 2000,
        downsideCaptureBps: -1500,
        upMonthsCount: 11,
        downMonthsCount: 7,
      },
      monthlySeries: [
        { yearMonth: "2024-06", base100: 100, drawdownBps: 0 },
        { yearMonth: "2025-12", base100: 112, drawdownBps: 0 },
      ],
      rolling3y: {
        windowMonths: 36,
        windowsCount: 0,
        worst: null,
        medianBps: null,
        best: null,
        positiveWindowsRatio: null,
        points: [],
      },
      rolling5y: {
        windowMonths: 60,
        windowsCount: 0,
        worst: null,
        medianBps: null,
        best: null,
        positiveWindowsRatio: null,
        points: [],
      },
    },
  ],
  correlationMatrix: {
    instrumentIds: [BM_ID, FUND_ID, GOLD_ID],
    cells: [
      {
        rowInstrumentId: BM_ID,
        colInstrumentId: BM_ID,
        correlation: 1,
        commonMonthsCount: 60,
        isLowSample: false,
      },
      {
        rowInstrumentId: BM_ID,
        colInstrumentId: FUND_ID,
        correlation: 0.99,
        commonMonthsCount: 60,
        isLowSample: false,
      },
      {
        rowInstrumentId: BM_ID,
        colInstrumentId: GOLD_ID,
        correlation: -0.12,
        commonMonthsCount: 18,
        isLowSample: true,
      },
      {
        rowInstrumentId: FUND_ID,
        colInstrumentId: BM_ID,
        correlation: 0.99,
        commonMonthsCount: 60,
        isLowSample: false,
      },
      {
        rowInstrumentId: FUND_ID,
        colInstrumentId: FUND_ID,
        correlation: 1,
        commonMonthsCount: 60,
        isLowSample: false,
      },
      {
        rowInstrumentId: FUND_ID,
        colInstrumentId: GOLD_ID,
        correlation: null,
        commonMonthsCount: 8,
        isLowSample: true,
      },
      {
        rowInstrumentId: GOLD_ID,
        colInstrumentId: BM_ID,
        correlation: -0.12,
        commonMonthsCount: 18,
        isLowSample: true,
      },
      {
        rowInstrumentId: GOLD_ID,
        colInstrumentId: FUND_ID,
        correlation: null,
        commonMonthsCount: 8,
        isLowSample: true,
      },
      {
        rowInstrumentId: GOLD_ID,
        colInstrumentId: GOLD_ID,
        correlation: 1,
        commonMonthsCount: 18,
        isLowSample: true,
      },
    ],
  },
};

const COLOR_MAP = new Map<string, string>([
  [BM_ID, "var(--color-series-1)"],
  [FUND_ID, "var(--color-series-2)"],
  [GOLD_ID, "var(--color-series-3)"],
]);

describe("CorrelationRollingTabPanel", () => {
  it("renderiza matriz de correlación con diagonal 1,00, N/D, tooltip con meses comunes y aviso < 24 m, y tabla Rolling 3A/5A", async () => {
    const user = userEvent.setup();

    render(
      <CorrelationRollingTabPanel
        data={SAMPLE_ANALYTICS}
        colorByInstrumentId={COLOR_MAP}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        selectedBenchmarkId={BM_ID}
        onImportYahoo={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Matriz de correlación mensual (-1 a +1)"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Instrumentos \(3 de 12\)/i }),
    ).toBeInTheDocument();

    // Diagonal 1,00 y N/D explícito
    expect(screen.getAllByText("1,00").length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("N/D").length).toBeGreaterThanOrEqual(2);

    // Interacción con celda de baja muestra (< 24 m) muestra tooltip con aviso
    const lowSampleCell = screen.getByRole("button", {
      name: /MSCI World EUR frente a Oro Físico ETC/i,
    });
    await user.click(lowSampleCell);
    const tooltip = screen.getByRole("status", {
      name: /Detalle de correlación/i,
    });
    expect(
      within(tooltip).getByText("MSCI World EUR vs. Oro Físico ETC"),
    ).toBeInTheDocument();
    expect(
      within(tooltip).getByText(/Basado en 18 meses comunes/i),
    ).toBeInTheDocument();
    expect(within(tooltip).getByText(/< 24 meses/i)).toBeInTheDocument();

    // Gráfica 12 y tabla resumen 3A por defecto
    expect(
      screen.getByText("Retornos móviles anualizados (Rolling Returns)"),
    ).toBeInTheDocument();
    expect(screen.getByText("+11,20%")).toBeInTheDocument();
    expect(screen.getByText("+17,85%")).toBeInTheDocument();
    expect(screen.getByText("92,0%")).toBeInTheDocument();

    // Toggle a 5 años (60 m) actualiza la tabla resumen
    const toggle5y = screen.getByRole("button", { name: "5 años (60 m)" });
    await user.click(toggle5y);
    expect(toggle5y).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByText("+10,40%").length).toBeGreaterThanOrEqual(1);
  });

  it("permite filtrar instrumentos en la matriz desde el popover Instrumentos (N de 12)", async () => {
    const user = userEvent.setup();

    render(
      <CorrelationRollingTabPanel
        data={SAMPLE_ANALYTICS}
        colorByInstrumentId={COLOR_MAP}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        selectedBenchmarkId={BM_ID}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Instrumentos \(3 de 12\)/i }),
    );
    const goldCheckbox = screen.getByRole("checkbox", {
      name: /Oro Físico ETC/i,
    });
    await user.click(goldCheckbox);

    expect(
      screen.getByRole("button", { name: /Instrumentos \(2 de 12\)/i }),
    ).toBeInTheDocument();
  });

  it("muestra estados Loading, Empty y Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const { rerender } = render(
      <CorrelationRollingTabPanel
        data={undefined}
        colorByInstrumentId={COLOR_MAP}
        isLoading={true}
        error={null}
        onRetry={onRetry}
        selectedBenchmarkId={undefined}
      />,
    );

    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();

    rerender(
      <CorrelationRollingTabPanel
        data={undefined}
        colorByInstrumentId={COLOR_MAP}
        isLoading={false}
        error="Fallo al calcular correlación"
        onRetry={onRetry}
        selectedBenchmarkId={undefined}
      />,
    );

    expect(
      screen.getByText("Fallo al calcular correlación"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <CorrelationRollingTabPanel
        data={{
          ...SAMPLE_ANALYTICS,
          rows: [],
          correlationMatrix: { instrumentIds: [], cells: [] },
        }}
        colorByInstrumentId={COLOR_MAP}
        isLoading={false}
        error={null}
        onRetry={onRetry}
        selectedBenchmarkId={undefined}
      />,
    );

    expect(
      screen.getByText(/Se necesitan al menos 2 instrumentos/i),
    ).toBeInTheDocument();
  });
});
