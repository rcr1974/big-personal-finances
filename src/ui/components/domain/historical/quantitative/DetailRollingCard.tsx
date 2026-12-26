import { LineChart as LineChartIcon } from "lucide-react";
import { useState } from "react";
import type { RollingReturnSummaryDto } from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import {
  formatMonthYearLabel,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import { DetailRollingChartCanvas } from "@/ui/components/domain/historical/quantitative/DetailRollingChartCanvas";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { cn } from "@/ui/lib/utils";

export interface DetailRollingCardProps {
  readonly rolling3y: RollingReturnSummaryDto | undefined;
  readonly rolling5y: RollingReturnSummaryDto | undefined;
  readonly isLoading: boolean;
}

const WINDOW_TABS: readonly { readonly value: 36 | 60; readonly label: string }[] = [
  { value: 36, label: "3A" },
  { value: 60, label: "5A" },
];

function MiniKpiBox({
  label,
  value,
  subtitle,
  toneClass,
}: {
  readonly label: string;
  readonly value: string;
  readonly subtitle: string;
  readonly toneClass?: string | undefined;
}) {
  return (
    <div className="rounded-control border border-border bg-surface-subtle/40 px-3 py-2.5">
      <p className="text-[11px] font-medium text-ink-muted">{label}</p>
      <p className={cn("mt-0.5 text-sm font-semibold tabular-nums", toneClass ?? "text-ink-primary")}>
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">{subtitle}</p>
    </div>
  );
}

export function DetailRollingCard({
  rolling3y,
  rolling5y,
  isLoading,
}: DetailRollingCardProps) {
  const [windowMonths, setWindowMonths] = useState<36 | 60>(36);
  const summary = windowMonths === 36 ? rolling3y : rolling5y;
  const hasWindows = summary !== undefined && summary.windowsCount > 0;

  return (
    <section className="flex flex-col rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            Rolling Returns 3A / 5A
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            CAGR móvil en ventanas de {windowMonths} meses
          </p>
        </div>

        <div
          role="group"
          aria-label="Ventana rolling individual"
          className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
        >
          {WINDOW_TABS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={windowMonths === opt.value}
              onClick={() => setWindowMonths(opt.value)}
              className={cn(
                "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors",
                windowMonths === opt.value
                  ? "bg-brand-soft font-semibold text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div role="status" aria-label="Cargando rolling" className="mt-4 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
          <Skeleton className="h-44 w-full" />
        </div>
      ) : !hasWindows ? (
        <EmptyState
          icon={<LineChartIcon className="h-5 w-5" />}
          title={`Sin ventanas consecutivas de ${windowMonths} meses`}
          description={
            windowMonths === 60
              ? "Prueba cambiando a 3A o importa un histórico mensual más amplio."
              : "Se requieren al menos 36 meses consecutivos sin huecos."
          }
          className="my-auto border-0 py-8 shadow-none"
        />
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <MiniKpiBox
              label="Peor"
              value={formatBpsToPercent(summary.worst?.cagrBps ?? null, { decimals: 2, showSign: true })}
              subtitle={summary.worst !== null ? formatMonthYearLabel(summary.worst.endMonth) : "N/D"}
              toneClass="text-negative"
            />
            <MiniKpiBox
              label="Mediana"
              value={formatBpsToPercent(summary.medianBps, { decimals: 2, showSign: true })}
              subtitle={`${summary.windowsCount} ventanas`}
            />
            <MiniKpiBox
              label="Mejor"
              value={formatBpsToPercent(summary.best?.cagrBps ?? null, { decimals: 2, showSign: true })}
              subtitle={summary.best !== null ? formatMonthYearLabel(summary.best.endMonth) : "N/D"}
              toneClass={getReturnToneClass(summary.best?.cagrBps ?? null)}
            />
          </div>

          <DetailRollingChartCanvas points={summary.points} windowMonths={windowMonths} />
        </div>
      )}
    </section>
  );
}
