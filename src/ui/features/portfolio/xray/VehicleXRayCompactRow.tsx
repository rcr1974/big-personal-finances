import { Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { formatBpsToPercent } from "@/shared/formatters/percent";
import type { EditableHoldingField } from "@/ui/components/domain/historical/xray/editor/useXRayCompositionEditor";
import type { DraftHoldingRow } from "@/ui/components/domain/historical/xray/editor/xray-editor.types";
import { XRayOriginBadge } from "@/ui/components/domain/historical/xray/editor/XRayOriginBadge";
import { Input } from "@/ui/components/ui/input";

export interface VehicleXRayCompactRowProps {
  readonly row: DraftHoldingRow;
  readonly error?: string | undefined;
  readonly disabled: boolean;
  readonly onChangeField: (
    localId: string,
    field: EditableHoldingField,
    value: string,
  ) => void;
  readonly onRestoreYahoo: (localId: string) => void;
  readonly onRemove: (localId: string) => void;
}

export function VehicleXRayCompactRow({
  row,
  error,
  disabled,
  onChangeField,
  onRestoreYahoo,
  onRemove,
}: VehicleXRayCompactRowProps) {
  const [isEditing, setIsEditing] = useState(false);

  const canRestoreYahoo =
    row.source === "manual_override" && row.yahooWeightBps !== null;

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Enter") {
      event.preventDefault();
      setIsEditing(false);
    }
  }

  return (
    <div className="space-y-1 border-b border-border/70 py-2 last:border-b-0">
      {isEditing ? (
        <div className="grid grid-cols-[minmax(0,1.5fr)_72px_72px_28px] items-center gap-1.5">
          <Input
            aria-label={`Editar nombre de ${row.name}`}
            value={row.name}
            disabled={disabled}
            onKeyDown={handleKeyDown}
            onChange={(event) =>
              onChangeField(row.localId, "name", event.target.value)
            }
            className="h-8 text-[12px]"
          />
          <Input
            aria-label={`Editar ticker de ${row.name}`}
            value={row.symbol}
            disabled={disabled}
            onKeyDown={handleKeyDown}
            onChange={(event) =>
              onChangeField(row.localId, "symbol", event.target.value)
            }
            placeholder="Ticker"
            className="h-8 font-mono text-[11px] uppercase"
          />
          <Input
            aria-label={`Editar peso de ${row.name}`}
            value={row.weightText}
            disabled={disabled}
            onKeyDown={handleKeyDown}
            onChange={(event) =>
              onChangeField(row.localId, "weightText", event.target.value)
            }
            placeholder="0,00"
            className="h-8 text-right text-[12px] tabular-nums"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsEditing(false)}
            aria-label={`Confirmar edición de ${row.name}`}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-control text-positive transition-colors hover:bg-positive-soft"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className="truncate text-[13px] font-medium text-ink-primary">
              {row.name}
            </span>
            {row.symbol.length > 0 && (
              <span className="shrink-0 font-mono text-[11px] uppercase text-ink-muted">
                {row.symbol}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-[13px] font-semibold text-ink-primary tabular-nums">
              {row.weightText}%
            </span>
            <XRayOriginBadge source={row.source} />
            {canRestoreYahoo && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRestoreYahoo(row.localId)}
                aria-label={`Restaurar Yahoo (${formatBpsToPercent(row.yahooWeightBps)})`}
                title={`Restaurar Yahoo (${formatBpsToPercent(row.yahooWeightBps)})`}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-brand transition-colors hover:bg-brand-soft"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => setIsEditing(true)}
              aria-label={`Editar ${row.name}`}
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onRemove(row.localId)}
              aria-label={`Eliminar ${row.name}`}
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-surface-hover hover:text-negative"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {error !== undefined && (
        <p role="alert" className="text-[11px] text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
