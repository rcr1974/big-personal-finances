import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/ui/lib/utils";

export interface RetirementAccordionCardProps {
  readonly title: string;
  readonly badge?: string | undefined;
  readonly subtitle?: string | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}

export function RetirementAccordionCard({
  title,
  badge,
  subtitle,
  headerAction,
  open,
  onToggle,
  children,
}: RetirementAccordionCardProps) {
  return (
    <section className="rounded-card border border-border bg-surface shadow-card">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left transition-opacity hover:opacity-85 cursor-pointer"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-semibold text-ink-primary">
                {title}
              </span>
              {badge !== undefined && (
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand tabular-nums">
                  {badge}
                </span>
              )}
            </div>
            {subtitle !== undefined && (
              <p className="text-xs text-ink-secondary tabular-nums">
                {subtitle}
              </p>
            )}
          </div>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150",
              open && "rotate-180",
            )}
          />
        </button>

        {headerAction !== undefined && (
          <div className="shrink-0">{headerAction}</div>
        )}
      </div>

      {open && (
        <div className="border-t border-border px-5 pb-5 pt-4">{children}</div>
      )}
    </section>
  );
}
