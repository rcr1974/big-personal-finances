import { AlertCircle, AlertTriangle, Info, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

export type InlineBannerVariant = "warning" | "error" | "info";

export interface InlineBannerProps {
  variant?: InlineBannerVariant;
  title?: string;
  message: string;
  onRetry?: () => void;
  action?: ReactNode;
  className?: string;
}

const VARIANT_STYLES: Record<
  InlineBannerVariant,
  { container: string; icon: string }
> = {
  warning: {
    container: "border-warning/30 bg-warning-soft text-warning-ink",
    icon: "text-warning",
  },
  error: {
    container: "border-negative/30 bg-negative-soft text-negative-ink",
    icon: "text-negative",
  },
  info: {
    container: "border-action/20 bg-action-soft/60 text-brand",
    icon: "text-action",
  },
};

export function InlineBanner({
  variant = "info",
  title,
  message,
  onRetry,
  action,
  className,
}: InlineBannerProps) {
  const styles = VARIANT_STYLES[variant];
  const Icon =
    variant === "error"
      ? AlertCircle
      : variant === "warning"
        ? AlertTriangle
        : Info;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-start justify-between gap-4 rounded-card border px-4 py-3 text-sm",
        styles.container,
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", styles.icon)} />
        <div className="space-y-0.5">
          {title !== undefined && <p className="font-semibold">{title}</p>}
          <p className="text-[13px] leading-5">{message}</p>
        </div>
      </div>
      {(onRetry !== undefined || action !== undefined) && (
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {onRetry !== undefined && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRetry}
              className="shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reintentar
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
