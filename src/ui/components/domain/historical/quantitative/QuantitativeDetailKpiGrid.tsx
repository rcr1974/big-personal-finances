import type {
  BenchmarkMetricsDto,
  RiskMetricsDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { KpiCard } from "@/ui/components/KpiCard";
import {
  buildDetailBenchmarkKpis,
  buildDetailRiskKpis,
  type DetailKpiDescriptor,
} from "@/ui/components/domain/historical/quantitative/quantitative-detail-kpis.helpers";

export interface QuantitativeDetailKpiGridProps {
  readonly risk: RiskMetricsDto | undefined;
  readonly benchmark: BenchmarkMetricsDto | undefined;
  readonly benchmarkName: string | null;
  readonly riskFreeRateBps: number;
  readonly isLoading: boolean;
}

function KpiRow({
  items,
  isLoading,
}: {
  readonly items: readonly DetailKpiDescriptor[];
  readonly isLoading: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <KpiCard
          key={item.title}
          title={item.title}
          value={item.value}
          subtitle={item.subtitle}
          tone={item.tone}
          isLoading={isLoading}
        />
      ))}
    </div>
  );
}

export function QuantitativeDetailKpiGrid({
  risk,
  benchmark,
  benchmarkName,
  riskFreeRateBps,
  isLoading,
}: QuantitativeDetailKpiGridProps) {
  const riskKpis = buildDetailRiskKpis(risk, riskFreeRateBps);
  const benchmarkKpis = buildDetailBenchmarkKpis(benchmark, benchmarkName);

  return (
    <div className="space-y-4">
      <KpiRow items={riskKpis} isLoading={isLoading} />
      <KpiRow items={benchmarkKpis} isLoading={isLoading} />
    </div>
  );
}
