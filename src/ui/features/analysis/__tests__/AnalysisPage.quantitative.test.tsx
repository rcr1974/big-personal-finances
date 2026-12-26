import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstrumentComparisonResponseDto } from "@/shared/contracts/instruments.contract";
import type { QuantitativeComparisonAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";
import { AnalysisPage } from "@/ui/features/analysis/AnalysisPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const BM_ID = "11111111-1111-4111-8111-111111111111";

const COMPARISON_DTO: InstrumentComparisonResponseDto = {
  years: [2024, 2025],
  availableMinYear: 2024,
  availableMaxYear: 2025,
  onlyCommonYears: false,
  commonYearsCount: 2,
  rows: [
    {
      instrument: {
        id: BM_ID,
        name: "MSCI World (EUR, Acumulación)",
        isinOrTicker: "NDDUWI",
        yahooTicker: "IWDA.AS",
        type: "index",
        linkedVehicleId: null,
        linkedVehicleName: null,
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
        notes: null,
        annualYearsCount: 2,
        monthlyRecordsCount: 24,
        firstYear: 2024,
        lastYear: 2025,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      cellsByYear: {
        "2024": {
          year: 2024,
          returnBps: 2500,
          source: "system_seed",
          origin: "explicit",
        },
        "2025": {
          year: 2025,
          returnBps: 1000,
          source: "system_seed",
          origin: "explicit",
        },
      },
      base100ByYear: { "2024": 125, "2025": 137.5 },
      summary: {
        yearsWithData: 2,
        positiveYearsCount: 2,
        cagrBps: 1726,
        bestYear: { year: 2024, returnBps: 2500 },
        worstYear: { year: 2025, returnBps: 1000 },
        positiveYearsRatio: 1,
      },
    },
  ],
};

const ANALYTICS_DTO: QuantitativeComparisonAnalyticsResponseDto = {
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
  ],
  riskFreeRateBps: 200,
  fromMonth: "2024-01",
  toMonth: "2025-12",
  monthsTimeline: ["2024-01", "2025-12"],
  regimeBands: [{ regime: "growth", fromMonth: "2024-01", toMonth: "2025-12" }],
  crisisEpisodes: [],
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
        monthsCount: 24,
        hasSufficientMonthlyData: true,
        hasMonthlyGaps: false,
        cagrBps: 1726,
        volatilityBps: 1210,
        sharpeRatio: 1.18,
        sortinoRatio: 1.65,
        calmarRatio: 2.1,
        drawdown: {
          maxDrawdownBps: -820,
          peakMonth: "2024-07",
          troughMonth: "2024-08",
          recoveryMonth: "2024-10",
          monthsToRecovery: 2,
          totalDurationMonths: 3,
          monthsSinceTrough: 2,
          isRecovered: true,
        },
      },
      benchmark: {
        commonMonthsCount: 24,
        beta: 1,
        alphaBps: 0,
        rSquaredBps: 10000,
        upsideCaptureBps: 10000,
        downsideCaptureBps: 10000,
        upMonthsCount: 16,
        downMonthsCount: 8,
      },
      monthlySeries: [
        { yearMonth: "2024-01", base100: 100, drawdownBps: 0 },
        { yearMonth: "2025-12", base100: 137.5, drawdownBps: 0 },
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
  correlationMatrix: { instrumentIds: [BM_ID], cells: [] },
};

describe("AnalysisPage — pestaña Riesgo y Benchmark (carga lazy)", () => {
  it("no llama a /api/instruments/analytics en Resumen anual y lo carga al activar Riesgo y Benchmark", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/instruments/comparison") {
        return new Response(JSON.stringify(COMPARISON_DTO), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/api/instruments/analytics") {
        const rf = Number(url.searchParams.get("riskFreeRateBps") ?? "200");
        return new Response(
          JSON.stringify({ ...ANALYTICS_DTO, riskFreeRateBps: rf }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AnalysisPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText("Rentabilidades anuales por instrumento"),
    ).toBeInTheDocument();

    const calledUrlsBefore = fetchMock.mock.calls.map(([arg]) => String(arg));
    expect(
      calledUrlsBefore.some((u) => u.includes("/api/instruments/analytics")),
    ).toBe(false);

    await user.click(screen.getByRole("tab", { name: "Riesgo y Benchmark" }));

    expect(
      await screen.findByText("Métricas de riesgo y calidad frente a benchmark"),
    ).toBeInTheDocument();

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/instruments/analytics") &&
            u.includes("riskFreeRateBps=200"),
        ),
      ).toBe(true);
    });

    await user.click(screen.getByRole("button", { name: "3%" }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([arg]) => String(arg));
      expect(
        urls.some(
          (u) =>
            u.includes("/api/instruments/analytics") &&
            u.includes("riskFreeRateBps=300"),
        ),
      ).toBe(true);
    });
  });
});
