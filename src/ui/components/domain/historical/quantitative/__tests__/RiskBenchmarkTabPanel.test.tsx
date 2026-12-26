import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuantitativeComparisonAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";
import { RiskBenchmarkTabPanel } from "@/ui/components/domain/historical/quantitative/RiskBenchmarkTabPanel";

afterEach(() => {
  cleanup();
});

const BM_ID = "11111111-1111-4111-8111-111111111111";
const SP500_ID = "22222222-2222-4222-8222-222222222222";
const ANNUAL_ONLY_ID = "33333333-3333-4333-8333-333333333333";

const SAMPLE_ANALYTICS: QuantitativeComparisonAnalyticsResponseDto = {
  benchmarkInstrumentId: BM_ID,
  benchmarkName: "MSCI World (EUR, Acumulación)",
  benchmarkHasMonthlyData: true,
  benchmarkOptions: [
    {
      id: BM_ID,
      name: "MSCI World (EUR, Acumulación)",
      isinOrTicker: "NDDUWI",
      yahooTicker: "IWDA.AS",
      type: "index",
      isBenchmark: true,
    },
    {
      id: SP500_ID,
      name: "Fidelity S&P 500",
      isinOrTicker: "IE00BYX5MX67",
      yahooTicker: "VUAA.DE",
      type: "fund",
      isBenchmark: false,
    },
  ],
  riskFreeRateBps: 200,
  fromMonth: "2021-01",
  toMonth: "2025-12",
  monthsTimeline: ["2021-01", "2021-12", "2022-09", "2024-01", "2025-12"],
  regimeBands: [
    { regime: "growth", fromMonth: "2021-01", toMonth: "2021-12" },
    { regime: "crisis", fromMonth: "2021-12", toMonth: "2022-09" },
    { regime: "recovery", fromMonth: "2022-09", toMonth: "2024-01" },
    { regime: "growth", fromMonth: "2024-01", toMonth: "2025-12" },
  ],
  crisisEpisodes: [
    {
      id: "2021-12_2022-09",
      peakMonth: "2021-12",
      troughMonth: "2022-09",
      recoveryMonth: "2024-01",
      isRecovered: true,
      totalDurationMonths: 25,
      benchmarkDrawdownBps: -1640,
      instrumentResults: [
        {
          instrumentId: BM_ID,
          drawdownBps: -1640,
          diffVsBenchmarkBps: 0,
        },
        {
          instrumentId: SP500_ID,
          drawdownBps: -1820,
          diffVsBenchmarkBps: -180,
        },
      ],
    },
  ],
  rows: [
    {
      instrument: {
        id: BM_ID,
        name: "MSCI World (EUR, Acumulación)",
        isinOrTicker: "NDDUWI",
        yahooTicker: "IWDA.AS",
        type: "index",
        isBenchmark: true,
      },
      risk: {
        monthsCount: 60,
        hasSufficientMonthlyData: true,
        hasMonthlyGaps: false,
        cagrBps: 1140,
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
        { yearMonth: "2021-12", base100: 120, drawdownBps: 0 },
        { yearMonth: "2022-09", base100: 100.32, drawdownBps: -1640 },
        { yearMonth: "2024-01", base100: 122, drawdownBps: 0 },
        { yearMonth: "2025-12", base100: 165, drawdownBps: 0 },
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
    {
      instrument: {
        id: SP500_ID,
        name: "Fidelity S&P 500",
        isinOrTicker: "IE00BYX5MX67",
        yahooTicker: "VUAA.DE",
        type: "fund",
        isBenchmark: false,
      },
      risk: {
        monthsCount: 60,
        hasSufficientMonthlyData: true,
        hasMonthlyGaps: false,
        cagrBps: 1410,
        volatilityBps: 1590,
        sharpeRatio: 0.76,
        sortinoRatio: 1.12,
        calmarRatio: 0.77,
        drawdown: {
          maxDrawdownBps: -1820,
          peakMonth: "2021-12",
          troughMonth: "2022-09",
          recoveryMonth: "2023-12",
          monthsToRecovery: 15,
          totalDurationMonths: 24,
          monthsSinceTrough: 15,
          isRecovered: true,
        },
      },
      benchmark: {
        commonMonthsCount: 60,
        beta: 1.08,
        alphaBps: 184,
        rSquaredBps: 9100,
        upsideCaptureBps: 10400,
        downsideCaptureBps: 8800,
        upMonthsCount: 38,
        downMonthsCount: 22,
      },
      monthlySeries: [
        { yearMonth: "2021-01", base100: 100, drawdownBps: 0 },
        { yearMonth: "2021-12", base100: 124, drawdownBps: 0 },
        { yearMonth: "2022-09", base100: 101.4, drawdownBps: -1820 },
        { yearMonth: "2024-01", base100: 128, drawdownBps: 0 },
        { yearMonth: "2025-12", base100: 178, drawdownBps: 0 },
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
    {
      instrument: {
        id: ANNUAL_ONLY_ID,
        name: "Cobas Selección FI",
        isinOrTicker: "ES0124037005",
        yahooTicker: null,
        type: "fund",
        isBenchmark: false,
      },
      risk: {
        monthsCount: 0,
        hasSufficientMonthlyData: false,
        hasMonthlyGaps: false,
        cagrBps: null,
        volatilityBps: null,
        sharpeRatio: null,
        sortinoRatio: null,
        calmarRatio: null,
        drawdown: {
          maxDrawdownBps: null,
          peakMonth: null,
          troughMonth: null,
          recoveryMonth: null,
          monthsToRecovery: null,
          totalDurationMonths: null,
          monthsSinceTrough: null,
          isRecovered: null,
        },
      },
      benchmark: {
        commonMonthsCount: 0,
        beta: null,
        alphaBps: null,
        rSquaredBps: null,
        upsideCaptureBps: null,
        downsideCaptureBps: null,
        upMonthsCount: 0,
        downMonthsCount: 0,
      },
      monthlySeries: [],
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
    instrumentIds: [],
    cells: [],
  },
};

const COLOR_MAP = new Map<string, string>([
  [BM_ID, "var(--color-series-1)"],
  [SP500_ID, "var(--color-series-2)"],
  [ANNUAL_ONLY_ID, "var(--color-series-3)"],
]);

describe("RiskBenchmarkTabPanel", () => {
  it("pinta controles Rf, gráficas 9 y 10, tabla ordenable, fila degradada con CTA Importar Yahoo y tabla de crisis", async () => {
    const user = userEvent.setup();
    const onChangeRiskFreeRateBps = vi.fn();
    const onImportYahoo = vi.fn();

    render(
      <MemoryRouter>
        <RiskBenchmarkTabPanel
          data={SAMPLE_ANALYTICS}
          colorByInstrumentId={COLOR_MAP}
          isLoading={false}
          error={null}
          onRetry={vi.fn()}
          selectedBenchmarkId={undefined}
          onChangeBenchmarkId={vi.fn()}
          riskFreeRateBps={200}
          onChangeRiskFreeRateBps={onChangeRiskFreeRateBps}
          searchQuery=""
          onClearSearch={vi.fn()}
          getInstrumentDetailPath={(id) => `/analysis/${id}`}
          onImportYahoo={onImportYahoo}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText("Evolución Base 100 mensual y regímenes de mercado"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Drawdown comparativo (Underwater)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Métricas de riesgo y calidad frente a benchmark"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Comportamiento en episodios de crisis (DD ≤ -10%)"),
    ).toBeInTheDocument();

    // Presets Rf y edición manual con validación Zod
    await user.click(screen.getByRole("button", { name: "3%" }));
    expect(onChangeRiskFreeRateBps).toHaveBeenCalledWith(300);

    const rfInput = screen.getByLabelText("Tasa libre de riesgo personalizada");
    await user.clear(rfInput);
    await user.type(rfInput, "25{Enter}");
    expect(await screen.findByText("Máximo 20,00%")).toBeInTheDocument();

    await user.clear(rfInput);
    await user.type(rfInput, "1,50{Enter}");
    expect(onChangeRiskFreeRateBps).toHaveBeenCalledWith(150);

    // Toggle de bandas de regímenes
    const regimeSwitch = screen.getByRole("switch", {
      name: /Mostrar bandas de regímenes/i,
    });
    expect(regimeSwitch).toHaveAttribute("aria-checked", "true");
    await user.click(regimeSwitch);
    expect(regimeSwitch).toHaveAttribute("aria-checked", "false");

    // Métricas formateadas y fila degradada
    expect(screen.getByText("+14,1%")).toBeInTheDocument();
    expect(screen.getByText("104% / 88%")).toBeInTheDocument();
    expect(screen.getByText("Recup.: 15 m")).toBeInTheDocument();
    expect(screen.getByText("Requiere serie mensual")).toBeInTheDocument();

    const cobasRow = screen.getByText("Cobas Selección FI").closest("tr");
    expect(cobasRow).not.toBeNull();
    await user.click(
      within(cobasRow!).getByRole("button", { name: "Importar Yahoo" }),
    );
    expect(onImportYahoo).toHaveBeenCalledWith(ANNUAL_ONLY_ID);

    // Tabla de crisis
    expect(screen.getByText("Dic 2021 → Sep 2022")).toBeInTheDocument();
    expect(screen.getByText("Recup. Ene 2024 (25 m)")).toBeInTheDocument();
  });

  it("muestra banner accionable cuando el benchmark carece de serie mensual suficiente", async () => {
    const user = userEvent.setup();
    const onImportYahoo = vi.fn();

    render(
      <MemoryRouter>
        <RiskBenchmarkTabPanel
          data={{
            ...SAMPLE_ANALYTICS,
            benchmarkHasMonthlyData: false,
            regimeBands: [],
            crisisEpisodes: [],
          }}
          colorByInstrumentId={COLOR_MAP}
          isLoading={false}
          error={null}
          onRetry={vi.fn()}
          selectedBenchmarkId={undefined}
          onChangeBenchmarkId={vi.fn()}
          riskFreeRateBps={200}
          onChangeRiskFreeRateBps={vi.fn()}
          searchQuery=""
          onClearSearch={vi.fn()}
          getInstrumentDetailPath={(id) => `/analysis/${id}`}
          onImportYahoo={onImportYahoo}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/El benchmark seleccionado no tiene serie mensual/i),
    ).toBeInTheDocument();

    const banner = screen
      .getByText(/El benchmark seleccionado no tiene serie mensual/i)
      .closest('[role="status"]');
    expect(banner).not.toBeNull();
    await user.click(
      within(banner as HTMLElement).getByRole("button", {
        name: "Importar Yahoo",
      }),
    );
    expect(onImportYahoo).toHaveBeenCalledWith(BM_ID);
  });

  it("renderiza estados Loading y Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const { rerender } = render(
      <MemoryRouter>
        <RiskBenchmarkTabPanel
          data={undefined}
          colorByInstrumentId={COLOR_MAP}
          isLoading={true}
          error={null}
          onRetry={onRetry}
          selectedBenchmarkId={undefined}
          onChangeBenchmarkId={vi.fn()}
          riskFreeRateBps={200}
          onChangeRiskFreeRateBps={vi.fn()}
          searchQuery=""
          onClearSearch={vi.fn()}
          getInstrumentDetailPath={(id) => `/analysis/${id}`}
          onImportYahoo={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByLabelText("Cargando gráfica")).toHaveLength(2);
    expect(screen.getAllByLabelText("Cargando datos")).toHaveLength(2);

    rerender(
      <MemoryRouter>
        <RiskBenchmarkTabPanel
          data={undefined}
          colorByInstrumentId={COLOR_MAP}
          isLoading={false}
          error="Error calculando analítica cuantitativa"
          onRetry={onRetry}
          selectedBenchmarkId={undefined}
          onChangeBenchmarkId={vi.fn()}
          riskFreeRateBps={200}
          onChangeRiskFreeRateBps={vi.fn()}
          searchQuery=""
          onClearSearch={vi.fn()}
          getInstrumentDetailPath={(id) => `/analysis/${id}`}
          onImportYahoo={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText("Error calculando analítica cuantitativa"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
