import { describe, expect, it } from "vitest";
import type { XRayOverlapResponseDto } from "@/shared/contracts/xray.contract";
import {
  buildAggregatedSectorRows,
  buildCoverageBannerMessage,
  buildCoverageStripHeader,
  buildRefreshBatchItems,
  formatHoldingBreakdown,
  MAX_XRAY_BATCH_REFRESH_ITEMS,
  XRAY_EXCLUSION_REASON_LABELS,
  XRAY_PAIR_LEVEL_META,
  type XRayOverlapCandidateOption,
} from "@/ui/components/domain/historical/xray/xray-overlap.helpers";

function createOverlapResponse(
  overrides: Partial<XRayOverlapResponseDto> = {},
): XRayOverlapResponseDto {
  return {
    scope: "analysis",
    mode: "portfolio_weighted",
    coverageBps: 7840,
    totalPortfolioValueCents: 12_000_000,
    coveredPortfolioValueCents: 9_408_000,
    coveredInstruments: [
      {
        instrumentId: "11111111-1111-4111-8111-111111111111",
        vehicleId: "11111111-1111-4111-8111-111111111112",
        instrumentName: "Vanguard FTSE All-World",
        yahooTicker: "VWCE.DE",
        coverageStatus: "full",
        compositionOrigin: "yahoo",
        holdingsCount: 10,
        hasWeightOverflow: false,
        weightBps: 5000,
        portfolioValueCents: 4_704_000,
        fetchedAt: "2026-12-20T10:00:00.000Z",
        updatedAt: "2026-12-20T10:00:00.000Z",
      },
      {
        instrumentId: "22222222-2222-4222-8222-222222222222",
        vehicleId: "22222222-2222-4222-8222-222222222223",
        instrumentName: "iShares Core MSCI World",
        yahooTicker: "IWDA.AS",
        coverageStatus: "full",
        compositionOrigin: "yahoo",
        holdingsCount: 10,
        hasWeightOverflow: false,
        weightBps: 5000,
        portfolioValueCents: 4_704_000,
        fetchedAt: "2026-12-20T10:00:00.000Z",
        updatedAt: "2026-12-20T10:00:00.000Z",
      },
    ],
    excludedInstruments: [
      {
        instrumentId: "33333333-3333-4333-8333-333333333333",
        vehicleId: "33333333-3333-4333-8333-333333333334",
        instrumentName: "Fidelity MSCI World Index",
        yahooTicker: "0P00000RQC.F",
        reason: "no_xray_data",
        portfolioValueCents: 2_592_000,
      },
    ],
    overlappingCompaniesCount: 7,
    top5CombinedWeightBps: 1945,
    totalHoldingsCount: 0,
    holdings: [],
    aggregatedSectors: [],
    pairOverlaps: [],
    ...overrides,
  };
}

describe("xray-overlap.helpers", () => {
  it("builds transparent coverage banner with excluded UCITS notice and Top 10 lower-bound disclaimer", () => {
    const message = buildCoverageBannerMessage(createOverlapResponse());

    expect(message).toContain("78,40%");
    expect(message).toContain("2 de 3 vehículos");
    expect(message).toContain("«Fidelity MSCI World Index»");
    expect(message).toContain("sin desglose en Yahoo");
    expect(message).toContain("límite inferior basado en el Top 10");
  });

  it("includes Top 10 lower-bound notice even at 100% coverage in equal mode", () => {
    const message = buildCoverageBannerMessage(
      createOverlapResponse({
        scope: "watchlist",
        mode: "equal",
        coverageBps: 10000,
        totalPortfolioValueCents: null,
        coveredPortfolioValueCents: null,
        excludedInstruments: [],
      }),
    );

    expect(message).toContain("100,00%");
    expect(message).toContain("comparativa equitativa");
    expect(message).toContain("2 de 2 instrumentos");
    expect(message).toContain("límite inferior basado en el Top 10");
  });

  it("groups aggregated sectors into top 6 plus Otros when more than 6 sectors exist", () => {
    const rows = buildAggregatedSectorRows([
      { sector: "technology", weightBps: 3140 },
      { sector: "financial_services", weightBps: 1410 },
      { sector: "communication_services", weightBps: 1080 },
      { sector: "consumer_cyclical", weightBps: 1020 },
      { sector: "healthcare", weightBps: 960 },
      { sector: "industrials", weightBps: 890 },
      { sector: "consumer_defensive", weightBps: 600 },
      { sector: "energy", weightBps: 500 },
      { sector: "utilities", weightBps: 400 },
    ]);

    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({
      key: "technology",
      label: "Tecnología",
      weightBps: 3140,
      isOther: false,
    });
    expect(rows[6]).toEqual({
      key: "other",
      label: "Otros",
      weightBps: 1500,
      isOther: true,
    });
  });

  it("formats holding breakdown using short ticker symbols and manual/override source tags", () => {
    const text = formatHoldingBreakdown([
      {
        instrumentId: "11111111-1111-4111-8111-111111111111",
        instrumentName: "Vanguard FTSE All-World",
        yahooTicker: "VWCE.DE",
        instrumentWeightBps: 425,
        source: "yahoo",
      },
      {
        instrumentId: "22222222-2222-4222-8222-222222222222",
        instrumentName: "Fondo Sin Ticker",
        yahooTicker: null,
        instrumentWeightBps: 310,
        source: "manual",
      },
      {
        instrumentId: "33333333-3333-4333-8333-333333333333",
        instrumentName: "iShares Core MSCI World",
        yahooTicker: "IWDA.AS",
        instrumentWeightBps: 390,
        source: "manual_override",
      },
    ]);

    expect(text).toBe(
      "VWCE 4,25% · Fondo Sin Ticker 3,10% (Manual) · IWDA 3,90% (Editado)",
    );
  });

  it("builds hybrid coverage strip header mentioning manual/hybrid count and preservation notice", () => {
    const header = buildCoverageStripHeader(
      createOverlapResponse({
        coveredInstruments: [
          ...createOverlapResponse().coveredInstruments,
          {
            instrumentId: "44444444-4444-4444-8444-444444444444",
            vehicleId: "44444444-4444-4444-8444-444444444445",
            instrumentName: "Fidelity MSCI World",
            yahooTicker: "0P00000RQC.F",
            coverageStatus: "full",
            compositionOrigin: "hybrid",
            holdingsCount: 14,
            hasWeightOverflow: false,
            weightBps: 2000,
            portfolioValueCents: 2_000_000,
            fetchedAt: "2026-12-20T10:00:00.000Z",
            updatedAt: "2026-12-20T10:00:00.000Z",
          },
        ],
      }),
    );

    expect(header).toContain("78,40%");
    expect(header).toContain("3 de 4 vehículos cubiertos");
    expect(header).toContain("1 con composición manual/híbrida");
    expect(header).toContain("se respetan al actualizar desde Yahoo");
  });

  it("builds refresh batch items filtering by selection, skipping benchmarks by default and capping at 25", () => {
    const candidates: XRayOverlapCandidateOption[] = [
      {
        id: "id-bm",
        name: "MSCI World",
        yahooTicker: "URTH",
        isBenchmark: true,
        linkedVehicleId: null,
      },
      {
        id: "id-1",
        name: "VWCE",
        yahooTicker: "VWCE.DE",
        isBenchmark: false,
        linkedVehicleId: "v-1",
      },
      {
        id: "id-2",
        name: "Sin ticker",
        yahooTicker: null,
        isBenchmark: false,
        linkedVehicleId: "v-2",
      },
      {
        id: "id-3",
        name: "IWDA",
        yahooTicker: "IWDA.AS",
        isBenchmark: false,
        linkedVehicleId: "v-3",
      },
    ];

    expect(buildRefreshBatchItems(candidates, undefined)).toEqual([
      { instrumentId: "id-1", yahooTicker: "VWCE.DE" },
      { instrumentId: "id-3", yahooTicker: "IWDA.AS" },
    ]);

    expect(buildRefreshBatchItems(candidates, ["id-bm", "id-3"])).toEqual([
      { instrumentId: "id-bm", yahooTicker: "URTH" },
      { instrumentId: "id-3", yahooTicker: "IWDA.AS" },
    ]);

    const many: XRayOverlapCandidateOption[] = Array.from(
      { length: 30 },
      (_, idx) => ({
        id: `id-${idx}`,
        name: `ETF ${idx}`,
        yahooTicker: `ETF${idx}.DE`,
        isBenchmark: false,
        linkedVehicleId: `v-${idx}`,
      }),
    );
    expect(buildRefreshBatchItems(many, undefined)).toHaveLength(
      MAX_XRAY_BATCH_REFRESH_ITEMS,
    );
  });

  it("exposes labels for all exclusion reasons and pair overlap levels", () => {
    expect(XRAY_EXCLUSION_REASON_LABELS.no_xray_data).toBe(
      "sin desglose en Yahoo",
    );
    expect(XRAY_EXCLUSION_REASON_LABELS.no_snapshot).toBe(
      "sin snapshot X-Ray actualizado",
    );
    expect(XRAY_PAIR_LEVEL_META.high.label).toBe("Solapamiento alto");
    expect(XRAY_PAIR_LEVEL_META.medium.label).toBe("Solapamiento medio");
    expect(XRAY_PAIR_LEVEL_META.low.label).toBe("Solapamiento bajo");
  });
});
