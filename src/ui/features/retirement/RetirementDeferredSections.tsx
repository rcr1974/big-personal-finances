import { ChevronDown } from "lucide-react";
import type { RetirementScenarioParamsDto } from "@/shared/contracts/retirement.contract";
import { formatTaxRatePercent } from "@/ui/features/retirement/retirement.helpers";

interface DeferredAccordionRowProps {
  readonly title: string;
  readonly badge?: string;
  readonly subtitle?: string;
  readonly onClick: () => void;
}

function DeferredAccordionRow({
  title,
  badge,
  subtitle,
  onClick,
}: DeferredAccordionRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-card border border-border bg-surface px-5 py-4 text-left shadow-card transition-colors hover:bg-surface-hover cursor-pointer"
    >
      <div className="space-y-0.5">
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
          <p className="text-xs text-ink-secondary tabular-nums">{subtitle}</p>
        )}
      </div>
      <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
    </button>
  );
}

export function DeferredLeftAccordions({
  draft,
  onNotifyDeferred,
}: {
  readonly draft: RetirementScenarioParamsDto;
  readonly onNotifyDeferred: () => void;
}) {
  const activeCount = draft.events.length;
  const activeBadge = `${activeCount} ${activeCount === 1 ? "activo" : "activos"}`;
  const taxLabel = formatTaxRatePercent(draft.withdrawalTaxRateBps);
  const illiquidLabel = draft.includeIlliquidAssets
    ? "Con ilíquidos"
    : "Sin ilíquidos";

  return (
    <div className="space-y-3">
      <DeferredAccordionRow
        title="Eventos puente y flujos especiales"
        badge={activeBadge}
        onClick={onNotifyDeferred}
      />
      <DeferredAccordionRow
        title="Ajustes avanzados"
        subtitle={`Horizonte ${draft.horizonAge} años · Retención ${taxLabel} s/ plusvalía · ${illiquidLabel}`}
        onClick={onNotifyDeferred}
      />
    </div>
  );
}

export function DeferredRightAccordions({
  draft,
  onNotifyDeferred,
}: {
  readonly draft: RetirementScenarioParamsDto;
  readonly onNotifyDeferred: () => void;
}) {
  return (
    <div className="space-y-3">
      <DeferredAccordionRow
        title="Prueba de estrés Monte Carlo · Disponible bajo demanda"
        onClick={onNotifyDeferred}
      />
      <DeferredAccordionRow
        title={`Tabla de evolución año a año (${draft.currentAge}–${draft.horizonAge} años)`}
        onClick={onNotifyDeferred}
      />
    </div>
  );
}
