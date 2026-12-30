import { ChevronDown, ChevronUp, Info, Pencil } from "lucide-react";
import { useState } from "react";
import type { XRayOverlapResponseDto } from "@/shared/contracts/xray.contract";
import {
  buildCoverageStripHeader,
  XRAY_EXCLUSION_REASON_LABELS,
} from "@/ui/components/domain/historical/xray/xray-overlap.helpers";
import { cn } from "@/ui/lib/utils";

const MAX_COLLAPSED_CHIPS = 8;

export interface OverlapEditTarget {
  readonly instrumentId: string;
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
}

export interface XRayOverlapCoverageStripProps {
  readonly data: XRayOverlapResponseDto;
  readonly onEditInstrument: (target: OverlapEditTarget) => void;
}

type CoveredItem = XRayOverlapResponseDto["coveredInstruments"][number];
type ExcludedItem = XRayOverlapResponseDto["excludedInstruments"][number];

type CoverageChipEntry =
  | { readonly kind: "covered"; readonly item: CoveredItem }
  | { readonly kind: "excluded"; readonly item: ExcludedItem };

function formatCoveredChipOrigin(item: CoveredItem): string {
  if (item.compositionOrigin === "hybrid") {
    return `Híbrido (${item.holdingsCount})`;
  }
  if (item.compositionOrigin === "manual") {
    return item.holdingsCount > 0 ? `Manual (${item.holdingsCount})` : "Manual";
  }
  return "Yahoo";
}

function CoveredInstrumentChip({
  item,
  onEdit,
}: {
  readonly item: CoveredItem;
  readonly onEdit: (target: OverlapEditTarget) => void;
}) {
  const originLabel = formatCoveredChipOrigin(item);
  const chipStyle =
    item.compositionOrigin === "hybrid"
      ? "border-brand/25 bg-brand-soft text-brand hover:border-brand/50"
      : item.compositionOrigin === "manual"
        ? "border-positive/25 bg-positive-soft text-positive-ink hover:border-positive/50"
        : "border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink-primary";

  return (
    <button
      type="button"
      onClick={() =>
        onEdit({
          instrumentId: item.instrumentId,
          instrumentName: item.instrumentName,
          yahooTicker: item.yahooTicker,
        })
      }
      title={
        item.hasWeightOverflow
          ? "Editar composición (la suma de pesos supera el 100,00%)"
          : `Editar composición de ${item.instrumentName}`
      }
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        chipStyle,
      )}
    >
      <span className="max-w-[190px] truncate">{item.instrumentName}</span>
      <span aria-hidden="true" className="opacity-50">
        ·
      </span>
      <span className="tabular-nums">{originLabel}</span>
      {item.hasWeightOverflow && (
        <span
          aria-label="Suma de pesos superior al 100%"
          className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-warning text-[10px] font-bold text-white"
        >
          !
        </span>
      )}
      <Pencil className="h-3 w-3 shrink-0 opacity-75" />
    </button>
  );
}

function ExcludedInstrumentChip({
  item,
  onEdit,
}: {
  readonly item: ExcludedItem;
  readonly onEdit: (target: OverlapEditTarget) => void;
}) {
  const reasonLabel = XRAY_EXCLUSION_REASON_LABELS[item.reason];
  const canAddComposition =
    item.reason === "no_snapshot" || item.reason === "no_xray_data";

  if (!canAddComposition) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/35 bg-warning-soft px-2.5 py-1 text-xs text-warning-ink">
        <span className="max-w-[190px] truncate font-medium">
          {item.instrumentName}
        </span>
        <span aria-hidden="true" className="opacity-50">
          ·
        </span>
        <span>{reasonLabel}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() =>
        onEdit({
          instrumentId: item.instrumentId,
          instrumentName: item.instrumentName,
          yahooTicker: item.yahooTicker,
        })
      }
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-warning/40 bg-warning-soft px-2.5 py-1 text-xs text-warning-ink transition-colors hover:border-warning"
    >
      <span className="max-w-[190px] truncate font-medium">
        {item.instrumentName}
      </span>
      <span aria-hidden="true" className="opacity-50">
        ·
      </span>
      <span>{reasonLabel}</span>
      <span className="font-semibold text-brand">+ Añadir composición</span>
    </button>
  );
}

export function XRayOverlapCoverageStrip({
  data,
  onEditInstrument,
}: XRayOverlapCoverageStripProps) {
  const [expanded, setExpanded] = useState(false);

  const allChips: readonly CoverageChipEntry[] = [
    ...data.coveredInstruments.map((item) => ({
      kind: "covered" as const,
      item,
    })),
    ...data.excludedInstruments.map((item) => ({
      kind: "excluded" as const,
      item,
    })),
  ];

  const hasOverflowChips = allChips.length > MAX_COLLAPSED_CHIPS;
  const visibleChips =
    expanded || !hasOverflowChips
      ? allChips
      : allChips.slice(0, MAX_COLLAPSED_CHIPS);
  const hiddenCount = allChips.length - MAX_COLLAPSED_CHIPS;

  return (
    <section
      role="status"
      className="space-y-2.5 rounded-card border border-warning/30 bg-warning-soft/50 px-4 py-3.5 shadow-card"
    >
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning-text" />
        <div className="space-y-0.5 text-[13px] leading-5 text-ink-primary">
          <p>{buildCoverageStripHeader(data)}</p>
          <p className="text-[11px] text-ink-secondary">
            El solapamiento refleja el límite inferior basado en el Top 10
            publicado por Yahoo y las posiciones manuales registradas.
          </p>
        </div>
      </div>

      {allChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pl-6">
          {visibleChips.map((entry) =>
            entry.kind === "covered" ? (
              <CoveredInstrumentChip
                key={`covered-${entry.item.instrumentId}`}
                item={entry.item}
                onEdit={onEditInstrument}
              />
            ) : (
              <ExcludedInstrumentChip
                key={`excluded-${entry.item.instrumentId}`}
                item={entry.item}
                onEdit={onEditInstrument}
              />
            ),
          )}

          {hasOverflowChips && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-brand transition-colors hover:bg-surface-hover"
            >
              {expanded ? (
                <>
                  <span>Mostrar menos</span>
                  <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <span>Ver todos (+{hiddenCount})</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
