import { RefreshCw } from "lucide-react";
import type { XRayCoverageStatus } from "@/shared/contracts/enums.contract";
import { MAX_XRAY_HOLDINGS } from "@/shared/contracts/xray.contract";
import { XRAY_COVERAGE_META } from "@/ui/components/domain/historical/xray/xray-formatters";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";
import type { XRayEditorTab } from "./xray-editor.types";

export interface XRayEditorDrawerHeaderProps {
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
  readonly coverageStatus: XRayCoverageStatus;
  readonly holdingsCount: number;
  readonly activeTab: XRayEditorTab;
  readonly isBusy: boolean;
  readonly isMergingYahoo: boolean;
  readonly errorMessage: string | null;
  readonly hasHoldingsOverflow: boolean;
  readonly onMergeFromYahoo: () => void;
  readonly onSelectTab: (tab: XRayEditorTab) => void;
}

export function XRayEditorDrawerHeader({
  instrumentName,
  yahooTicker,
  coverageStatus,
  holdingsCount,
  activeTab,
  isBusy,
  isMergingYahoo,
  errorMessage,
  hasHoldingsOverflow,
  onMergeFromYahoo,
  onSelectTab,
}: XRayEditorDrawerHeaderProps) {
  const coverageMeta = XRAY_COVERAGE_META[coverageStatus];
  const hasTicker = yahooTicker !== null && yahooTicker.trim().length > 0;

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-secondary">
          <span className="font-medium text-ink-primary">{instrumentName}</span>
          <span>·</span>
          <span>
            {hasTicker
              ? `Yahoo: ${yahooTicker}`
              : "Sin desglose publicado en Yahoo"}
          </span>
          <Badge variant={coverageMeta.badgeVariant}>
            {coverageMeta.label}
          </Badge>
        </div>

        {hasTicker && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={onMergeFromYahoo}
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isMergingYahoo && "animate-spin")}
            />
            {isMergingYahoo
              ? "Fusionando desde Yahoo..."
              : "Fusionar desde Yahoo"}
          </Button>
        )}
      </div>

      {errorMessage !== null && (
        <InlineBanner variant="error" message={errorMessage} />
      )}

      {errorMessage === null && hasHoldingsOverflow && (
        <InlineBanner
          variant="warning"
          message="La suma de posiciones supera el 100,00%. Ajusta los pesos a 100,00% o menos para guardar."
        />
      )}

      <div
        role="tablist"
        aria-label="Secciones de composición X-Ray"
        className="grid grid-cols-2 rounded-control bg-surface-subtle p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "holdings"}
          onClick={() => onSelectTab("holdings")}
          className={cn(
            "rounded-sm px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
            activeTab === "holdings"
              ? "bg-surface text-ink-primary shadow-xs"
              : "text-ink-secondary hover:text-ink-primary",
          )}
        >
          Posiciones ({holdingsCount} / {MAX_XRAY_HOLDINGS})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "sectors"}
          onClick={() => onSelectTab("sectors")}
          className={cn(
            "rounded-sm px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
            activeTab === "sectors"
              ? "bg-surface text-ink-primary shadow-xs"
              : "text-ink-secondary hover:text-ink-primary",
          )}
        >
          Sectores y reparto (opcional)
        </button>
      </div>
    </div>
  );
}
