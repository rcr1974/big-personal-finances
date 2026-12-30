import type {
  XRayCompositionOrigin,
  XRayCoverageStatus,
} from "@/shared/contracts/enums.contract";
import type {
  InstrumentXRaySnapshotDto,
  XRayHolding,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters/percent";
import {
  computeAssetAllocationTotalBps,
  XRAY_COVERAGE_META,
  type XRayCoverageBadgeMeta,
} from "@/ui/components/domain/historical/xray/xray-formatters";
import type { XRayEditorDraft } from "@/ui/components/domain/historical/xray/editor/xray-editor.types";
import { XRAY_GICS_SECTORS } from "@/ui/components/domain/historical/xray/editor/xray-editor.helpers";

export interface HybridCoverageBadgeMeta extends XRayCoverageBadgeMeta {
  readonly label: string;
}

export function buildHybridCoverageMeta(
  coverageStatus: XRayCoverageStatus,
  compositionOrigin: XRayCompositionOrigin,
): HybridCoverageBadgeMeta {
  const base = XRAY_COVERAGE_META[coverageStatus];
  if (coverageStatus === "unavailable") {
    return base;
  }
  if (compositionOrigin === "hybrid") {
    return { ...base, label: `${base.label} (híbrida)` };
  }
  if (compositionOrigin === "manual") {
    return { ...base, label: `${base.label} (manual)` };
  }
  return base;
}

export interface HoldingsOriginCounts {
  readonly yahooCount: number;
  readonly manualCount: number;
}

export function countHoldingsByOrigin(
  holdings: readonly XRayHolding[],
): HoldingsOriginCounts {
  let yahooCount = 0;
  let manualCount = 0;
  for (const holding of holdings) {
    if (holding.source === "yahoo") {
      yahooCount += 1;
    } else {
      manualCount += 1;
    }
  }
  return { yahooCount, manualCount };
}

export function getTopSectors(
  sectorWeights: readonly XRaySectorWeight[],
  limit = 3,
): readonly XRaySectorWeight[] {
  return [...sectorWeights]
    .sort((a, b) => b.weightBps - a.weightBps)
    .slice(0, limit);
}

export function buildDrawerXRaySummaryPill(
  rowsCount: number,
  totalWeightBps: number,
): string {
  if (rowsCount === 0) {
    return "Opcional";
  }
  const noun = rowsCount === 1 ? "posición" : "posiciones";
  return `${rowsCount} ${noun} · ${formatBpsToPercent(totalWeightBps)} cubierto`;
}

export function countFilledSectors(draft: XRayEditorDraft): number {
  return XRAY_GICS_SECTORS.filter(
    (sector) => draft.sectors[sector].trim().length > 0,
  ).length;
}

export function isSnapshotEffectivelyEmpty(
  snapshot: InstrumentXRaySnapshotDto | null,
): boolean {
  if (snapshot === null || snapshot.compositionOrigin === "empty") {
    return true;
  }
  const allocationTotal = computeAssetAllocationTotalBps(
    snapshot.assetAllocation,
  );
  return (
    snapshot.topHoldings.length === 0 &&
    snapshot.sectorWeights.length === 0 &&
    (allocationTotal === null || allocationTotal === 0)
  );
}
