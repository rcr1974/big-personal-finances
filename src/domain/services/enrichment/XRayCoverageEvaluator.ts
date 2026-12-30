import type { XRayCoverageStatus } from "@/shared/contracts/enums.contract";
import type {
  XRayHoldingInput,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";

export interface XRayCoverageInput {
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
  readonly peHundredths: number | null;
  readonly pbHundredths: number | null;
  readonly topHoldings: readonly XRayHoldingInput[];
  readonly sectorWeights: readonly XRaySectorWeight[];
}

export class XRayCoverageEvaluator {
  static evaluate(input: XRayCoverageInput): XRayCoverageStatus {
    const hasAssetMix =
      input.stockBps !== null ||
      input.bondBps !== null ||
      input.cashBps !== null ||
      input.otherBps !== null;
    const hasHoldings = input.topHoldings.length > 0;
    const hasSectors = input.sectorWeights.length > 0;
    const hasValuation =
      input.peHundredths !== null || input.pbHundredths !== null;

    if (hasHoldings && hasSectors && hasAssetMix) {
      return "full";
    }

    if (hasHoldings || hasSectors || hasAssetMix || hasValuation) {
      return "partial";
    }

    return "unavailable";
  }
}
