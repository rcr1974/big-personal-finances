import { TrendingDown } from "lucide-react";
import type { StressTestCrisisReplayResultDto } from "@/shared/contracts/stress-test.contract";
import { ChartCard } from "@/ui/components/ChartCard";
import { Badge } from "@/ui/components/ui/badge";
import { CrisisComparisonBarSection } from "@/ui/features/stress-test/crisis/CrisisComparisonBarSection";
import {
  buildCrisisBucketsChartData,
  buildCrisisReferencesChartData,
  formatEpisodeWindow,
} from "@/ui/features/stress-test/crisis/crisis-replay.helpers";

export interface CrisisComparisonChartCardProps {
  readonly crisisReplay: StressTestCrisisReplayResultDto;
}

export function CrisisComparisonChartCard({
  crisisReplay,
}: CrisisComparisonChartCardProps) {
  const { activeEpisode } = crisisReplay;
  const referencesData = buildCrisisReferencesChartData(crisisReplay);
  const bucketsData = buildCrisisBucketsChartData(crisisReplay.buckets);

  const maxAbsBps = Math.max(
    ...referencesData.map((item) => item.absDrawdownBps),
    ...bucketsData.map((item) => item.absDrawdownBps),
    1000,
  );
  const domainMax = maxAbsBps + 300;
  const rateHitBucket = bucketsData.find((item) => item.badgeText !== undefined);

  return (
    <ChartCard
      title={`Comparativa del episodio — ${activeEpisode.name}`}
      subtitle={`Ventana ${formatEpisodeWindow(activeEpisode.peakMonth, activeEpisode.troughMonth)} (en EUR)`}
      heightClass="h-auto"
      isEmpty={bucketsData.length === 0 && referencesData.length === 0}
      emptyState={
        <p className="py-8 text-center text-[13px] text-ink-secondary">
          No hay datos de comparativa disponibles para este episodio.
        </p>
      }
    >
      <div className="space-y-5">
        <CrisisComparisonBarSection
          heading="Cartera vs. referencias"
          data={referencesData}
          domainMax={domainMax}
        />

        <div className="space-y-2 border-t border-border pt-4">
          {rateHitBucket !== undefined && (
            <div className="flex justify-end">
              <Badge variant="warning">
                {rateHitBucket.label}: {rateHitBucket.badgeText}
              </Badge>
            </div>
          )}
          <CrisisComparisonBarSection
            heading="Desglose por cubos patrimoniales"
            data={bucketsData}
            domainMax={domainMax}
          />
        </div>

        {activeEpisode.description !== null &&
          activeEpisode.description.trim().length > 0 && (
            <div className="flex items-start gap-2.5 rounded-control border border-border bg-surface-subtle/60 px-3.5 py-3 text-xs leading-relaxed text-ink-secondary">
              <TrendingDown
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                aria-hidden="true"
              />
              <p>{activeEpisode.description}</p>
            </div>
          )}
      </div>
    </ChartCard>
  );
}
