import type {
  XRayHoldingSource,
  XRayPairOverlapLevel,
} from "@/shared/contracts/enums.contract";
import type {
  XRayOverlapExclusionReason,
  XRayOverlapHoldingBreakdownSchema,
  XRayOverlapResponseDto,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { XRAY_SECTOR_LABELS } from "@/ui/components/domain/historical/xray/xray-formatters";
import type { z } from "zod";

export const MAX_XRAY_BATCH_REFRESH_ITEMS = 25;
const MAX_PRIMARY_SECTOR_BARS = 6;

export interface XRayOverlapCandidateOption {
  readonly id: string;
  readonly name: string;
  readonly yahooTicker: string | null;
  readonly isBenchmark: boolean;
  readonly linkedVehicleId: string | null;
}

export interface XRayRefreshBatchItem {
  readonly instrumentId: string;
  readonly yahooTicker: string;
}

export interface AggregatedSectorRow {
  readonly key: string;
  readonly label: string;
  readonly weightBps: number;
  readonly isOther: boolean;
}

export interface XRayPairLevelMeta {
  readonly label: string;
  readonly badgeVariant: "negative" | "warning" | "positive";
}

export const XRAY_PAIR_LEVEL_META: Readonly<
  Record<XRayPairOverlapLevel, XRayPairLevelMeta>
> = {
  high: {
    label: "Solapamiento alto",
    badgeVariant: "negative",
  },
  medium: {
    label: "Solapamiento medio",
    badgeVariant: "warning",
  },
  low: {
    label: "Solapamiento bajo",
    badgeVariant: "positive",
  },
};

export const XRAY_EXCLUSION_REASON_LABELS: Readonly<
  Record<XRayOverlapExclusionReason, string>
> = {
  no_xray_data: "sin desglose en Yahoo",
  no_snapshot: "sin snapshot X-Ray actualizado",
  zero_portfolio_value: "valor 0,00 € en cartera",
  not_linked_vehicle: "sin vehículo vinculado en cartera",
};

type HoldingBreakdownItem = z.infer<typeof XRayOverlapHoldingBreakdownSchema>;

function formatExcludedSummary(
  excluded: XRayOverlapResponseDto["excludedInstruments"],
): string {
  if (excluded.length === 0) {
    return "";
  }
  const shown = excluded.slice(0, 3).map((item) => {
    const reasonText = XRAY_EXCLUSION_REASON_LABELS[item.reason];
    return `«${item.instrumentName}» (${reasonText})`;
  });
  const remaining = excluded.length - shown.length;
  const suffix = remaining > 0 ? ` y ${remaining} más` : "";
  const verb = excluded.length === 1 ? "queda excluido" : "quedan excluidos";
  return `${shown.join(", ")}${suffix} ${verb} del cálculo. `;
}

export function buildCoverageBannerMessage(
  data: XRayOverlapResponseDto,
): string {
  const coverageText = formatBpsToPercent(data.coverageBps);
  const coveredCount = data.coveredInstruments.length;
  const totalCount = coveredCount + data.excludedInstruments.length;
  const entityPlural =
    data.mode === "portfolio_weighted" ? "vehículos" : "instrumentos";
  const prefix =
    data.mode === "portfolio_weighted"
      ? `Cobertura X-Ray: ${coverageText} de tu cartera (${coveredCount} de ${totalCount} ${entityPlural}). `
      : `Cobertura X-Ray: ${coverageText} en comparativa equitativa (${coveredCount} de ${totalCount} ${entityPlural}). `;

  const excludedPart = formatExcludedSummary(data.excludedInstruments);
  const lowerBoundNotice =
    "El solapamiento refleja el límite inferior basado en el Top 10 publicado por Yahoo.";

  return `${prefix}${excludedPart}${lowerBoundNotice}`;
}

export function buildCoverageStripHeader(
  data: XRayOverlapResponseDto,
): string {
  const coverageText = formatBpsToPercent(data.coverageBps);
  const coveredCount = data.coveredInstruments.length;
  const totalCount = coveredCount + data.excludedInstruments.length;
  const entityPlural =
    data.mode === "portfolio_weighted" ? "vehículos" : "instrumentos";
  const manualOrHybridCount = data.coveredInstruments.filter(
    (item) =>
      item.compositionOrigin === "manual" ||
      item.compositionOrigin === "hybrid",
  ).length;
  const manualSuffix =
    manualOrHybridCount > 0
      ? ` · ${manualOrHybridCount} con composición manual/híbrida`
      : "";
  const modeLabel =
    data.mode === "portfolio_weighted"
      ? "de tu cartera"
      : "en comparativa equitativa";

  return `Cobertura X-Ray: ${coverageText} ${modeLabel} (${coveredCount} de ${totalCount} ${entityPlural} cubiertos${manualSuffix}). Las posiciones manuales se respetan al actualizar desde Yahoo.`;
}

export function buildAggregatedSectorRows(
  aggregatedSectors: readonly XRaySectorWeight[],
): readonly AggregatedSectorRow[] {
  const sorted = [...aggregatedSectors].sort(
    (a, b) => b.weightBps - a.weightBps,
  );
  if (sorted.length <= MAX_PRIMARY_SECTOR_BARS) {
    return sorted.map((item) => ({
      key: item.sector,
      label: XRAY_SECTOR_LABELS[item.sector],
      weightBps: item.weightBps,
      isOther: false,
    }));
  }

  const primary = sorted.slice(0, MAX_PRIMARY_SECTOR_BARS).map((item) => ({
    key: item.sector,
    label: XRAY_SECTOR_LABELS[item.sector],
    weightBps: item.weightBps,
    isOther: false,
  }));
  const otherWeightBps = sorted
    .slice(MAX_PRIMARY_SECTOR_BARS)
    .reduce((acc, item) => acc + item.weightBps, 0);

  if (otherWeightBps <= 0) {
    return primary;
  }

  return [
    ...primary,
    {
      key: "other",
      label: "Otros",
      weightBps: otherWeightBps,
      isOther: true,
    },
  ];
}

export function resolveShortVehicleLabel(item: HoldingBreakdownItem): string {
  if (item.yahooTicker !== null && item.yahooTicker.trim().length > 0) {
    const trimmed = item.yahooTicker.trim().toUpperCase();
    const dotIndex = trimmed.indexOf(".");
    return dotIndex > 0 ? trimmed.slice(0, dotIndex) : trimmed;
  }
  return item.instrumentName;
}

export function getHoldingSourceTag(source: XRayHoldingSource): string | null {
  if (source === "manual") {
    return "(Manual)";
  }
  if (source === "manual_override") {
    return "(Editado)";
  }
  return null;
}

export function formatHoldingBreakdown(
  breakdown: readonly HoldingBreakdownItem[],
): string {
  return breakdown
    .map((item) => {
      const sourceTag = getHoldingSourceTag(item.source);
      const base = `${resolveShortVehicleLabel(item)} ${formatBpsToPercent(item.instrumentWeightBps)}`;
      return sourceTag !== null ? `${base} ${sourceTag}` : base;
    })
    .join(" · ");
}

export function buildRefreshBatchItems(
  candidates: readonly XRayOverlapCandidateOption[],
  selectedIds: readonly string[] | undefined,
): readonly XRayRefreshBatchItem[] {
  const hasSelection = selectedIds !== undefined && selectedIds.length > 0;
  const selectedSet = hasSelection ? new Set(selectedIds) : null;

  const filtered = candidates.filter((item) => {
    if (item.yahooTicker === null || item.yahooTicker.trim().length === 0) {
      return false;
    }
    if (selectedSet !== null) {
      return selectedSet.has(item.id);
    }
    return !item.isBenchmark;
  });

  return filtered.slice(0, MAX_XRAY_BATCH_REFRESH_ITEMS).map((item) => ({
    instrumentId: item.id,
    yahooTicker: item.yahooTicker?.trim() ?? "",
  }));
}
