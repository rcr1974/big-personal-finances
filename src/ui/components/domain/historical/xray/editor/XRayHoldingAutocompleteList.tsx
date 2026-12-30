import type { KnownXRayHoldingDto } from "@/shared/contracts/xray.contract";

export interface XRayHoldingAutocompleteListProps {
  readonly suggestions: readonly KnownXRayHoldingDto[];
  readonly onSelect: (holding: KnownXRayHoldingDto) => void;
}

export function XRayHoldingAutocompleteList({
  suggestions,
  onSelect,
}: XRayHoldingAutocompleteListProps) {
  return (
    <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-card border border-border bg-surface shadow-overlay">
      <p className="border-b border-border bg-surface-subtle/60 px-3 py-1.5 text-[11px] font-medium text-ink-secondary">
        Coincidencias en tu cartera / Watchlist (para mejorar el solapamiento)
      </p>
      <ul className="max-h-48 overflow-y-auto py-1">
        {suggestions.map((item) => (
          <li key={`${item.symbol ?? ""}-${item.name}`}>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(item)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition-colors hover:bg-surface-hover"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium text-ink-primary">
                  {item.name}
                </span>
                {item.symbol !== null && (
                  <span className="shrink-0 rounded-sm bg-brand-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand">
                    {item.symbol}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
                En {item.instrumentsCount}{" "}
                {item.instrumentsCount === 1 ? "instrumento" : "instrumentos"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
