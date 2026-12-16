import type { ReactNode } from "react";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: EmptyStateAction;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-card border border-border bg-surface px-6 py-12 text-center shadow-card",
        className,
      )}
    >
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-card bg-surface-subtle text-ink-muted">
        {icon}
      </div>
      <h2 className="font-display text-base font-semibold text-ink-primary">
        {title}
      </h2>
      <p className="mt-1.5 max-w-md text-[13px] leading-5 text-ink-secondary">
        {description}
      </p>
      {action !== undefined && (
        <Button type="button" onClick={action.onClick} className="mt-5">
          {action.label}
        </Button>
      )}
    </div>
  );
}
