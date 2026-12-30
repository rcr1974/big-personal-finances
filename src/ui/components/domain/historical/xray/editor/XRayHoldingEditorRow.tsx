import { RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { KnownXRayHoldingDto } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters/percent";
import { Input } from "@/ui/components/ui/input";
import type { EditableHoldingField } from "./useXRayCompositionEditor";
import { filterKnownHoldingsSuggestions } from "./xray-editor.helpers";
import type { DraftHoldingRow } from "./xray-editor.types";
import { XRayHoldingAutocompleteList } from "./XRayHoldingAutocompleteList";
import { XRayOriginBadge } from "./XRayOriginBadge";

export interface XRayHoldingEditorRowProps {
  readonly row: DraftHoldingRow;
  readonly error?: string | undefined;
  readonly knownHoldings: readonly KnownXRayHoldingDto[];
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
  readonly onRemove: (localId: string) => void;
}

export function XRayHoldingEditorRow({
  row,
  error,
  knownHoldings,
  onChangeField,
  onSelectKnown,
  onRestoreYahoo,
  onRemove,
}: XRayHoldingEditorRowProps) {
  const [isNameFocused, setIsNameFocused] = useState(false);

  const suggestions = useMemo(
    () => filterKnownHoldingsSuggestions(knownHoldings, row.name),
    [knownHoldings, row.name],
  );
  const canRestoreYahoo =
    row.source === "manual_override" && row.yahooWeightBps !== null;

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[minmax(0,1.7fr)_96px_96px_96px_28px] items-center gap-2">
        <div className="relative">
          <Input
            aria-label="Nombre de la posición"
            aria-invalid={error !== undefined}
            value={row.name}
            onFocus={() => setIsNameFocused(true)}
            onBlur={() => setIsNameFocused(false)}
            onChange={(event) =>
              onChangeField(row.localId, "name", event.target.value)
            }
            placeholder="Nombre o buscar conocida..."
            className="h-9 text-[13px]"
          />
          {isNameFocused && suggestions.length > 0 && (
            <XRayHoldingAutocompleteList
              suggestions={suggestions}
              onSelect={(item) => {
                onSelectKnown(row.localId, item);
                setIsNameFocused(false);
              }}
            />
          )}
        </div>

        <Input
          aria-label="Ticker de la posición"
          value={row.symbol}
          onChange={(event) =>
            onChangeField(row.localId, "symbol", event.target.value)
          }
          placeholder="Ticker"
          className="h-9 font-mono text-[12px] uppercase"
        />

        <div className="relative">
          <Input
            aria-label="Peso porcentual"
            aria-invalid={error !== undefined}
            value={row.weightText}
            onChange={(event) =>
              onChangeField(row.localId, "weightText", event.target.value)
            }
            placeholder="0,00"
            className="h-9 pr-6 text-right text-[13px] tabular-nums"
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">
            %
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <XRayOriginBadge source={row.source} />
          {canRestoreYahoo && (
            <button
              type="button"
              onClick={() => onRestoreYahoo(row.localId)}
              aria-label={`Restaurar Yahoo (${formatBpsToPercent(row.yahooWeightBps)})`}
              title={`Restaurar Yahoo (${formatBpsToPercent(row.yahooWeightBps)})`}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-brand transition-colors hover:bg-brand-soft cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onRemove(row.localId)}
          aria-label={`Eliminar ${row.name || "posición"}`}
          className="inline-flex h-7 w-7 items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-surface-hover hover:text-negative cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {error !== undefined && (
        <p className="text-[12px] text-negative">{error}</p>
      )}
    </div>
  );
}
