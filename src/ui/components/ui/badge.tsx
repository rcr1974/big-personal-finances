import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/ui/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold tracking-[0.02em] transition-colors",
  {
    variants: {
      variant: {
        neutral: "bg-surface-subtle text-ink-secondary",
        brand: "bg-brand-soft text-brand",
        positive: "bg-positive-soft text-positive-ink",
        negative: "bg-negative-soft text-negative-ink",
        warning: "bg-warning-soft text-warning-ink",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, className }))} {...props} />
  );
}
