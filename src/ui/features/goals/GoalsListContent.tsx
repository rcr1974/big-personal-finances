import { Target } from "lucide-react";
import type { GoalType } from "@/shared/contracts/enums.contract";
import type {
  GetAnnualGoalsResponseDto,
  GoalDto,
} from "@/shared/contracts/goals.contract";
import { formatRatioToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { GoalCard } from "@/ui/features/goals/GoalCard";
import { cn } from "@/ui/lib/utils";

function GoalsLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando objetivos anuales"
      className="space-y-6"
    >
      <div className="rounded-card border border-border bg-surface px-4 py-3 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-4 w-52" />
        </div>
      </div>

      <div className="space-y-3">
        <Skeleton className="h-5 w-64" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={`goal-skeleton-${index}`}
              className="space-y-4 rounded-card border border-border bg-surface p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-24" />
                </div>
                <Skeleton className="h-5 w-20" />
              </div>
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-2.5 w-full rounded-full" />
              <div className="flex items-center justify-between gap-4">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3.5 w-36" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export interface GroupedGoalSection {
  type: GoalType;
  title: string;
  goals: readonly GoalDto[];
}

export interface GoalsListContentProps {
  selectedYear: number;
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  data: GetAnnualGoalsResponseDto | undefined;
  groupedSections: readonly GroupedGoalSection[];
  onOpenCreate: () => void;
  onEditGoal: (goal: GoalDto) => void;
  onRequestDeleteGoal: (goal: GoalDto) => void;
}

export function GoalsListContent({
  selectedYear,
  isLoading,
  errorMessage,
  onRetry,
  data,
  groupedSections,
  onOpenCreate,
  onEditGoal,
  onRequestDeleteGoal,
}: GoalsListContentProps) {
  if (isLoading) {
    return <GoalsLoadingSkeleton />;
  }

  if (errorMessage !== null) {
    return (
      <InlineBanner
        variant="error"
        title="Error al cargar objetivos"
        message={errorMessage}
        onRetry={onRetry}
      />
    );
  }

  if (data === undefined || data.goals.length === 0) {
    return (
      <EmptyState
        icon={<Target className="h-5 w-5" />}
        title={`Aún no has definido objetivos para ${selectedYear}`}
        description="Define metas de ahorro, patrimonio o techos de gasto para medir tu ritmo real durante el año."
        action={{
          label: "+ Crear primer objetivo",
          onClick: onOpenCreate,
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 text-xs tabular-nums shadow-card">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="font-semibold tabular-nums text-ink-primary">
            {data.summary.totalCount}{" "}
            {data.summary.totalCount === 1 ? "objetivo" : "objetivos"}
          </span>
          <span className="tabular-nums text-positive-text">
            {data.summary.onTrackOrCompletedCount}{" "}
            {data.summary.onTrackOrCompletedCount === 1
              ? "en ritmo o completado"
              : "en ritmo o completados"}
          </span>
          <span
            className={cn(
              "tabular-nums",
              data.summary.attentionNeededCount > 0
                ? "font-medium text-warning-text"
                : "text-ink-muted",
            )}
          >
            {data.summary.attentionNeededCount}{" "}
            {data.summary.attentionNeededCount === 1
              ? "requiere atención"
              : "requieren atención"}
          </span>
        </div>

        {data.expectedPaceRatio > 0 && (
          <span className="tabular-nums text-ink-muted">
            La marca vertical señala el{" "}
            {formatRatioToPercent(data.expectedPaceRatio)} esperado
          </span>
        )}
      </div>

      {groupedSections.map((section) => (
        <div key={section.type} className="space-y-3">
          <h2 className="font-display text-base font-semibold tracking-tight text-ink-primary">
            {section.title}
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {section.goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                onEdit={onEditGoal}
                onDelete={onRequestDeleteGoal}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
