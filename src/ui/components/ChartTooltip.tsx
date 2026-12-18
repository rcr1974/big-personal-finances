import { cn } from "@/ui/lib/utils";

export interface ChartTooltipItem {
  label: string;
  value: string;
  color?: string;
  valueClassName?: string;
}

export interface ChartTooltipProps {
  title: string;
  subtitle?: string;
  items: readonly ChartTooltipItem[];
  footer?: {
    label: string;
    value: string;
  };
  className?: string;
}

export function ChartTooltip({
  title,
  subtitle,
  items,
  footer,
  className,
}: ChartTooltipProps) {
  return (
    <div
      className={cn(
        "min-w-[196px] rounded-control border border-border bg-surface p-3 text-xs text-ink-primary shadow-md tabular-nums",
        className,
      )}
    >
      <div className="mb-2 border-b border-border pb-1.5">
        <p className="font-semibold text-ink-primary">{title}</p>
        {subtitle !== undefined && (
          <p className="text-[11px] text-ink-muted">{subtitle}</p>
        )}
      </div>

      <ul className="space-y-1.5">
        {items.map((item) => (
          <li
            key={item.label}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-2 text-ink-secondary">
              {item.color !== undefined && (
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
              )}
              <span>{item.label}</span>
            </span>
            <span
              className={cn(
                "font-semibold text-ink-primary tabular-nums",
                item.valueClassName,
              )}
            >
              {item.value}
            </span>
          </li>
        ))}
      </ul>

      {footer !== undefined && (
        <div className="mt-2 flex items-center justify-between gap-4 border-t border-border pt-2">
          <span className="text-ink-muted">{footer.label}</span>
          <span className="font-semibold text-ink-primary tabular-nums">
            {footer.value}
          </span>
        </div>
      )}
    </div>
  );
}
