import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GetInstrumentXRayResponseDto } from "@/shared/contracts/xray.contract";
import { InstrumentXRayDetailView } from "@/ui/components/domain/historical/xray/InstrumentXRayDetailView";
import { XRaySectorTooltipContent } from "@/ui/components/domain/historical/xray/XRaySectorWeightsChart";
import {
  computeAssetAllocationTotalBps,
  computeTopHoldingsTotalBps,
  formatUpdatedAtDateEs,
  XRAY_SECTOR_LABELS,
} from "@/ui/components/domain/historical/xray/xray-formatters";

afterEach(() => {
  cleanup();
});

const INSTRUMENT_ID = "11111111-1111-4111-8111-111111111111";
const SNAPSHOT_ID = "22222222-2222-4222-8222-222222222222";

const FULL_XRAY_DATA: GetInstrumentXRayResponseDto = {
  scope: "analysis",
  instrumentId: INSTRUMENT_ID,
  instrumentName: "Vanguard FTSE All-World UCITS ETF",
  yahooTicker: "VWCE.DE",
  snapshot: {
    id: SNAPSHOT_ID,
    scope: "analysis",
    instrumentId: INSTRUMENT_ID,
    targetId: INSTRUMENT_ID,
    yahooTicker: "VWCE.DE",
    coverageStatus: "full",
    assetAllocation: {
      stockBps: 9840,
      bondBps: 10,
      cashBps: 110,
      otherBps: 40,
    },
    assetAllocationSource: "yahoo",
    valuation: {
      peHundredths: 2145,
      pbHundredths: 312,
      peCategoryHundredths: 1980,
      pbCategoryHundredths: 285,
    },
    topHoldings: [
      {
        symbol: "AAPL",
        name: "Apple Inc.",
        weightBps: 412,
        source: "yahoo",
        yahooWeightBps: null,
      },
      {
        symbol: "NVDA",
        name: "NVIDIA Corp.",
        weightBps: 385,
        source: "yahoo",
        yahooWeightBps: null,
      },
      {
        symbol: null,
        name: "Taiwan Semiconductor",
        weightBps: 106,
        source: "yahoo",
        yahooWeightBps: null,
      },
    ],
    sectorWeights: [
      { sector: "technology", weightBps: 2480 },
      { sector: "financial_services", weightBps: 1620 },
      { sector: "healthcare", weightBps: 1090 },
    ],
    sectorWeightsSource: "yahoo",
    compositionOrigin: "yahoo",
    totalHoldingsWeightBps: 903,
    hasWeightOverflow: false,
    fetchedAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-20T10:00:00.000Z",
  },
};

describe("xray-formatters", () => {
  it("traduce sectores a es-ES y calcula totales de reparto y Top 10", () => {
    expect(XRAY_SECTOR_LABELS.technology).toBe("Tecnología");
    expect(XRAY_SECTOR_LABELS.financial_services).toBe("Servicios financieros");
    expect(XRAY_SECTOR_LABELS.realestate).toBe("Inmobiliario");
    expect(formatUpdatedAtDateEs("2026-12-20T10:00:00.000Z")).toBe(
      "20 dic 2026",
    );
    expect(formatUpdatedAtDateEs(null)).toBeNull();
    expect(
      computeAssetAllocationTotalBps({
        stockBps: 9840,
        bondBps: 10,
        cashBps: 110,
        otherBps: 40,
      }),
    ).toBe(10000);
    expect(
      computeAssetAllocationTotalBps({
        stockBps: null,
        bondBps: null,
        cashBps: null,
        otherBps: null,
      }),
    ).toBeNull();
    expect(
      computeTopHoldingsTotalBps(FULL_XRAY_DATA.snapshot?.topHoldings ?? []),
    ).toBe(903);
  });
});

describe("InstrumentXRayDetailView", () => {
  it("pinta cobertura completa: reparto, PER/P/B con categoría, Gráfica 13, Top 10 y botón refrescar", async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    const onOpenEditor = vi.fn();

    render(
      <InstrumentXRayDetailView
        data={FULL_XRAY_DATA}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={vi.fn()}
        onRefresh={onRefresh}
        onOpenEditor={onOpenEditor}
      />,
    );

    expect(screen.getByText("Cobertura completa")).toBeInTheDocument();
    expect(screen.getByText("Actualizado el 20 dic 2026")).toBeInTheDocument();

    // Reparto por clase de activo
    expect(screen.getByText("Reparto por clase de activo")).toBeInTheDocument();
    expect(screen.getByText("100,00%")).toBeInTheDocument();
    expect(screen.getByText("98,40%")).toBeInTheDocument();
    expect(screen.getByText("1,10%")).toBeInTheDocument();
    expect(screen.getByText("0,10%")).toBeInTheDocument();
    expect(screen.getByText("0,40%")).toBeInTheDocument();

    // Valoración agregada
    expect(screen.getByText("Valoración agregada")).toBeInTheDocument();
    expect(screen.getByText("21,45x")).toBeInTheDocument();
    expect(screen.getByText("Categoría: 19,80x")).toBeInTheDocument();
    expect(screen.getByText("3,12x")).toBeInTheDocument();
    expect(screen.getByText("Categoría: 2,85x")).toBeInTheDocument();

    // Gráfica 13 — Pesos por sector
    expect(screen.getByText("Pesos por sector")).toBeInTheDocument();
    expect(screen.getByText("3 sectores")).toBeInTheDocument();

    // Top 10 posiciones
    expect(screen.getByText("Top 10 posiciones")).toBeInTheDocument();
    expect(screen.getByText("9,03% del total")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Apple Inc.")).toBeInTheDocument();
    expect(within(table).getByText("AAPL")).toBeInTheDocument();
    expect(within(table).getByText("4,12%")).toBeInTheDocument();
    expect(within(table).getByText("Taiwan Semiconductor")).toBeInTheDocument();
    expect(within(table).getByText("—")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Actualizar desde Yahoo/i }),
    );
    expect(onRefresh).toHaveBeenCalledWith("VWCE.DE");

    await user.click(
      screen.getByRole("button", { name: /Editar composición/i }),
    );
    expect(onOpenEditor).toHaveBeenCalledTimes(1);
  });

  it("formatea correctamente XRaySectorTooltipContent", () => {
    render(
      <XRaySectorTooltipContent
        active={true}
        sectorLabel="Tecnología"
        weightBps={2480}
      />,
    );

    expect(screen.getByText("Tecnología")).toBeInTheDocument();
    expect(screen.getByText("Peso sectorial")).toBeInTheDocument();
    expect(screen.getByText("24,80%")).toBeInTheDocument();
  });

  it("muestra degradación elegante en cobertura parcial sin Top 10 y en fondo UCITS sin desglose", () => {
    const partialData: GetInstrumentXRayResponseDto = {
      ...FULL_XRAY_DATA,
      snapshot: {
        ...FULL_XRAY_DATA.snapshot!,
        coverageStatus: "partial",
        topHoldings: [],
        valuation: {
          peHundredths: 1850,
          pbHundredths: null,
          peCategoryHundredths: null,
          pbCategoryHundredths: null,
        },
      },
    };

    const onOpenEditor = vi.fn();

    const { rerender } = render(
      <InstrumentXRayDetailView
        data={partialData}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={vi.fn()}
        onRefresh={vi.fn()}
        onOpenEditor={onOpenEditor}
      />,
    );

    expect(screen.getByText("Cobertura parcial")).toBeInTheDocument();
    expect(screen.getByText("18,50x")).toBeInTheDocument();
    expect(
      screen.getByText(/Sin Top 10 de posiciones publicado por Yahoo Finance/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    const unavailableData: GetInstrumentXRayResponseDto = {
      ...FULL_XRAY_DATA,
      snapshot: {
        ...FULL_XRAY_DATA.snapshot!,
        coverageStatus: "unavailable",
        assetAllocation: {
          stockBps: null,
          bondBps: null,
          cashBps: null,
          otherBps: null,
        },
        valuation: {
          peHundredths: null,
          pbHundredths: null,
          peCategoryHundredths: null,
          pbCategoryHundredths: null,
        },
        topHoldings: [],
        sectorWeights: [],
      },
    };

    rerender(
      <InstrumentXRayDetailView
        data={unavailableData}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={vi.fn()}
        onRefresh={vi.fn()}
        onOpenEditor={onOpenEditor}
      />,
    );

    expect(screen.getByText("Sin desglose")).toBeInTheDocument();
    expect(
      screen.getByText(/Yahoo Finance no publica desglose X-Ray/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/fondos de inversión UCITS europeos/i)).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /Editar composición/i }).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("muestra columna Origen, banner hasWeightOverflow, título dinámico Posiciones (N) y edición en estado vacío", async () => {
    const user = userEvent.setup();
    const onOpenEditor = vi.fn();

    const manyHoldings = [
      {
        symbol: "AAPL",
        name: "Apple Inc.",
        weightBps: 1500,
        source: "yahoo" as const,
        yahooWeightBps: null,
      },
      {
        symbol: "MSFT",
        name: "Microsoft Corp.",
        weightBps: 1200,
        source: "manual_override" as const,
        yahooWeightBps: 1000,
      },
      {
        symbol: "ASML",
        name: "ASML Holding N.V.",
        weightBps: 1100,
        source: "manual" as const,
        yahooWeightBps: null,
      },
      ...Array.from({ length: 9 }, (_, idx) => ({
        symbol: `SYM${idx + 1}`,
        name: `Empresa Extra ${idx + 1}`,
        weightBps: 800,
        source: "manual" as const,
        yahooWeightBps: null,
      })),
    ];

    const hybridOverflowData: GetInstrumentXRayResponseDto = {
      ...FULL_XRAY_DATA,
      snapshot: {
        ...FULL_XRAY_DATA.snapshot!,
        compositionOrigin: "hybrid",
        topHoldings: manyHoldings,
        totalHoldingsWeightBps: 11000,
        hasWeightOverflow: true,
        fetchedAt: null,
        updatedAt: "2026-12-22T10:00:00.000Z",
      },
    };

    const { rerender } = render(
      <InstrumentXRayDetailView
        data={hybridOverflowData}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={vi.fn()}
        onRefresh={vi.fn()}
        onOpenEditor={onOpenEditor}
      />,
    );

    expect(screen.getByText("Híbrido")).toBeInTheDocument();
    expect(screen.getByText("Actualizado el 22 dic 2026")).toBeInTheDocument();
    expect(
      screen.getByText(/La suma de posiciones supera el 100,00%/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Posiciones (12)")).toBeInTheDocument();

    const table = screen.getByRole("table");
    expect(
      within(table).getByRole("columnheader", { name: "Origen" }),
    ).toBeInTheDocument();
    expect(within(table).getByText("Yahoo")).toBeInTheDocument();
    expect(within(table).getByText("Editado")).toBeInTheDocument();
    expect(within(table).getAllByText("Manual").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(
      within(table).queryByText("Empresa Extra 9"),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Ver las 12 posiciones/i }),
    );
    expect(within(table).getByText("Empresa Extra 9")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Mostrar menos/i }));
    expect(
      within(table).queryByText("Empresa Extra 9"),
    ).not.toBeInTheDocument();

    // Estado vacío (snapshot === null) también ofrece Editar composición
    rerender(
      <InstrumentXRayDetailView
        data={{ ...FULL_XRAY_DATA, yahooTicker: null, snapshot: null }}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={vi.fn()}
        onRefresh={vi.fn()}
        onOpenEditor={onOpenEditor}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Editar composición/i }),
    );
    expect(onOpenEditor).toHaveBeenCalledTimes(1);
  });

  it("gestiona snapshot nulo con ticker existente, validación Zod sin ticker, Loading y Error", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onRefresh = vi.fn();

    const { rerender } = render(
      <InstrumentXRayDetailView
        data={undefined}
        isLoading={true}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={onRetry}
        onRefresh={onRefresh}
        onOpenEditor={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Cargando radiografía X-Ray")).toBeInTheDocument();

    rerender(
      <InstrumentXRayDetailView
        data={undefined}
        isLoading={false}
        error="Error de red local"
        isRefreshing={false}
        refreshError={null}
        onRetry={onRetry}
        onRefresh={onRefresh}
        onOpenEditor={vi.fn()}
      />,
    );
    expect(screen.getByText("Error de red local")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    // Snapshot nulo CON ticker
    rerender(
      <InstrumentXRayDetailView
        data={{ ...FULL_XRAY_DATA, snapshot: null }}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={onRetry}
        onRefresh={onRefresh}
        onOpenEditor={vi.fn()}
      />,
    );
    await user.click(
      screen.getByRole("button", { name: /Consultar X-Ray en Yahoo/i }),
    );
    expect(onRefresh).toHaveBeenCalledWith("VWCE.DE");

    // Snapshot nulo SIN ticker → validación Zod inline
    rerender(
      <InstrumentXRayDetailView
        data={{ ...FULL_XRAY_DATA, yahooTicker: null, snapshot: null }}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={onRetry}
        onRefresh={onRefresh}
        onOpenEditor={vi.fn()}
      />,
    );
    const tickerInput = screen.getByLabelText(/Ticker Yahoo Finance/i);
    await user.type(tickerInput, "invalido!!");
    await user.click(
      screen.getByRole("button", { name: /Guardar y consultar X-Ray/i }),
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(onRefresh).toHaveBeenCalledTimes(1);

    await user.clear(tickerInput);
    await user.type(tickerInput, "IWDA.AS");
    await user.click(
      screen.getByRole("button", { name: /Guardar y consultar X-Ray/i }),
    );
    expect(onRefresh).toHaveBeenLastCalledWith("IWDA.AS");
  });
});
