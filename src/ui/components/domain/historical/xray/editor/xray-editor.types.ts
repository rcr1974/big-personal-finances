import type {
  XRayBlockSource,
  XRayCoverageStatus,
  XRayHoldingSource,
  XRaySector,
  XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";
import type {
  GetInstrumentXRayResponseDto,
  InstrumentXRaySnapshotDto,
  SaveManualXRayCompositionInput,
  XRayValuationMetricsDto,
} from "@/shared/contracts/xray.contract";

export type XRayEditorTab = "holdings" | "sectors";

export interface DraftHoldingRow {
  readonly localId: string;
  readonly name: string;
  readonly symbol: string;
  readonly weightText: string;
  readonly source: XRayHoldingSource;
  readonly yahooWeightBps: number | null;
  readonly originalYahooName: string | null;
  readonly originalYahooSymbol: string | null;
}

export interface DraftAssetAllocation {
  readonly stockText: string;
  readonly bondText: string;
  readonly cashText: string;
  readonly otherText: string;
}

export type DraftAssetAllocationKey = keyof DraftAssetAllocation;
export type DraftSectorWeights = Readonly<Record<XRaySector, string>>;

export interface XRayEditorDraft {
  readonly rows: readonly DraftHoldingRow[];
  readonly allocation: DraftAssetAllocation;
  readonly assetAllocationSource: XRayBlockSource;
  readonly sectors: DraftSectorWeights;
  readonly sectorWeightsSource: XRayBlockSource;
  readonly valuation: XRayValuationMetricsDto | null;
  readonly fetchedAt: string | null;
  readonly coverageStatus: XRayCoverageStatus;
}

export interface XRayEditorMetrics {
  readonly totalHoldingsWeightBps: number;
  readonly yahooCount: number;
  readonly manualCount: number;
  readonly allocationTotalBps: number;
  readonly sectorsTotalBps: number;
  readonly hasHoldingsOverflow: boolean;
  readonly hasAllocationOverflow: boolean;
  readonly hasSectorsOverflow: boolean;
}

export type XRayValidationResult =
  | {
      readonly ok: true;
      readonly payload: SaveManualXRayCompositionInput;
    }
  | {
      readonly ok: false;
      readonly errorMessage: string;
      readonly rowErrors: Readonly<Record<string, string>>;
      readonly targetTab: XRayEditorTab;
    };

export interface XRayCompositionEditorDrawerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly scope: XRaySnapshotScope;
  readonly targetId: string;
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
  readonly snapshot: InstrumentXRaySnapshotDto | null;
  readonly initialTab?: XRayEditorTab | undefined;
  readonly onSaved?: ((updated: GetInstrumentXRayResponseDto) => void) | undefined;
}
