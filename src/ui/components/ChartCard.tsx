import type { ReactNode } from "react";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { cn } from "@/ui/lib/utils";

export interface ChartCardProps {
  title: string;
  subtitle?: string;
  headerAction?: ReactNode;
  legend?: ReactNode;
  heightClass?: string;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyState?: ReactNode;
  error?: string | null;
  onRetry?: () => void;
  children: ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  subtitle,
  headerAction,
  legend,
  heightClass = "h-72",
  isLoading = false,
  isEmpty = false,
  emptyState,
  error = null,
  onRetry,
  children,
  className,
}: ChartCardProps) {
  return (
    <section
      className={cn(
        "rounded-card border border-border bg-surface p-6 shadow-card",
        className,
      )}
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            {title}
          </h2>
          {subtitle !== undefined && (
            <p className="text-[13px] text-ink-secondary">{subtitle}</p>
          )}
        </div>
        {headerAction !== undefined && (
          <div className="min-w-0 max-w-full">{headerAction}</div>
        )}
      </div>

      {isLoading ? (
        <div
          aria-label="Cargando gráfica"
          role="status"
          className={cn("flex flex-col justify-end gap-3", heightClass)}
        >
          <div className="flex flex-1 items-end gap-3 pt-4">
            <Skeleton className="h-[45%] flex-1" />
            <Skeleton className="h-[72%] flex-1" />
            <Skeleton className="h-[58%] flex-1" />
            <Skeleton className="h-[85%] flex-1" />
            <Skeleton className="h-[64%] flex-1" />
            <Skeleton className="h-[78%] flex-1" />
          </div>
          <div className="flex justify-between gap-2">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-12" />
          </div>
        </div>
      ) : error !== null && error.length > 0 ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar la gráfica"
          message={error}
          {...(onRetry !== undefined ? { onRetry } : {})}
        />
      ) : isEmpty && emptyState !== undefined ? (
        <div>{emptyState}</div>
      ) : (
        <>
          <div className={cn("w-full", heightClass)}>{children}</div>
          {legend !== undefined && (
            <div className="mt-4 flex flex-wrap items-center justify-end gap-4 border-t border-border pt-3 text-xs text-ink-secondary">
              {legend}
            </div>
          )}
        </>
      )}
    </section>
  );
}
