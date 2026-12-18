import type { ComponentProps } from "react";
import { cn } from "@/ui/lib/utils";

export type TextareaProps = ComponentProps<"textarea">;

export function Textarea({ className, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(
        "flex min-h-[84px] w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus-visible:outline-none focus-visible:border-action focus-visible:ring-2 focus-visible:ring-action/20 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60 aria-[invalid=true]:border-negative aria-[invalid=true]:focus-visible:ring-negative/20",
        className,
      )}
      {...props}
    />
  );
}
