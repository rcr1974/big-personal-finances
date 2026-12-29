import type { StressTestProxyKey } from "@/shared/contracts/enums.contract";
import type { StressTestProxyDefinitionDto } from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { Badge } from "@/ui/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { PROXY_PREVIEW_EPISODES } from "@/ui/features/stress-test/modals/stress-test-modals.helpers";
import { cn } from "@/ui/lib/utils";

export interface AssumptionProxyPreviewCardProps {
  readonly proxyKey: StressTestProxyKey;
  readonly proxyCatalog: readonly StressTestProxyDefinitionDto[];
  readonly selectedProxy: StressTestProxyDefinitionDto | null;
  readonly error?: string | undefined;
  readonly isDimmed?: boolean;
  readonly onProxyChange: (proxyKey: StressTestProxyKey) => void;
}

export function AssumptionProxyPreviewCard({
  proxyKey,
  proxyCatalog,
  selectedProxy,
  error,
  isDimmed = false,
  onProxyChange,
}: AssumptionProxyPreviewCardProps) {
  return (
    <div className={cn("space-y-3", isDimmed && "opacity-75")}>
      <div className="space-y-1.5">
        <label
          htmlFor="stress-assumption-proxy-select"
          className="text-[13px] font-semibold text-ink-primary"
        >
          Proxy de categoría
        </label>
        <Select
          value={proxyKey}
          onValueChange={(value) => onProxyChange(value as StressTestProxyKey)}
        >
          <SelectTrigger
            id="stress-assumption-proxy-select"
            aria-label="Proxy de categoría"
            aria-invalid={error !== undefined ? "true" : undefined}
          >
            <SelectValue placeholder="Selecciona una categoría de proxy" />
          </SelectTrigger>
          <SelectContent>
            {proxyCatalog.map((proxy) => (
              <SelectItem key={proxy.proxyKey} value={proxy.proxyKey}>
                {proxy.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[11px] leading-relaxed text-ink-muted">
          Categorías disponibles: RV global EUR, RF agregada EUR, Monetario EUR,
          Mixto 60/40 EUR, Oro EUR y Alternativos/Ilíquidos.
        </p>
        {error !== undefined && (
          <p role="alert" className="text-xs text-negative">
            {error}
          </p>
        )}
      </div>

      {selectedProxy !== null && (
        <div className="space-y-3 rounded-control border border-border bg-surface-subtle/35 p-3.5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-ink-primary">
              Comportamiento de referencia de este proxy en EUR
            </p>
            <Badge variant="brand" className="tabular-nums">
              {formatBpsToPercent(selectedProxy.defaultDownsideCaptureBps, {
                decimals: 0,
              })}{" "}
              Downside Capture
            </Badge>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {PROXY_PREVIEW_EPISODES.map((episode) => {
              const drawdownBps =
                selectedProxy.episodeDrawdownsBps[episode.id] ?? 0;
              const toneClass =
                drawdownBps < 0
                  ? "text-negative"
                  : drawdownBps > 0
                    ? "text-positive-ink"
                    : "text-ink-secondary";
              return (
                <div
                  key={episode.id}
                  className="rounded-control border border-border bg-surface px-2 py-2 text-center tabular-nums"
                >
                  <p className="text-[11px] text-ink-muted">{episode.label}</p>
                  <p className={cn("mt-0.5 text-xs font-semibold", toneClass)}>
                    {formatBpsToPercent(drawdownBps, {
                      decimals: 1,
                      showSign: true,
                    })}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
