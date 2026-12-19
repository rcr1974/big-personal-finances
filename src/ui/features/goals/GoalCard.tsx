import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { GoalDto } from "@/shared/contracts/goals.contract";
import { formatCentsToEur, formatRatioToPercent } from "@/shared/formatters";
import { ProgressBarWithPace } from "@/ui/components/ProgressBarWithPace";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { GOAL_STATUS_CONFIG } from "@/ui/features/goals/utils";
import { cn } from "@/ui/lib/utils";

export interface GoalCardProps {
  goal: GoalDto;
  onEdit: (goal: GoalDto) => void;
  onDelete: (goal: GoalDto) => void;
}

function getRemainingSummary(goal: GoalDto): {
  text: string;
  toneClass: string;
} {
  if (goal.type === "spending_cap") {
    if (goal.status === "exceeded") {
      return {
        text: "Techo superado",
        toneClass: "font-medium text-negative",
      };
    }
    return {
      text: `Margen disponible: ${formatCentsToEur(goal.remainingCents)}`,
      toneClass: "text-ink-secondary",
    };
  }

  if (goal.status === "completed") {
    return {
      text: "Objetivo cubierto al 100%",
      toneClass: "font-medium text-positive-text",
    };
  }

  return {
    text: `Faltan: ${formatCentsToEur(goal.remainingCents)}`,
    toneClass: "text-ink-secondary",
  };
}

export function GoalCard({ goal, onEdit, onDelete }: GoalCardProps) {
  const statusConfig = GOAL_STATUS_CONFIG[goal.status];
  const remainingSummary = getRemainingSummary(goal);

  return (
    <article className="flex flex-col justify-between rounded-card border border-border bg-surface p-5 shadow-card transition-colors duration-150 hover:border-border-strong/80">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <h3 className="truncate font-sans text-[15px] font-semibold leading-snug text-ink-primary">
              {goal.name}
            </h3>
            {goal.scopeLabels.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {goal.scopeLabels.map((label, index) => (
                  <Badge
                    key={`${goal.id}-scope-${index}-${label}`}
                    variant="neutral"
                    className="font-normal text-ink-muted"
                  >
                    {label}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Badge variant={statusConfig.badgeVariant}>
              {statusConfig.label}
            </Badge>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Acciones de ${goal.name}`}
                  className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onEdit(goal)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => onDelete(goal)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
          <span className="font-display text-lg font-bold tracking-tight text-ink-primary tabular-nums">
            {formatCentsToEur(goal.currentCents)}
          </span>
          <span className="text-sm text-ink-secondary tabular-nums">
            / {formatCentsToEur(goal.targetCents)}
          </span>
          <span className="text-sm font-semibold text-ink-secondary tabular-nums">
            ({formatRatioToPercent(goal.progressRatio)})
          </span>
        </div>

        <div className="mt-2">
          <ProgressBarWithPace
            progressRatio={goal.progressRatio}
            expectedPaceRatio={goal.expectedPaceRatio}
            status={goal.status}
            ariaLabel={goal.name}
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs tabular-nums">
        <span className={cn("tabular-nums", remainingSummary.toneClass)}>
          {remainingSummary.text}
        </span>

        {goal.projectedYearEndCents !== null && (
          <span className="text-ink-muted tabular-nums">
            Proyección anual: {formatCentsToEur(goal.projectedYearEndCents)}
          </span>
        )}
      </div>
    </article>
  );
}
