import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_RISK_FREE_RATE_BPS,
  type InstrumentQuantitativeRowDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import type { HistoricalComparisonTab } from "@/ui/components/domain/historical/quantitative/HistoricalComparisonViewTabs";
import {
  MAX_QUANTITATIVE_CHART_SERIES,
  reconcileQuantitativeSeriesSelection,
  resolveInitialQuantitativeSeries,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";

export function useQuantitativeTabState() {
  const [activeTab, setActiveTab] = useState<HistoricalComparisonTab>("annual");
  const [selectedBenchmarkId, setSelectedBenchmarkId] = useState<
    string | undefined
  >(undefined);
  const [riskFreeRateBps, setRiskFreeRateBps] = useState<number>(
    DEFAULT_RISK_FREE_RATE_BPS,
  );

  const isRiskBenchmarkTab = activeTab === "risk_benchmark";
  const isCorrelationRollingTab = activeTab === "correlation_rolling";
  const isXRayOverlapTab = activeTab === "xray_overlap";
  const isQuantitativeTab = isRiskBenchmarkTab || isCorrelationRollingTab;

  return {
    activeTab,
    setActiveTab,
    isRiskBenchmarkTab,
    isCorrelationRollingTab,
    isXRayOverlapTab,
    isQuantitativeTab,
    selectedBenchmarkId,
    setSelectedBenchmarkId,
    riskFreeRateBps,
    setRiskFreeRateBps,
  };
}

export type QuantitativeTabState = ReturnType<typeof useQuantitativeTabState>;

export function useQuantitativeSeriesSelection(
  rows: readonly InstrumentQuantitativeRowDto[],
  benchmarkInstrumentId: string | null,
) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    resolveInitialQuantitativeSeries(rows, benchmarkInstrumentId),
  );
  const [hasUserCustomized, setHasUserCustomized] = useState(false);

  useEffect(() => {
    setSelectedIds((prev) =>
      reconcileQuantitativeSeriesSelection(
        prev,
        rows,
        hasUserCustomized,
        benchmarkInstrumentId,
      ),
    );
  }, [rows, hasUserCustomized, benchmarkInstrumentId]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const eligibleRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          row.risk.hasSufficientMonthlyData && row.monthlySeries.length > 0,
      ),
    [rows],
  );
  const selectedRows = useMemo(
    () => eligibleRows.filter((row) => selectedSet.has(row.instrument.id)),
    [eligibleRows, selectedSet],
  );

  function handleToggleSeries(instrumentId: string) {
    setHasUserCustomized(true);
    setSelectedIds((prev) => {
      if (prev.includes(instrumentId)) {
        return prev.filter((id) => id !== instrumentId);
      }
      if (prev.length >= MAX_QUANTITATIVE_CHART_SERIES) {
        return prev;
      }
      return [...prev, instrumentId];
    });
  }

  function handleRemoveSeries(instrumentId: string) {
    setHasUserCustomized(true);
    setSelectedIds((prev) => prev.filter((id) => id !== instrumentId));
  }

  function handleRestoreDefaults() {
    setHasUserCustomized(false);
    setSelectedIds(
      resolveInitialQuantitativeSeries(rows, benchmarkInstrumentId),
    );
  }

  return {
    eligibleRows,
    selectedRows,
    selectedSet,
    hasUserCustomized,
    handleToggleSeries,
    handleRemoveSeries,
    handleRestoreDefaults,
  };
}
