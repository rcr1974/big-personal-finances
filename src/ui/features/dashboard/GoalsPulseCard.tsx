import { ArrowRight, Target } from "lucide-react";
import { Link } from "react-router-dom";
import type { GetDashboardSnapshotResponseDto } from "@/shared/contracts/dashboard.contract";
import { formatCentsToEur, formatRatioToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { ProgressBarWithPace } from "@/ui/components/ProgressBarWithPace";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { GOAL_STATUS_CONFIG } from "@/ui/features/dashboard/utils";

export interface GoalsPulseCardProps {
  goalsPulse: GetDashboardSnapshotResponseDto["goalsPulse"] | undefined;
  isLoading: boolean;
}

export function GoalsPulseCard({ goalsPulse, isLoading }: GoalsPulseCardProps) {
  const year = goalsPulse?.year ?? new Date().getFullYear();
  const totalGoalsCount = goalsPulse?.totalGoalsCount ?? 0;
  const topGoals = goalsPulse?.topGoals ?? [];

  return (
    <section className="flex flex-col rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            Pulso de objetivos
          </h2>
          <p className="text-[13px] text-ink-secondary">
            Seguimiento prioritario de tus metas de {year}
          </p>
        </div>

        <Link
          to="/goals"
          className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-action transition-colors hover:text-brand"
        >
          <span>
            {totalGoalsCount > 0 ? `Ver todos (${totalGoalsCount})` : "Ver todos"}
          </span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-label="Cargando pulso de objetivos"
          className="space-y-4"
        >
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="space-y-2 rounded-control border border-border/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-5 w-20" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3.5 w-12" />
              </div>
            </div>
          ))}
        </div>
      ) : topGoals.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center">
          <EmptyState
            icon={<Target className="h-5 w-5" />}
            title={`Sin objetivos definidos para ${year}`}
            description="Crea objetivos anuales de ahorro, patrimonio o techo de gasto para ver su pulso desde aquí."
            className="w-full border-0 py-8 shadow-none"
          />
          <Button variant="secondary" size="sm" asChild className="-mt-4 mb-2">
            <Link to="/goals">Definir objetivos</Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-3.5">
          {topGoals.map((goal) => {
            const statusConfig = GOAL_STATUS_CONFIG[goal.status];
            return (
              <li
                key={goal.id}
                className="rounded-control border border-border/80 bg-canvas/40 p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="truncate text-sm font-semibold text-ink-primary">
                    {goal.name}
                  </p>
                  <Badge
                    variant={statusConfig.badgeVariant}
                    className="shrink-0"
                  >
                    {statusConfig.label}
                  </Badge>
                </div>

                <div className="mt-2">
                  <ProgressBarWithPace
                    progressRatio={goal.progressRatio}
                    expectedPaceRatio={goal.expectedPaceRatio}
                    status={goal.status}
                    compact={true}
                    ariaLabel={goal.name}
                  />
                </div>

                <div className="mt-1.5 flex items-baseline justify-between gap-3 text-xs tabular-nums">
                  <span className="text-ink-secondary tabular-nums">
                    <span className="font-semibold text-ink-primary tabular-nums">
                      {formatCentsToEur(goal.currentCents)}
                    </span>{" "}
                    / {formatCentsToEur(goal.targetCents)}
                  </span>
                  <span className="font-semibold text-ink-secondary tabular-nums">
                    {formatRatioToPercent(goal.progressRatio)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
