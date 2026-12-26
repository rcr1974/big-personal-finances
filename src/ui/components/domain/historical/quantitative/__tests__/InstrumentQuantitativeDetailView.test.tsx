import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuantitativeDetailAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";
import { DetailQuantitativeControls } from "@/ui/components/domain/historical/quantitative/DetailQuantitativeControls";
import { InstrumentQuantitativeDetailView } from "@/ui/components/domain/historical/quantitative/InstrumentQuantitativeDetailView";
import {
  formatDiffPp,
  interpretRSquaredLabel,
} from "@/ui/components/domain/historical/quantitative/quantitative-detail.helpers";

afterEach(() => {
  cleanup();
});

const FUND_ID = "22222222-2222-4222-8222-222222222222";
const BM_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_DETAIL: QuantitativeDetailAnalyticsResponseDto = {
  instrument: {
    id: FUND_ID,
    name: "Vanguard Global Stock Index Inv EUR Acc",
    isinOrTicker: "IE00B03HD191",
    yahooTicker: "0P00000RQC.F",
    type: "fund",
    isBenchmark: false,
  },
  benchmarkInstrumentId: BM_ID,
  benchmarkName: "MSCI World EUR",
  benchmarkHasMonthlyData: true,
  benchmarkOptions: [
    {
      id: BM_ID,
      name: "MSCI World EUR",
      isinOrTicker: "NDDUWI",
      yahooTicker: "IWDA.AS",
      type: "index",
      isBenchmark: true,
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
  ],
  crisisEpisodes: [
    {
      id: "2021-12_2022-09",
      peakMonth: "2021-12",
      troughMonth: "2022-09",
      recoveryMonth: "2023-10",
      isRecovered: true,
      totalDurationMonths: 22,
      benchmarkDrawdownBps: -1640,
      instrumentResults: [
        {
          instrumentId: FUND_ID,
          drawdownBps: -1580,
          diffVsBenchmarkBps: 60,
        },
      ],
    },
  ],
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
  instrumentSeries: [
    { yearMonth: "2021-01", base100: 100, drawdownBps: 0 },
    { yearMonth: "2021-12", base100: 122, drawdownBps: 0 },
    { yearMonth: "2022-09", base100: 102.7, drawdownBps: -1582 },
    { yearMonth: "2025-12", base100: 169, drawdownBps: 0 },
  ],
  benchmarkSeries: [
    { yearMonth: "2021-01", base100: 100, drawdownBps: 0 },
    { yearMonth: "2021-12", base100: 120, drawdownBps: 0 },
    { yearMonth: "2022-09", base100: 100.3, drawdownBps: -1640 },
    { yearMonth: "2025-12", base100: 165, drawdownBps: 0 },
  ],
  rolling3y: {
    windowMonths: 36,
    windowsCount: 49,
    worst: { endMonth: "2022-09", cagrBps: 195 },
    medianBps: 1105,
    best: { endMonth: "2024-12", cagrBps: 1740 },
    positiveWindowsRatio: 1,
    points: [
      { endMonth: "2022-09", cagrBps: 195 },
      { endMonth: "2024-12", cagrBps: 1740 },
    ],
  },
  rolling5y: {
    windowMonths: 60,
    windowsCount: 12,
    worst: { endMonth: "2024-12", cagrBps: 840 },
    medianBps: 1020,
    best: { endMonth: "2025-12", cagrBps: 1250 },
    positiveWindowsRatio: 1,
    points: [
      { endMonth: "2024-12", cagrBps: 840 },
      { endMonth: "2025-12", cagrBps: 1250 },
    ],
  },
};

describe("quantitative-detail.helpers", () => {
  it("interpreta R² automáticamente por tramo y formatea Dif. (pp)", () => {
    expect(interpretRSquaredLabel(9840)).toBe("Alta replicación del índice");
    expect(interpretRSquaredLabel(6400)).toBe(
      "Replicación moderada del índice",
    );
    expect(interpretRSquaredLabel(2400)).toBe("Baja correlación con el índice");
    expect(interpretRSquaredLabel(null)).toBe("Requiere ≥ 12 m comunes");

    expect(formatDiffPp(60)).toBe("+0,6 pp");
    expect(formatDiffPp(-10)).toBe("-0,1 pp");
    expect(formatDiffPp(0)).toBe("0,0 pp");
    expect(formatDiffPp(null)).toBe("N/D");
  });
});

describe("InstrumentQuantitativeDetailView y DetailQuantitativeControls", () => {
  it("pinta los 8 KPIs con interpretación de R², gráficas en 2 series, Rolling 3A/5A y tabla de crisis", async () => {
    const user = userEvent.setup();

    render(
      <InstrumentQuantitativeDetailView
        data={SAMPLE_DETAIL}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onImportYahoo={vi.fn()}
        onImportCsv={vi.fn()}
      />,
    );

    // 2 filas de 4 KPIs
    expect(screen.getByText("Máximo Drawdown")).toBeInTheDocument();
    expect(screen.getByText("-15,82%")).toBeInTheDocument();
    expect(screen.getByText("14,10%")).toBeInTheDocument();
    expect(screen.getByText("0,78 / 1,14")).toBeInTheDocument();
    expect(screen.getByText("0,72")).toBeInTheDocument();
    expect(screen.getByText("0,98")).toBeInTheDocument();
    expect(screen.getByText("+0,42%")).toBeInTheDocument();
    expect(screen.getByText("98,4%")).toBeInTheDocument();
    expect(screen.getByText("Alta replicación del índice")).toBeInTheDocument();
    expect(screen.getByText("101% / 96%")).toBeInTheDocument();

    // Títulos de gráficas reutilizadas en modo 2 series
    expect(
      screen.getByText(
        "Base 100 mensual vs. MSCI World EUR (con bandas de regímenes)",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Drawdown (Underwater) vs. MSCI World EUR"),
    ).toBeInTheDocument();

    // Rolling 3A por defecto y cambio a 5A
    expect(screen.getByText("+1,95%")).toBeInTheDocument();
    expect(screen.getByText("+17,40%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "5A" }));
    expect(screen.getByText("+10,20%")).toBeInTheDocument();
    expect(screen.getByText("+12,50%")).toBeInTheDocument();

    // Tabla de crisis con Dif. (pp)
    const crisisTable = screen.getByRole("table");
    expect(within(crisisTable).getByText("Dif. (pp)")).toBeInTheDocument();
    expect(within(crisisTable).getByText("+0,6 pp")).toBeInTheDocument();
  });

  it("valida Rf fuera de rango y emite cambios válidos en DetailQuantitativeControls", async () => {
    const user = userEvent.setup();
    const onChangeRiskFreeRateBps = vi.fn();

    render(
      <DetailQuantitativeControls
        benchmarkOptions={SAMPLE_DETAIL.benchmarkOptions}
        activeBenchmarkId={BM_ID}
        onChangeBenchmarkId={vi.fn()}
        riskFreeRateBps={200}
        onChangeRiskFreeRateBps={onChangeRiskFreeRateBps}
        isLoading={false}
      />,
    );

    const rfInput = screen.getByLabelText(/Tasa libre de riesgo/i);
    await user.clear(rfInput);
    await user.type(rfInput, "25{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Máximo 20,00%");

    await user.clear(rfInput);
    await user.type(rfInput, "1,50{Enter}");
    expect(onChangeRiskFreeRateBps).toHaveBeenCalledWith(150);
  });

  it("muestra degradación con CTA Importar Yahoo si faltan meses y estados Loading/Error", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onImportYahoo = vi.fn();

    const { rerender } = render(
      <InstrumentQuantitativeDetailView
        data={undefined}
        isLoading={true}
        error={null}
        onRetry={onRetry}
        onImportYahoo={onImportYahoo}
        onImportCsv={vi.fn()}
      />,
    );

    expect(screen.getAllByLabelText("Cargando indicador")).toHaveLength(8);

    rerender(
      <InstrumentQuantitativeDetailView
        data={undefined}
        isLoading={false}
        error="Error en detalle cuantitativo"
        onRetry={onRetry}
        onImportYahoo={onImportYahoo}
        onImportCsv={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Error en detalle cuantitativo"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <InstrumentQuantitativeDetailView
        data={{
          ...SAMPLE_DETAIL,
          risk: {
            ...SAMPLE_DETAIL.risk,
            monthsCount: 4,
            hasSufficientMonthlyData: false,
          },
        }}
        isLoading={false}
        error={null}
        onRetry={onRetry}
        onImportYahoo={onImportYahoo}
        onImportCsv={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/Requiere al menos 12 meses de histórico mensual/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Importar Yahoo" }));
    expect(onImportYahoo).toHaveBeenCalledTimes(1);
  });
});
