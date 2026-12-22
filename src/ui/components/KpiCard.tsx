import type { ReactNode } from "react";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { cn } from "@/ui/lib/utils";

export type KpiCardTone = "default" | "positive" | "negative";

export interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string | undefined;
  badge?: ReactNode | undefined;
  tone?: KpiCardTone;
  isLoading?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<KpiCardTone, string> = {
  default: "text-ink-primary",
  positive: "text-positive-text",
  negative: "text-negative",
};

export function KpiCard({
  title,
  value,
  subtitle,
  badge,
  tone = "default",
  isLoading = false,
  className,
}: KpiCardProps) {
  return (
    <article
      className={cn(
        "rounded-card border border-border bg-surface p-5 shadow-card",
        className,
      )}
    >
      {isLoading ? (
        <div
          role="status"
          aria-label="Cargando indicador"
          className="space-y-3"
        >
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-3.5 w-28" />
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[13px] font-medium text-ink-secondary">
              {title}
            </p>
            {badge !== undefined && <div className="shrink-0">{badge}</div>}
          </div>

          <p
            className={cn(
              "font-display text-2xl font-bold tracking-tight tabular-nums",
              TONE_CLASSES[tone],
            )}
          >
            {value}
          </p>

          {subtitle !== undefined && (
            <p className="text-xs text-ink-muted tabular-nums">{subtitle}</p>
          )}
        </div>
      )}
    </article>
  );
}
