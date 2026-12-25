import { ArrowLeft, FileSearch } from "lucide-react";
import { Link } from "react-router-dom";
import { formatBpsToPercent, formatRatioToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import { Button } from "@/ui/components/ui/button";

export interface HistoricalDetailSummaryLike {
  readonly cagrBps: number | null;
  readonly yearsWithData: number;
  readonly bestYear: { readonly year: number; readonly returnBps: number } | null;
  readonly worstYear: {
    readonly year: number;
    readonly returnBps: number;
  } | null;
  readonly positiveYearsRatio: number | null;
  readonly positiveYearsCount: number;
}

function resolveHistoricalKpiTone(
  bps: number | null | undefined,
): KpiCardTone {
  if (bps === null || bps === undefined || bps === 0) {
    return "default";
  }
  return bps > 0 ? "positive" : "negative";
}

function formatYearSubtitle(
  record: { readonly year: number } | null | undefined,
): string {
  return record !== null && record !== undefined
    ? String(record.year)
    : "Sin datos";
}

function formatCagrSubtitle(yearsWithData: number): string {
  if (yearsWithData <= 0) {
    return "Sin datos anuales";
  }
  const noun = yearsWithData === 1 ? "año disponible" : "años disponibles";
  return `${yearsWithData} ${noun}`;
}

function formatPositiveYearsKpi(
  summary: HistoricalDetailSummaryLike | undefined,
): { value: string; subtitle: string } {
  if (summary === undefined || summary.yearsWithData <= 0) {
    return { value: "N/D", subtitle: "Sin datos" };
  }
  const value =
    summary.positiveYearsRatio !== null
      ? formatRatioToPercent(summary.positiveYearsRatio, { decimals: 1 })
      : "N/D";
  const noun = summary.yearsWithData === 1 ? "año" : "años";
  return {
    value,
    subtitle: `${summary.positiveYearsCount} de ${summary.yearsWithData} ${noun}`,
  };
}

export interface HistoricalDetailKpiGridProps {
  summary: HistoricalDetailSummaryLike | undefined;
  isLoading: boolean;
}

export function HistoricalDetailKpiGrid({
  summary,
  isLoading,
}: HistoricalDetailKpiGridProps) {
  const cagrBps = summary?.cagrBps ?? null;
  const bestBps = summary?.bestYear?.returnBps ?? null;
  const worstBps = summary?.worstYear?.returnBps ?? null;
  const positiveYears = formatPositiveYearsKpi(summary);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        title="CAGR (años con datos)"
        value={formatBpsToPercent(cagrBps, { showSign: true })}
        tone={resolveHistoricalKpiTone(cagrBps)}
        subtitle={formatCagrSubtitle(summary?.yearsWithData ?? 0)}
        isLoading={isLoading}
      />

      <KpiCard
        title="Mejor año"
        value={formatBpsToPercent(bestBps, { showSign: true })}
        tone={resolveHistoricalKpiTone(bestBps)}
        subtitle={formatYearSubtitle(summary?.bestYear)}
        isLoading={isLoading}
      />

      <KpiCard
        title="Peor año"
        value={formatBpsToPercent(worstBps, { showSign: true })}
        tone={resolveHistoricalKpiTone(worstBps)}
        subtitle={formatYearSubtitle(summary?.worstYear)}
        isLoading={isLoading}
      />

      <KpiCard
        title="Años positivos"
        value={positiveYears.value}
        subtitle={positiveYears.subtitle}
        isLoading={isLoading}
      />
    </div>
  );
}

export interface HistoricalDetailNotFoundProps {
  backTo: string;
  backLabel: string;
  description: string;
}

export function HistoricalDetailNotFound({
  backTo,
  backLabel,
  description,
}: HistoricalDetailNotFoundProps) {
  return (
    <section className="space-y-6">
      <nav aria-label="Ruta de navegación">
        <Link
          to={backTo}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </Link>
      </nav>

      <div className="rounded-card border border-border bg-surface p-8 shadow-card">
        <EmptyState
          icon={<FileSearch className="h-5 w-5" />}
          title="Instrumento no encontrado"
          description={description}
          className="border-0 py-6 shadow-none"
        />
        <div className="mt-2 flex justify-center">
          <Button asChild>
            <Link to={backTo}>
              <ArrowLeft className="h-4 w-4" />
              {backLabel}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
