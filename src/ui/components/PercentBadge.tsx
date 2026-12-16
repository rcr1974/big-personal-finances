import type { ReactNode } from "react";
import { Badge } from "@/ui/components/ui/badge";
import { cn } from "@/ui/lib/utils";

export type PercentBadgeVariant =
  | "positive"
  | "negative"
  | "warning"
  | "neutral";

export interface PercentBadgeProps {
  variant?: PercentBadgeVariant;
  children: ReactNode;
  className?: string;
}

export function PercentBadge({
  variant = "neutral",
  children,
  className,
}: PercentBadgeProps) {
  return (
    <Badge
      variant={variant}
      className={cn("tabular-nums whitespace-nowrap", className)}
    >
      {children}
    </Badge>
  );
}
