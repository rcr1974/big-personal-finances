import type { YahooSearchQuoteType } from "@/shared/contracts/enums.contract";
import type { YahooSymbolCandidateDto } from "@/shared/contracts/market-data.contract";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";

const QUOTE_TYPE_LABELS: Readonly<Record<YahooSearchQuoteType, string>> = {
  ETF: "ETF",
  MUTUALFUND: "Fondo",
  EQUITY: "Acción",
  INDEX: "Índice",
};

export interface YahooCandidateRowProps {
  readonly candidate: YahooSymbolCandidateDto;
  readonly onSelect: (symbol: string) => void;
}

export function YahooCandidateRow({
  candidate,
  onSelect,
}: YahooCandidateRowProps) {
  const exchangeLabel = candidate.exchangeDisplay ?? candidate.exchange;
  const subtitle =
    exchangeLabel !== null && exchangeLabel.trim().length > 0
      ? `${candidate.name} · ${exchangeLabel}`
      : candidate.name;

  return (
    <li className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-surface-hover/70">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[13px] font-semibold text-ink-primary">
            {candidate.symbol}
          </span>
          {candidate.currency !== null &&
            candidate.currency.trim().length > 0 && (
              <Badge
                variant={candidate.isEur ? "positive" : "warning"}
                className="px-1.5 py-0 text-[10px]"
              >
                {candidate.currency}
              </Badge>
            )}
          <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
            {QUOTE_TYPE_LABELS[candidate.quoteType]}
          </Badge>
        </div>
        <p className="truncate text-xs text-ink-secondary" title={subtitle}>
          {subtitle}
        </p>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onSelect(candidate.symbol)}
        className="h-7 shrink-0 px-2.5 text-xs font-medium text-action hover:bg-action-soft/50 hover:text-brand"
      >
        Usar
      </Button>
    </li>
  );
}
