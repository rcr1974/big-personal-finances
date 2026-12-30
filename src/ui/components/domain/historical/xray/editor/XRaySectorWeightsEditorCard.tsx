import type { XRaySector } from "@/shared/contracts/enums.contract";
import { formatBpsToPercent } from "@/shared/formatters/percent";
import { XRAY_SECTOR_LABELS } from "@/ui/components/domain/historical/xray/xray-formatters";
import { Badge } from "@/ui/components/ui/badge";
import { Input } from "@/ui/components/ui/input";
import { parseNonNegativeBps, XRAY_GICS_SECTORS } from "./xray-editor.helpers";
import type { DraftSectorWeights } from "./xray-editor.types";

export interface XRaySectorWeightsEditorCardProps {
  readonly sectors: DraftSectorWeights;
  readonly totalBps: number;
  readonly hasOverflow: boolean;
  readonly onChangeSector: (sector: XRaySector, value: string) => void;
  readonly onClearSectors: () => void;
}

export function XRaySectorWeightsEditorCard({
  sectors,
  totalBps,
  hasOverflow,
  onChangeSector,
  onClearSectors,
}: XRaySectorWeightsEditorCardProps) {
  return (
    <section className="space-y-3 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-ink-primary">
          Pesos por sector
        </h3>
        <div className="flex items-center gap-3">
          <Badge
            variant={
              hasOverflow ? "negative" : totalBps > 0 ? "positive" : "neutral"
            }
            className="tabular-nums"
          >
            Suma: {formatBpsToPercent(totalBps)}
          </Badge>
          <button
            type="button"
            onClick={onClearSectors}
            className="text-[12px] font-medium text-ink-secondary transition-colors hover:text-ink-primary cursor-pointer"
          >
            Limpiar sectores
          </button>
        </div>
      </div>

      <p className="text-[12px] leading-5 text-ink-secondary">
        Opcional. Permite que este vehículo aparezca en la gráfica de exposición
        sectorial agregada del Solapamiento X-Ray.
      </p>

      <div className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
        {XRAY_GICS_SECTORS.map((sector) => {
          const label = XRAY_SECTOR_LABELS[sector];
          const bps = parseNonNegativeBps(sectors[sector]) ?? 0;
          const barWidth = Math.min(100, Math.round(bps / 100));
          return (
            <div key={sector} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`xray-sector-${sector}`}
                  className="truncate text-[13px] text-ink-primary"
                >
                  {label}
                </label>
                <div className="relative w-24 shrink-0">
                  <Input
                    id={`xray-sector-${sector}`}
                    aria-label={`${label} (%)`}
                    value={sectors[sector]}
                    onChange={(event) =>
                      onChangeSector(sector, event.target.value)
                    }
                    placeholder="0,00"
                    className="h-8 pr-6 text-right text-[13px] tabular-nums"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">
                    %
                  </span>
                </div>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full rounded-full bg-action transition-all"
                  style={{ width: `${barWidth}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
