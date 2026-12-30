import { ChevronDown, RefreshCw, RotateCcw } from "lucide-react";
import type {
  MarketDataScope,
  XRayOverlapMode,
} from "@/shared/contracts/enums.contract";
import type { XRayOverlapResponseDto } from "@/shared/contracts/xray.contract";
import type { XRayOverlapCandidateOption } from "@/ui/components/domain/historical/xray/xray-overlap.helpers";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { cn } from "@/ui/lib/utils";

export interface XRayOverlapToolbarProps {
  readonly scope: MarketDataScope;
  readonly mode: XRayOverlapMode;
  readonly onChangeMode: (mode: XRayOverlapMode) => void;
  readonly instruments: readonly XRayOverlapCandidateOption[];
  readonly selectedSet: ReadonlySet<string>;
  readonly isSelectionCustomized: boolean;
  readonly data: XRayOverlapResponseDto | undefined;
  readonly refreshableCount: number;
  readonly isRefreshing: boolean;
  readonly onToggleInstrument: (instrumentId: string) => void;
  readonly onRestoreSelection: () => void;
  readonly onRefreshBatch: () => void;
}

function ModeSelectorControl({
  scope,
  mode,
  onChangeMode,
}: {
  readonly scope: MarketDataScope;
  readonly mode: XRayOverlapMode;
  readonly onChangeMode: (mode: XRayOverlapMode) => void;
}) {
  if (scope === "watchlist") {
    return (
      <span className="inline-flex items-center rounded-control border border-border bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink-secondary">
        Comparativa equitativa
      </span>
    );
  }

  return (
    <div
      role="group"
      aria-label="Modo de ponderación X-Ray"
      className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
    >
      <button
        type="button"
        aria-pressed={mode === "portfolio_weighted"}
        onClick={() => onChangeMode("portfolio_weighted")}
        className={cn(
          "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors",
          mode === "portfolio_weighted"
            ? "bg-surface font-semibold text-ink-primary shadow-card"
            : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        Ponderado por Cartera
      </button>
      <button
        type="button"
        aria-pressed={mode === "equal"}
        onClick={() => onChangeMode("equal")}
        className={cn(
          "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors",
          mode === "equal"
            ? "bg-surface font-semibold text-ink-primary shadow-card"
            : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        Comparativa equitativa
      </button>
    </div>
  );
}

export function XRayOverlapToolbar({
  scope,
  mode,
  onChangeMode,
  instruments,
  selectedSet,
  isSelectionCustomized,
  data,
  refreshableCount,
  isRefreshing,
  onToggleInstrument,
  onRestoreSelection,
  onRefreshBatch,
}: XRayOverlapToolbarProps) {
  const coveredSet = new Set(
    (data?.coveredInstruments ?? []).map((item) => item.instrumentId),
  );
  const coveredCount = data?.coveredInstruments.length ?? 0;
  const totalEvaluated =
    data !== undefined
      ? data.coveredInstruments.length + data.excludedInstruments.length
      : selectedSet.size;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-card">
      <ModeSelectorControl
        scope={scope}
        mode={mode}
        onChangeMode={onChangeMode}
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 gap-1.5 px-3 text-xs font-medium tabular-nums"
            >
              <span>
                Instrumentos con X-Ray ({coveredCount} de {totalEvaluated})
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-3">
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2 border-b border-border pb-2">
                <div>
                  <p className="text-xs font-semibold text-ink-primary">
                    Instrumentos en solapamiento ({selectedSet.size})
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Selecciona los instrumentos a evaluar en el análisis X-Ray.
                  </p>
                </div>
                {isSelectionCustomized && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onRestoreSelection}
                    className="h-6 px-2 text-[11px] text-brand"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restaurar
                  </Button>
                )}
              </div>

              <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                {instruments.map((instrument) => {
                  const checked = selectedSet.has(instrument.id);
                  const hasXRay = coveredSet.has(instrument.id);
                  return (
                    <label
                      key={instrument.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-xs transition-colors hover:bg-surface-hover"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleInstrument(instrument.id)}
                        className="h-3.5 w-3.5 rounded border-border accent-brand"
                      />
                      <span className="flex-1 truncate text-ink-primary">
                        {instrument.name}
                      </span>
                      {instrument.isBenchmark && (
                        <Badge variant="neutral" className="text-[10px]">
                          BM
                        </Badge>
                      )}
                      {hasXRay && (
                        <Badge variant="positive" className="text-[10px]">
                          X-Ray
                        </Badge>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={refreshableCount === 0 || isRefreshing}
          onClick={onRefreshBatch}
          title={
            refreshableCount === 0
              ? "Asocia un ticker Yahoo Finance a tus instrumentos para actualizar X-Ray."
              : undefined
          }
          className="h-8 gap-1.5 px-3 text-xs font-medium"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
          />
          {isRefreshing ? (
            "Actualizando X-Ray..."
          ) : (
            <span className="inline-flex items-center gap-1">
              <span>Actualizar X-Ray (Yahoo)</span>
              <span className="hidden text-[11px] font-normal text-ink-muted sm:inline">
                (conserva manuales)
              </span>
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}
