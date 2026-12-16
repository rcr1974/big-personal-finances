import { Skeleton } from "@/ui/components/ui/skeleton";
import { cn } from "@/ui/lib/utils";

export interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
  className,
}: TableSkeletonProps) {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando datos"
      className={cn(
        "overflow-hidden rounded-card border border-border bg-surface shadow-card",
        className,
      )}
    >
      <div className="border-b border-border bg-surface-subtle/50 px-6 py-3.5">
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }, (_, colIdx) => (
            <Skeleton key={`header-${colIdx}`} className="h-3 w-20" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-border px-6">
        {Array.from({ length: rows }, (_, rowIdx) => (
          <div
            key={`row-${rowIdx}`}
            className="grid items-center gap-4 py-4"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }, (_, colIdx) => (
              <Skeleton
                key={`cell-${rowIdx}-${colIdx}`}
                className={cn(
                  "h-4",
                  colIdx === 0 ? "w-4/5" : colIdx === columns - 1 ? "ml-auto w-24" : "w-3/5",
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
