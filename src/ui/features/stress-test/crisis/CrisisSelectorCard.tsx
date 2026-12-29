import { Plus } from "lucide-react";
import type { StressTestEpisodeDto } from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

export interface CrisisSelectorCardProps {
  readonly episodes: readonly StressTestEpisodeDto[];
  readonly activeEpisodeId: string;
  readonly onSelectCrisis: (episodeId: string) => void;
  readonly onAddCustomCrisis: () => void;
}

function buildEpisodeMetaLine(episode: StressTestEpisodeDto): string {
  const msciText = `MSCI ${formatBpsToPercent(episode.msciWorldDrawdownBps, { decimals: 1 })}`;
  const bondDrawdown = episode.proxyDrawdownsBps.bond_eur_aggregate;
  const bondPart =
    bondDrawdown <= -500
      ? ` · RF ${formatBpsToPercent(bondDrawdown, { decimals: 1 })}`
      : "";
  return `${msciText}${bondPart} · Recup. ~${episode.recoveryMonths}m`;
}

export function CrisisSelectorCard({
  episodes,
  activeEpisodeId,
  onSelectCrisis,
  onAddCustomCrisis,
}: CrisisSelectorCardProps) {
  const countLabel =
    episodes.length === 1 ? "1 episodio" : `${episodes.length} episodios`;

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-[15px] font-semibold tracking-tight text-ink-primary">
            Episodio histórico a simular (en EUR)
          </h2>
          <Badge variant="neutral">{countLabel}</Badge>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onAddCustomCrisis}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Añadir episodio histórico
        </Button>
      </div>

      <div
        role="group"
        aria-label="Seleccionar episodio histórico"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5"
      >
        {episodes.map((episode) => {
          const isActive = episode.id === activeEpisodeId;
          return (
            <button
              key={episode.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectCrisis(episode.id)}
              className={cn(
                "flex cursor-pointer flex-col justify-between gap-2.5 rounded-control border p-3.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                isActive
                  ? "border-action bg-brand-soft/60 ring-1 ring-action/20"
                  : "border-border bg-surface-subtle/30 hover:border-border-strong hover:bg-surface-hover/50",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-semibold leading-snug text-ink-primary">
                  {episode.name}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="mt-1 h-2 w-2 shrink-0 rounded-full bg-action"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs leading-relaxed text-ink-secondary tabular-nums">
                  {buildEpisodeMetaLine(episode)}
                </p>
                {!episode.isSystem && (
                  <Badge variant="brand">Personalizado</Badge>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
