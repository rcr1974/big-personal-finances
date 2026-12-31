import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import { XRayCompositionMerger } from "@/domain/services/enrichment/XRayCompositionMerger";
import { XRayCoverageEvaluator } from "@/domain/services/enrichment/XRayCoverageEvaluator";
import {
  normalizeAssetAllocationToCap,
  normalizeSectorWeightsToCap,
} from "@/domain/services/enrichment/xray-weight-normalizer";
import {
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

    const topHoldings = XRayCompositionMerger.normalizeIncomingYahooHoldings(
      summary.xray.topHoldings,
    );

    const sectorWeights = normalizeSectorWeightsToCap(
      summary.xray.sectorWeights,
    );

    const assetAllocation = normalizeAssetAllocationToCap({
      stockBps: summary.xray.stockBps,
      bondBps: summary.xray.bondBps,
      cashBps: summary.xray.cashBps,
      otherBps: summary.xray.otherBps,
    });

    const coverageStatus = XRayCoverageEvaluator.evaluate({
      ...summary.xray,
      ...assetAllocation,
      topHoldings,
      sectorWeights,
    });

    return parseOutputDto(PreviewYahooXRayResponseSchema, {
      yahooTicker: parsed.yahooTicker,
      shortName: summary.profile.shortName,
      coverageStatus,
      assetAllocation,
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
