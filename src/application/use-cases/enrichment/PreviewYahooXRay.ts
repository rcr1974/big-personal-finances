import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import { XRayCoverageEvaluator } from "@/domain/services/enrichment/XRayCoverageEvaluator";
import { normalizeHoldingSymbol } from "@/domain/services/enrichment/XRayHoldingMatcher";
import {
  MAX_XRAY_HOLDINGS,
  PreviewYahooXRayInputSchema,
  PreviewYahooXRayResponseSchema,
  type PreviewYahooXRayInput,
  type PreviewYahooXRayResponseDto,
} from "@/shared/contracts/xray.contract";

export interface PreviewYahooXRayDeps {
  readonly marketDataProvider: Pick<
    MarketDataProvider,
    "fetchInstrumentSummary"
  >;
  readonly clock: Clock;
}

export class PreviewYahooXRayUseCase {
  private readonly deps: PreviewYahooXRayDeps;

  constructor(deps: PreviewYahooXRayDeps) {
    this.deps = deps;
  }

  async execute(
    _userId: string,
    input: PreviewYahooXRayInput,
  ): Promise<PreviewYahooXRayResponseDto> {
    const parsed = PreviewYahooXRayInputSchema.parse(input);
    const summary = await this.deps.marketDataProvider.fetchInstrumentSummary({
      symbol: parsed.yahooTicker,
    });

    const topHoldings = summary.xray.topHoldings
      .map((item) => ({
        symbol: normalizeHoldingSymbol(item.symbol),
        name: item.name.trim(),
        weightBps: item.weightBps,
        source: "yahoo" as const,
        yahooWeightBps: null,
      }))
      .sort(
        (a, b) =>
          b.weightBps - a.weightBps || a.name.localeCompare(b.name, "es-ES"),
      )
      .slice(0, MAX_XRAY_HOLDINGS);

    const sectorWeights = [...summary.xray.sectorWeights].sort(
      (a, b) => b.weightBps - a.weightBps || a.sector.localeCompare(b.sector),
    );

    const coverageStatus = XRayCoverageEvaluator.evaluate({
      ...summary.xray,
      topHoldings,
      sectorWeights,
    });

    return PreviewYahooXRayResponseSchema.parse({
      yahooTicker: parsed.yahooTicker,
      shortName: summary.profile.shortName,
      coverageStatus,
      assetAllocation: {
        stockBps: summary.xray.stockBps,
        bondBps: summary.xray.bondBps,
        cashBps: summary.xray.cashBps,
        otherBps: summary.xray.otherBps,
      },
      valuation: {
        peHundredths: summary.xray.peHundredths,
        pbHundredths: summary.xray.pbHundredths,
        peCategoryHundredths: summary.xray.peCategoryHundredths,
        pbCategoryHundredths: summary.xray.pbCategoryHundredths,
      },
      topHoldings,
      sectorWeights,
      fetchedAt: this.deps.clock.nowIso(),
    });
  }
}
