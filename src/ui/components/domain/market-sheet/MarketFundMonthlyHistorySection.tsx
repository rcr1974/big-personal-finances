import { useMemo, useState } from "react";
import type { InstrumentDetailYearRowDto } from "@/shared/contracts/instruments.contract";
import type { MarketFundCoverageSummaryDto } from "@/shared/contracts/market-fund-sheet.contract";
import { formatYearMonthShort } from "@/shared/formatters";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MonthlyMatrixTable } from "@/ui/components/domain/historical/MonthlyMatrixTable";
import { MonthlyYearChart } from "@/ui/components/domain/historical/MonthlyYearChart";

export interface MarketFundMonthlyHistorySectionProps {
  readonly yearRows: readonly InstrumentDetailYearRowDto[];
  readonly coverageSummary: MarketFundCoverageSummaryDto;
  readonly isLoading?: boolean;
}

export function MarketFundMonthlyHistorySection({
  yearRows,
  coverageSummary,
  isLoading = false,
}: MarketFundMonthlyHistorySectionProps) {
  const availableYears = useMemo(
    () => yearRows.map((row) => row.year),
    [yearRows],
  );
  const [selectedYear, setSelectedYear] = useState<number | null>(
    () => availableYears[0] ?? null,
  );

  const effectiveSelectedYear =
    selectedYear !== null && availableYears.includes(selectedYear)
      ? selectedYear
      : (availableYears[0] ?? null);

  const selectedSeries = useMemo(() => {
    if (effectiveSelectedYear === null) {
      return [];
    }
    return (
      yearRows.find((row) => row.year === effectiveSelectedYear)?.months ?? []
    );
  }, [yearRows, effectiveSelectedYear]);

  if (!isLoading && yearRows.length === 0) {
    return (
      <InlineBanner
        variant="info"
        title="Sin serie mensual de mercado"
        message="Yahoo Finance no devolvió cotizaciones mensuales históricas para este ticker."
      />
    );
  }

  const coverageText =
    coverageSummary.firstYearMonth !== null &&
    coverageSummary.lastYearMonth !== null
      ? `${coverageSummary.monthlyQuotesCount} meses (${formatYearMonthShort(coverageSummary.firstYearMonth)} – ${formatYearMonthShort(coverageSummary.lastYearMonth)}) · Serie pura de mercado, independiente de tu cartera`
      : "Serie mensual pura de mercado (Yahoo Finance), independiente de tu cartera";

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h3 className="font-display text-base font-semibold tracking-tight text-ink-primary">
          Histórico mensual de mercado
        </h3>
        <p className="text-xs text-ink-secondary tabular-nums">
          {coverageText}
        </p>
      </div>

      <MonthlyYearChart
        availableYears={availableYears}
        selectedYear={effectiveSelectedYear}
        series={selectedSeries}
        isLoading={isLoading}
        onSelectYear={setSelectedYear}
      />

      <MonthlyMatrixTable
        yearRows={yearRows}
        isLoading={isLoading}
        subtitle="Variaciones mensuales y precios de cierre ajustados procedentes de Yahoo Finance · Solo lectura"
        emptyTitle="Sin serie mensual disponible"
        emptyDescription="No hay cotizaciones mensuales de mercado para este instrumento."
      />
    </div>
  );
}
