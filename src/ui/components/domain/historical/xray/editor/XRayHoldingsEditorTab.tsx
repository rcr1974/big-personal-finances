import { Plus } from "lucide-react";
import {
  type KnownXRayHoldingDto,
  MAX_XRAY_HOLDINGS,
} from "@/shared/contracts/xray.contract";
import type { ParsedXRayHoldingPasteItem } from "@/shared/formatters/xray-holdings-paste";
import { Button } from "@/ui/components/ui/button";
import type { EditableHoldingField } from "./useXRayCompositionEditor";
import type { DraftHoldingRow, XRayEditorMetrics } from "./xray-editor.types";
import { XRayHoldingEditorRow } from "./XRayHoldingEditorRow";
import { XRayHoldingsQuickPastePanel } from "./XRayHoldingsQuickPastePanel";
import { XRayHoldingsSummaryCard } from "./XRayHoldingsSummaryCard";

export interface XRayHoldingsEditorTabProps {
  readonly rows: readonly DraftHoldingRow[];
  readonly metrics: XRayEditorMetrics;
  readonly rowErrors: Readonly<Record<string, string>>;
  readonly knownHoldings: readonly KnownXRayHoldingDto[];
  readonly isQuickPasteOpen: boolean;
  readonly onToggleQuickPaste: () => void;
  readonly onApplyQuickPaste: (
    items: readonly ParsedXRayHoldingPasteItem[],
  ) => void;
  readonly onApplySingleAsset100: () => void;
  readonly onAddRow: () => void;
  readonly onChangeField: (
    localId: string,
    field: EditableHoldingField,
    value: string,
  ) => void;
  readonly onSelectKnown: (
    localId: string,
    holding: KnownXRayHoldingDto,
  ) => void;
  readonly onRestoreYahoo: (localId: string) => void;
  readonly onRemoveRow: (localId: string) => void;
}

export function XRayHoldingsEditorTab({
  rows,
  metrics,
  rowErrors,
  knownHoldings,
  isQuickPasteOpen,
  onToggleQuickPaste,
  onApplyQuickPaste,
  onApplySingleAsset100,
  onAddRow,
  onChangeField,
  onSelectKnown,
  onRestoreYahoo,
  onRemoveRow,
}: XRayHoldingsEditorTabProps) {
  const isAtLimit = rows.length >= MAX_XRAY_HOLDINGS;

  return (
    <div className="space-y-4">
      <XRayHoldingsSummaryCard
        metrics={metrics}
        onToggleQuickPaste={onToggleQuickPaste}
        onApplySingleAsset100={onApplySingleAsset100}
      />

      {isQuickPasteOpen && (
        <XRayHoldingsQuickPastePanel
          onApply={onApplyQuickPaste}
          onCancel={onToggleQuickPaste}
        />
      )}

      <div className="space-y-2.5">
        <div className="grid grid-cols-[minmax(0,1.7fr)_96px_96px_96px_28px] gap-2 px-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
          <span>Posición</span>
          <span>Ticker</span>
          <span className="text-right">Peso (%)</span>
          <span>Origen</span>
          <span />
        </div>

        {rows.length === 0 ? (
          <div className="rounded-card border border-dashed border-border px-4 py-6 text-center text-[13px] text-ink-secondary">
            Aún no hay posiciones registradas. Añade filas manualmente, usa el
            pegado rápido o marca «100% este valor».
          </div>
        ) : (
          <div className="space-y-2">
            {rows.map((row) => (
              <XRayHoldingEditorRow
                key={row.localId}
                row={row}
                error={rowErrors[row.localId]}
                knownHoldings={knownHoldings}
                onChangeField={onChangeField}
                onSelectKnown={onSelectKnown}
                onRestoreYahoo={onRestoreYahoo}
                onRemove={onRemoveRow}
              />
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isAtLimit}
          onClick={onAddRow}
          className="mt-1"
        >
          <Plus className="h-3.5 w-3.5" />
          {isAtLimit
            ? `Límite de ${MAX_XRAY_HOLDINGS} posiciones alcanzado`
            : "Añadir posición"}
        </Button>
      </div>
    </div>
  );
}
