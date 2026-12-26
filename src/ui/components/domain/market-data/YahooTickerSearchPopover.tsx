import { Search } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { useYahooTickerSearch } from "@/ui/components/domain/market-data/useYahooTickerSearch";
import { YahooCandidateRow } from "@/ui/components/domain/market-data/YahooCandidateRow";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { cn } from "@/ui/lib/utils";

interface YahooTickerSearchPanelProps {
  readonly isin?: string | null | undefined;
  readonly name?: string | null | undefined;
  readonly onSelectTicker: (symbol: string) => void;
  readonly onClose: () => void;
}

function YahooSearchLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Buscando símbolos en Yahoo Finance"
      className="divide-y divide-border"
    >
      {[0, 1, 2].map((index) => (
        <div
          key={`yahoo-search-skeleton-${index}`}
          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
        >
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-3.5 w-10" />
            </div>
            <Skeleton className="h-3 w-4/5" />
          </div>
          <Skeleton className="h-6 w-12" />
        </div>
      ))}
    </div>
  );
}

function YahooTickerSearchPanel({
  isin,
  name,
  onSelectTicker,
  onClose,
}: YahooTickerSearchPanelProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const search = useYahooTickerSearch({ isin, name, onSelectTicker, onClose });

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      void search.handleSubmitSearch();
    }
  }

  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div className="space-y-2 border-b border-border bg-surface-subtle/40 p-3">
        <div className="flex items-center gap-2">
          <Input
            id={inputId}
            type="text"
            value={search.query}
            onChange={(event) => search.handleQueryChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="ISIN o nombre (ej. IE00BK5BQT80)"
            aria-label="Buscar ticker en Yahoo Finance"
            aria-invalid={search.validationError !== null ? "true" : undefined}
            aria-describedby={
              search.validationError !== null ? errorId : undefined
            }
            disabled={search.isPending}
            className="h-8 flex-1 bg-surface font-mono text-xs"
          />
          <Button
            type="button"
            size="sm"
            disabled={search.isPending}
            onClick={() => {
              void search.handleSubmitSearch();
            }}
            className="h-8 shrink-0 bg-action px-3 text-xs text-white hover:bg-brand"
          >
            {search.isPending ? "Buscando..." : "Buscar"}
          </Button>
        </div>

        <p className="text-[11px] text-ink-muted">
          Priorizando cotizaciones en EUR y bolsas europeas
        </p>

        {search.validationError !== null && (
          <p id={errorId} role="alert" className="text-xs text-negative">
            {search.validationError}
          </p>
        )}
      </div>

      {search.isPending ? (
        <YahooSearchLoadingSkeleton />
      ) : search.apiError !== null ? (
        <div className="p-3">
          <InlineBanner
            variant="error"
            message={search.apiError}
            onRetry={() => {
              void search.handleSubmitSearch();
            }}
          />
        </div>
      ) : search.result !== null ? (
        search.result.candidates.length === 0 ? (
          <div className="px-3.5 py-4 text-center text-xs text-ink-secondary">
            No se encontraron símbolos en Yahoo Finance para «
            {search.result.query}». Prueba con el ISIN completo o un nombre más
            breve.
          </div>
        ) : (
          <div>
            {!search.result.currencyEnriched && (
              <div className="border-b border-border bg-warning-soft/60 px-3.5 py-1.5 text-[11px] text-warning-ink">
                Divisa no verificada temporalmente; ordenando por bolsa europea.
              </div>
            )}
            <ul className="max-h-60 divide-y divide-border overflow-y-auto">
              {search.result.candidates.map((candidate) => (
                <YahooCandidateRow
                  key={candidate.symbol}
                  candidate={candidate}
                  onSelect={search.handleSelectCandidate}
                />
              ))}
            </ul>
          </div>
        )
      ) : (
        <div className="px-3.5 py-3 text-xs text-ink-muted">
          Pulsa «Buscar» o Enter para consultar candidatos en Yahoo Finance.
        </div>
      )}

      <div className="border-t border-border bg-surface-subtle/40 px-3.5 py-2 text-[11px] text-ink-muted">
        Fuente: Yahoo Finance · Selecciona un ticker para rellenar el campo
      </div>
    </div>
  );
}

export interface YahooTickerSearchPopoverProps {
  readonly isin?: string | null | undefined;
  readonly name?: string | null | undefined;
  readonly onSelectTicker: (symbol: string) => void;
  readonly disabled?: boolean | undefined;
  readonly panelMode?: "inline" | "popover" | undefined;
  readonly triggerLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly children?: ReactNode | undefined;
}

export function YahooTickerSearchPopover({
  isin,
  name,
  onSelectTicker,
  disabled = false,
  panelMode = "inline",
  triggerLabel = "Buscar en Yahoo",
  className,
  children,
}: YahooTickerSearchPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);

  const triggerButton = (
    <Button
      type="button"
      variant="secondary"
      disabled={disabled}
      aria-expanded={isOpen}
      onClick={
        panelMode === "inline" ? () => setIsOpen((prev) => !prev) : undefined
      }
      className={cn(
        "shrink-0 border-action/30 text-action hover:bg-action-soft/40 hover:text-brand",
        isOpen && "bg-action-soft/50 text-brand",
      )}
    >
      <Search className="h-3.5 w-3.5" />
      <span>{triggerLabel}</span>
    </Button>
  );

  if (panelMode === "popover") {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        {children !== undefined && (
          <div className="min-w-0 flex-1">{children}</div>
        )}
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-[460px] max-w-[calc(100vw-2rem)] border-0 bg-transparent p-0 shadow-none"
          >
            {isOpen && (
              <YahooTickerSearchPanel
                isin={isin}
                name={name}
                onSelectTicker={onSelectTicker}
                onClose={() => setIsOpen(false)}
              />
            )}
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="flex items-center gap-2">
        {children !== undefined && (
          <div className="min-w-0 flex-1">{children}</div>
        )}
        {triggerButton}
      </div>
      {isOpen && (
        <YahooTickerSearchPanel
          isin={isin}
          name={name}
          onSelectTicker={onSelectTicker}
          onClose={() => setIsOpen(false)}
        />
      )}
    </div>
  );
}
