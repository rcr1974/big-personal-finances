import type { GoalStatus } from "@/shared/contracts/enums.contract";
import type { GetAnnualGoalsResponseDto } from "@/shared/contracts/goals.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  GOAL_STATUS_LABELS,
} from "@/shared/formatters";
import { ProgressBarWithPace } from "@/ui/components/ProgressBarWithPace";
import { Badge, type BadgeProps } from "@/ui/components/ui/badge";

export interface PrintGoalsSectionProps {
  readonly goals: GetAnnualGoalsResponseDto;
}

const GOAL_BADGE_VARIANTS: Readonly<Record<GoalStatus, BadgeProps["variant"]>> =
  {
    completed: "positive",
    ahead: "positive",
    on_track: "brand",
    behind: "warning",
    warning: "warning",
    exceeded: "negative",
  };

export function PrintGoalsSection({ goals }: PrintGoalsSectionProps) {
  return (
    <section className="space-y-2.5 break-inside-avoid">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-ink-primary">
          Estado de objetivos anuales ({goals.year})
        </h2>
        {goals.summary.totalCount > 0 && (
          <p className="text-[11px] text-ink-secondary tabular-nums">
            {goals.summary.onTrackOrCompletedCount} de{" "}
            {goals.summary.totalCount} en ritmo o completados
          </p>
        )}
      </div>

      {goals.goals.length === 0 ? (
        <p className="rounded-control border border-border bg-surface p-3.5 text-xs text-ink-muted">
          No hay objetivos anuales configurados para {goals.year}.
        </p>
      ) : (
        <div className="divide-y divide-border/70 rounded-control border border-border bg-surface">
          {goals.goals.map((goal) => (
            <div
              key={goal.id}
              className="grid grid-cols-[minmax(0,1.4fr)_minmax(100px,1fr)_auto_auto_auto] items-center gap-3 px-4 py-2.5 text-xs"
            >
              <div className="truncate font-medium text-ink-primary">
                {goal.name}
              </div>
              <div>
                <ProgressBarWithPace
                  progressRatio={goal.progressRatio}
                  expectedPaceRatio={goal.expectedPaceRatio}
                  status={goal.status}
                  compact
                  ariaLabel={`Progreso de ${goal.name}`}
                />
              </div>
              <div className="whitespace-nowrap text-right text-ink-secondary tabular-nums">
                {formatCentsToEur(goal.currentCents)} /{" "}
                {formatCentsToEur(goal.targetCents)}
              </div>
              <div className="w-10 text-right font-semibold text-ink-primary tabular-nums">
                {formatRatioToPercent(goal.progressRatio, { decimals: 0 })}
              </div>
              <div className="flex justify-end">
                <Badge variant={GOAL_BADGE_VARIANTS[goal.status]}>
                  {GOAL_STATUS_LABELS[goal.status]}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
