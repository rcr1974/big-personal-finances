import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { XRayOverlapResponseDto } from "@/shared/contracts/xray.contract";
import type { XRayOverlapCandidateOption } from "@/ui/components/domain/historical/xray/xray-overlap.helpers";
import { XRayOverlapTabPanel } from "@/ui/components/domain/historical/xray/XRayOverlapTabPanel";

const mockUseXRayOverlap = vi.fn();
const mockRefreshBatchMutate = vi.fn();
const mockUseRefreshXRayBatch = vi.fn();

vi.mock("@/ui/api/enrichment.api", () => ({
  useXRayOverlap: (...args: unknown[]) => mockUseXRayOverlap(...args),
  useRefreshXRayBatch: (...args: unknown[]) =>
    mockUseRefreshXRayBatch(...args),
}));

const ID_VWCE = "11111111-1111-4111-8111-111111111111";
const ID_IWDA = "22222222-2222-4222-8222-222222222222";
const ID_UCITS = "33333333-3333-4333-8333-333333333333";

const CANDIDATES: readonly XRayOverlapCandidateOption[] = [
  {
    id: ID_VWCE,
    name: "Vanguard FTSE All-World",
    yahooTicker: "VWCE.DE",
    isBenchmark: false,
    linkedVehicleId: "v-1",
  },
  {
    id: ID_IWDA,
    name: "iShares Core MSCI World",
    yahooTicker: "IWDA.AS",
    isBenchmark: false,
    linkedVehicleId: "v-2",
  },
  {
    id: ID_UCITS,
    name: "Fidelity MSCI World Index",
    yahooTicker: "0P00000RQC.F",
    isBenchmark: false,
    linkedVehicleId: "v-3",
  },
];

const OVERLAP_DATA: XRayOverlapResponseDto = {
  scope: "analysis",
  mode: "portfolio_weighted",
  coverageBps: 7840,
  totalPortfolioValueCents: 12_000_000,
  coveredPortfolioValueCents: 9_408_000,
  coveredInstruments: [
    {
      instrumentId: ID_VWCE,
      vehicleId: "11111111-1111-4111-8111-111111111112",
      instrumentName: "Vanguard FTSE All-World",
      yahooTicker: "VWCE.DE",
      coverageStatus: "full",
      compositionOrigin: "yahoo",
      holdingsCount: 10,
      hasWeightOverflow: false,
      weightBps: 6000,
      portfolioValueCents: 5_644_800,
      fetchedAt: "2026-12-20T10:00:00.000Z",
      updatedAt: "2026-12-20T10:00:00.000Z",
    },
    {
      instrumentId: ID_IWDA,
      vehicleId: "22222222-2222-4222-8222-222222222223",
      instrumentName: "iShares Core MSCI World",
      yahooTicker: "IWDA.AS",
      coverageStatus: "full",
      compositionOrigin: "yahoo",
      holdingsCount: 10,
      hasWeightOverflow: false,
      weightBps: 4000,
      portfolioValueCents: 3_763_200,
      fetchedAt: "2026-12-20T10:00:00.000Z",
      updatedAt: "2026-12-20T10:00:00.000Z",
    },
  ],
  excludedInstruments: [
    {
      instrumentId: ID_UCITS,
      vehicleId: "33333333-3333-4333-8333-333333333334",
      instrumentName: "Fidelity MSCI World Index",
      yahooTicker: "0P00000RQC.F",
      reason: "no_xray_data",
      portfolioValueCents: 2_592_000,
    },
  ],
  overlappingCompaniesCount: 7,
  top5CombinedWeightBps: 1945,
  totalHoldingsCount: 1,
  holdings: [
    {
      canonicalKey: "AAPL",
      symbol: "AAPL",
      name: "Apple Inc.",
      instrumentsCount: 2,
      combinedWeightBps: 447,
      breakdown: [
        {
          instrumentId: ID_VWCE,
          instrumentName: "Vanguard FTSE All-World",
          yahooTicker: "VWCE.DE",
          instrumentWeightBps: 425,
          source: "yahoo",
        },
        {
          instrumentId: ID_IWDA,
          instrumentName: "iShares Core MSCI World",
          yahooTicker: "IWDA.AS",
          instrumentWeightBps: 480,
          source: "yahoo",
        },
      ],
    },
  ],
  aggregatedSectors: [
    { sector: "technology", weightBps: 2596 },
    { sector: "financial_services", weightBps: 1588 },
  ],
  pairOverlaps: [
    {
      instrumentAId: ID_VWCE,
      instrumentAName: "Vanguard FTSE All-World",
      instrumentBId: ID_IWDA,
      instrumentBName: "iShares Core MSCI World",
      commonHoldingsCount: 9,
      minOverlapBps: 2130,
      level: "high",
    },
  ],
};

beforeEach(() => {
  mockUseXRayOverlap.mockReset();
  mockRefreshBatchMutate.mockReset();
  mockUseRefreshXRayBatch.mockReset();
  mockUseRefreshXRayBatch.mockReturnValue({
    mutate: mockRefreshBatchMutate,
    isPending: false,
    isError: false,
    error: null,
  });
});

afterEach(() => {
  cleanup();
});

describe("XRayOverlapTabPanel", () => {
  it("renders loading skeletons while fetching overlap data", () => {
    mockUseXRayOverlap.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(
      <XRayOverlapTabPanel scope="analysis" instruments={CANDIDATES} />,
    );

    expect(
      screen.getByRole("status", {
        name: /Cargando análisis de solapamiento X-Ray/i,
      }),
    ).toBeInTheDocument();
  });

  it("renders error banner and allows retrying when query fails", async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    mockUseXRayOverlap.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("Error temporal de servidor"),
      refetch,
    });

    render(
      <XRayOverlapTabPanel scope="analysis" instruments={CANDIDATES} />,
    );

    expect(screen.getByText("Error temporal de servidor")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Reintentar/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("renders coverage banner, KPIs, repeated holdings, aggregated sectors, pairs and mode switching in analysis", async () => {
    const user = userEvent.setup();
    mockUseXRayOverlap.mockReturnValue({
      data: OVERLAP_DATA,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(
      <XRayOverlapTabPanel scope="analysis" instruments={CANDIDATES} />,
    );

    // Banner transparente de cobertura + exclusión UCITS + aviso Top 10
    const banner = screen.getByRole("status");
    expect(banner).toHaveTextContent("78,40%");
    expect(banner).toHaveTextContent("Fidelity MSCI World Index");
    expect(banner).toHaveTextContent("límite inferior basado en el Top 10");

    // 3 KPIs
    expect(screen.getByText("Cobertura X-Ray sobre cartera")).toBeInTheDocument();
    expect(screen.getByText("78,40%")).toBeInTheDocument();
    expect(screen.getByText("7 compañías")).toBeInTheDocument();
    expect(screen.getByText("19,45%")).toBeInTheDocument();

    // Empresas repetidas
    const holdingsCard = screen
      .getByRole("heading", {
        name: "Empresas repetidas y concentración oculta",
      })
      .closest("section");
    expect(holdingsCard).not.toBeNull();
    if (holdingsCard !== null) {
      expect(within(holdingsCard).getByText("Apple Inc. (AAPL)")).toBeInTheDocument();
      expect(within(holdingsCard).getByText("2 de 2")).toBeInTheDocument();
      expect(
        within(holdingsCard).getByText("VWCE 4,25% · IWDA 4,80%"),
      ).toBeInTheDocument();
      expect(within(holdingsCard).getByText("4,47%")).toBeInTheDocument();
    }

    // Exposición sectorial agregada
    expect(
      screen.getByText("Exposición sectorial agregada"),
    ).toBeInTheDocument();
    expect(screen.getByText("Tecnología")).toBeInTheDocument();
    expect(screen.getByText("25,96%")).toBeInTheDocument();

    // Solapamiento por pares
    const pairsSection = screen
      .getByRole("heading", { name: "Solapamiento por pares (sobre Top 10)" })
      .closest("section");
    expect(pairsSection).not.toBeNull();
    if (pairsSection !== null) {
      expect(
        within(pairsSection).getByText(
          "Vanguard FTSE All-World ↔ iShares Core MSCI World",
        ),
      ).toBeInTheDocument();
      expect(within(pairsSection).getByText("9 de 10")).toBeInTheDocument();
      expect(within(pairsSection).getByText("21,30%")).toBeInTheDocument();
      expect(
        within(pairsSection).getByText("Solapamiento alto"),
      ).toBeInTheDocument();
    }

    // Cambio de modo a Comparativa equitativa
    await user.click(
      screen.getByRole("button", { name: "Comparativa equitativa" }),
    );
    expect(mockUseXRayOverlap).toHaveBeenLastCalledWith("analysis", {
      mode: "equal",
      instrumentIds: undefined,
    });

    // Refresco en lote
    await user.click(
      screen.getByRole("button", { name: /Actualizar X-Ray/i }),
    );
    expect(mockRefreshBatchMutate).toHaveBeenCalledWith(
      {
        scope: "analysis",
        items: [
          { instrumentId: ID_VWCE, yahooTicker: "VWCE.DE" },
          { instrumentId: ID_IWDA, yahooTicker: "IWDA.AS" },
          { instrumentId: ID_UCITS, yahooTicker: "0P00000RQC.F" },
        ],
        saveYahooTickers: false,
      },
      expect.any(Object),
    );
  });

  it("forces equal mode without portfolio toggle in watchlist scope", () => {
    mockUseXRayOverlap.mockReturnValue({
      data: {
        ...OVERLAP_DATA,
        scope: "watchlist",
        mode: "equal",
        totalPortfolioValueCents: null,
        coveredPortfolioValueCents: null,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(
      <XRayOverlapTabPanel scope="watchlist" instruments={CANDIDATES} />,
    );

    expect(
      screen.queryByRole("button", { name: "Ponderado por Cartera" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Comparativa equitativa")).toBeInTheDocument();
    expect(mockUseXRayOverlap).toHaveBeenCalledWith("watchlist", {
      mode: "equal",
      instrumentIds: undefined,
    });
  });

  it("renders educational empty state with batch refresh CTA when no instruments have X-Ray coverage", async () => {
    const user = userEvent.setup();
    mockUseXRayOverlap.mockReturnValue({
      data: {
        ...OVERLAP_DATA,
        coverageBps: 0,
        coveredPortfolioValueCents: 0,
        coveredInstruments: [],
        overlappingCompaniesCount: 0,
        top5CombinedWeightBps: 0,
        holdings: [],
        aggregatedSectors: [],
        pairOverlaps: [],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(
      <XRayOverlapTabPanel scope="analysis" instruments={CANDIDATES} />,
    );

    expect(
      screen.getByText("Sin desglose X-Ray disponible para analizar"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Actualizar X-Ray desde Yahoo/i }),
    );
    expect(mockRefreshBatchMutate).toHaveBeenCalledTimes(1);
  });
});
