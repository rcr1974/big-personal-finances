import type { ComponentProps, ReactNode } from "react";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { cn } from "@/ui/lib/utils";

export interface DataTableCardProps {
  title?: string;
  subtitle?: string;
  badge?: ReactNode;
  headerRight?: ReactNode;
  footer?: ReactNode;
  isLoading?: boolean;
  skeletonRows?: number;
  skeletonColumns?: number;
  isEmpty?: boolean;
  emptyState?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function DataTableCard({
  title,
  subtitle,
  badge,
  headerRight,
  footer,
  isLoading = false,
  skeletonRows = 5,
  skeletonColumns = 5,
  isEmpty = false,
  emptyState,
  children,
  className,
}: DataTableCardProps) {
  if (isLoading) {
    return (
      <TableSkeleton
        rows={skeletonRows}
        columns={skeletonColumns}
        {...(className !== undefined ? { className } : {})}
      />
    );
  }

  if (isEmpty && emptyState !== undefined) {
    return <>{emptyState}</>;
  }

  const hasHeader =
    title !== undefined ||
    subtitle !== undefined ||
    badge !== undefined ||
    headerRight !== undefined;

  return (
    <section
      className={cn(
        "overflow-hidden rounded-card border border-border bg-surface shadow-card",
        className,
      )}
    >
      {hasHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2.5">
              {title !== undefined && (
                <h2 className="font-display text-[15px] font-semibold tracking-tight text-ink-primary">
                  {title}
                </h2>
              )}
              {badge}
            </div>
            {subtitle !== undefined && (
              <p className="text-[13px] text-ink-secondary">{subtitle}</p>
            )}
          </div>
          {headerRight !== undefined && (
            <div className="text-[13px] text-ink-muted">{headerRight}</div>
          )}
        </div>
      )}

      <div className="relative w-full overflow-x-auto">{children}</div>

      {footer !== undefined && (
        <div className="border-t border-border bg-surface-subtle/30 px-6 py-3.5">
          {footer}
        </div>
      )}
    </section>
  );
}

export function DataTable({ className, ...props }: ComponentProps<"table">) {
  return (
    <table
      className={cn("w-full border-collapse text-left text-sm", className)}
      {...props}
    />
  );
}

export function DataTableHeader({
  className,
  ...props
}: ComponentProps<"thead">) {
  return (
    <thead
      className={cn("border-b border-border bg-surface-subtle/40", className)}
      {...props}
    />
  );
}

export interface DataTableHeadProps extends ComponentProps<"th"> {
  align?: "left" | "right";
}

export function DataTableHead({
  align = "left",
  className,
  ...props
}: DataTableHeadProps) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
      {...props}
    />
  );
}

export function DataTableBody({
  className,
  ...props
}: ComponentProps<"tbody">) {
  return (
    <tbody
      className={cn("divide-y divide-border bg-surface", className)}
      {...props}
    />
  );
}

export function DataTableFooter({
  className,
  ...props
}: ComponentProps<"tfoot">) {
  return (
    <tfoot
      className={cn(
        "border-t border-border bg-surface-subtle/40 font-semibold text-ink-primary",
        className,
      )}
      {...props}
    />
  );
}

export interface DataTableRowProps extends ComponentProps<"tr"> {
  hoverable?: boolean;
}

export function DataTableRow({
  hoverable = true,
  className,
  ...props
}: DataTableRowProps) {
  return (
    <tr
      className={cn(
        hoverable && "transition-colors duration-150 hover:bg-surface-hover",
        className,
      )}
      {...props}
    />
  );
}

export interface DataTableCellProps extends ComponentProps<"td"> {
  align?: "left" | "right";
}

export function DataTableCell({
  align = "left",
  className,
  ...props
}: DataTableCellProps) {
  return (
    <td
      className={cn(
        "px-6 py-4 align-middle text-sm text-ink-primary",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
      {...props}
    />
  );
}
