import type { ComponentProps } from "react";
import { cn } from "@/ui/lib/utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("animate-pulse rounded-sm bg-surface-subtle", className)}
      {...props}
    />
  );
}
