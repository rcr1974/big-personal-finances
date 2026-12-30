import { useMemo, useState } from "react";
import { formatBpsToPercent } from "@/shared/formatters/percent";
import {
  type ParsedXRayHoldingPasteItem,
  parseXRayHoldingsPaste,
} from "@/shared/formatters/xray-holdings-paste";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Textarea } from "@/ui/components/ui/textarea";

export interface XRayHoldingsQuickPastePanelProps {
  readonly onApply: (items: readonly ParsedXRayHoldingPasteItem[]) => void;
  readonly onCancel: () => void;
}

const QUICK_PASTE_PLACEHOLDER = [
  "ASML; ASML Holding N.V.; 1,15%",
  "NOVO-B.CO; Novo Nordisk A/S; 1,08%",
  "SAP.DE; SAP SE; 0,94%",
].join("\n");

export function XRayHoldingsQuickPastePanel({
  onApply,
  onCancel,
}: XRayHoldingsQuickPastePanelProps) {
  const [rawText, setRawText] = useState("");

  const parsed = useMemo(() => parseXRayHoldingsPaste(rawText), [rawText]);
  const validCount = parsed.items.length;

  function handleConfirm(): void {
    if (validCount === 0) {
      return;
    }
    onApply(parsed.items);
    setRawText("");
  }

  return (
    <div className="space-y-3 rounded-card border border-border bg-surface p-3.5">
      <p className="text-[12px] leading-5 text-ink-secondary">
        Pega líneas desde Morningstar o ficha del fondo (formato: Ticker;
        Nombre; Peso% o Nombre; Peso%)
      </p>

      <Textarea
        aria-label="Pegado rápido de posiciones"
        rows={4}
        value={rawText}
        onChange={(event) => setRawText(event.target.value)}
        placeholder={QUICK_PASTE_PLACEHOLDER}
        className="font-mono text-[12px] leading-5"
      />

      {parsed.errors.length > 0 && (
        <div className="space-y-1 rounded-control border border-warning/30 bg-warning-soft px-3 py-2 text-[12px] text-warning-ink">
          {parsed.errors.slice(0, 4).map((err) => (
            <p key={`${err.lineNumber}-${err.rawLine}`}>
              Línea {err.lineNumber}: {err.message}
            </p>
          ))}
          {parsed.errors.length > 4 && (
            <p className="font-medium">
              Y {parsed.errors.length - 4} líneas adicionales con error.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {validCount > 0 ? (
            <Badge variant="positive" className="tabular-nums">
              {validCount}{" "}
              {validCount === 1
                ? "posición válida detectada"
                : "posiciones válidas detectadas"}{" "}
              (+{formatBpsToPercent(parsed.totalWeightBps)})
            </Badge>
          ) : (
            <span className="text-[12px] text-ink-muted">
              Pega una o varias líneas para previsualizar.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={validCount === 0}
            onClick={handleConfirm}
          >
            Añadir como manuales
          </Button>
        </div>
      </div>
    </div>
  );
}
