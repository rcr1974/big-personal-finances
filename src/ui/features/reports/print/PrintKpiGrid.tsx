import type { ExecutiveReportKpisDto } from "@/shared/contracts/reports.contract";
import { formatCentsToEur, formatRatioToPercent } from "@/shared/formatters";
import { cn } from "@/ui/lib/utils";

export interface PrintKpiGridProps {
  readonly kpis: ExecutiveReportKpisDto;
}

function getDeltaToneClass(valueCents: number): string {
  if (valueCents > 0) {
    return "text-positive-text";
  }
  if (valueCents < 0) {
    return "text-negative";
  }
  return "text-ink-muted";
}

function formatSignedDeltaWithRatio(
  cents: number,
  ratio: number | null,
): string {
  const amount = formatCentsToEur(cents, { showSign: true });
  if (ratio === null) {
    return amount;
  }
  const pct = formatRatioToPercent(ratio, { showSign: true, decimals: 2 });
  return `${amount} (${pct})`;
}

export function PrintKpiGrid({ kpis }: PrintKpiGridProps) {
  const liquiditySubtitle =
    kpis.liquidityShareRatio !== null
      ? `${formatRatioToPercent(kpis.liquidityShareRatio, { decimals: 1 })} del total`
      : "Sin patrimonio positivo";

  const savingsSubtitle =
    kpis.periodSavingsRateRatio !== null
      ? `Tasa media: ${formatRatioToPercent(kpis.periodSavingsRateRatio, { decimals: 1 })}`
      : "Sin ingresos en el periodo";

  return (
    <section
      aria-label="Indicadores principales del periodo"
      className="grid grid-cols-2 gap-3 sm:grid-cols-4 print:grid-cols-4 break-inside-avoid"
    >
      <article className="rounded-control border border-border bg-surface p-3.5">
        <p className="text-[11px] font-medium text-ink-secondary">
          Patrimonio neto
        </p>
        <p className="mt-1 font-display text-lg font-bold tracking-tight text-ink-primary tabular-nums">
          {formatCentsToEur(kpis.netWorthCents)}
        </p>
        <p
          className={cn(
            "mt-1 text-[11px] font-medium tabular-nums",
            getDeltaToneClass(kpis.periodDeltaCents),
          )}
        >
          {formatSignedDeltaWithRatio(
            kpis.periodDeltaCents,
            kpis.periodDeltaRatio,
          )}
        </p>
      </article>

      <article className="rounded-control border border-border bg-surface p-3.5">
        <p className="text-[11px] font-medium text-ink-secondary">Liquidez</p>
        <p className="mt-1 font-display text-lg font-bold tracking-tight text-ink-primary tabular-nums">
          {formatCentsToEur(kpis.liquidityCents)}
        </p>
        <p className="mt-1 text-[11px] text-ink-secondary tabular-nums">
          {liquiditySubtitle}
        </p>
      </article>

      <article className="rounded-control border border-border bg-surface p-3.5">
        <p className="text-[11px] font-medium text-ink-secondary">
          Cartera invertida
        </p>
        <p className="mt-1 font-display text-lg font-bold tracking-tight text-ink-primary tabular-nums">
          {formatCentsToEur(kpis.portfolioCents)}
        </p>
        <p
          className={cn(
            "mt-1 text-[11px] font-medium tabular-nums",
            getDeltaToneClass(kpis.portfolioGainLossCents),
          )}
        >
          {formatSignedDeltaWithRatio(
            kpis.portfolioGainLossCents,
            kpis.portfolioGainLossRatio,
          )}
        </p>
      </article>

      <article className="rounded-control border border-border bg-surface p-3.5">
        <p className="text-[11px] font-medium text-ink-secondary">
          Ahorro del periodo
        </p>
        <p className="mt-1 font-display text-lg font-bold tracking-tight text-ink-primary tabular-nums">
          {formatCentsToEur(kpis.periodNetSavingsCents)}
        </p>
        <p className="mt-1 text-[11px] text-ink-secondary tabular-nums">
          {savingsSubtitle}
        </p>
      </article>
    </section>
  );
}
