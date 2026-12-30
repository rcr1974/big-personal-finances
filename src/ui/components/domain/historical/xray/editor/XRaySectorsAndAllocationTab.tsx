import type { XRaySector } from "@/shared/contracts/enums.contract";
import type {
  DraftAssetAllocation,
  DraftAssetAllocationKey,
  DraftSectorWeights,
  XRayEditorMetrics,
} from "./xray-editor.types";
import { XRayAssetAllocationEditorCard } from "./XRayAssetAllocationEditorCard";
import { XRaySectorWeightsEditorCard } from "./XRaySectorWeightsEditorCard";

export interface XRaySectorsAndAllocationTabProps {
  readonly allocation: DraftAssetAllocation;
  readonly sectors: DraftSectorWeights;
  readonly metrics: XRayEditorMetrics;
  readonly onChangeAllocation: (
    key: DraftAssetAllocationKey,
    value: string,
  ) => void;
  readonly onChangeSector: (sector: XRaySector, value: string) => void;
  readonly onClearSectors: () => void;
}

export function XRaySectorsAndAllocationTab({
  allocation,
  sectors,
  metrics,
  onChangeAllocation,
  onChangeSector,
  onClearSectors,
}: XRaySectorsAndAllocationTabProps) {
  return (
    <div className="space-y-5">
      <XRayAssetAllocationEditorCard
        allocation={allocation}
        totalBps={metrics.allocationTotalBps}
        hasOverflow={metrics.hasAllocationOverflow}
        onChangeAllocation={onChangeAllocation}
      />

      <XRaySectorWeightsEditorCard
        sectors={sectors}
        totalBps={metrics.sectorsTotalBps}
        hasOverflow={metrics.hasSectorsOverflow}
        onChangeSector={onChangeSector}
        onClearSectors={onClearSectors}
      />

      <p className="text-[12px] text-ink-muted">
        Los bloques vacíos se omiten sin bloquear el guardado.
      </p>
    </div>
  );
}
