import { useMemo, useState } from "react";
import type { EvaluateStressTestInput } from "@/shared/contracts/stress-test.contract";
import { useStressTestEvaluate } from "@/ui/api/stress-test.api";
import {
  DEFAULT_STRESS_SHOCK_BPS,
  type SensitivitySortKey,
  type StressBucketFilter,
  type StressSourceFilter,
  type StressTestTab,
  filterAndSortSensitivityVehicles,
  parseAndValidateCustomShockInput,
  validateCustomExpenseCents,
} from "@/ui/features/stress-test/stress-test.helpers";

interface SensitivityTableFilterState {
  readonly bucketFilter: StressBucketFilter;
  readonly sourceFilter: StressSourceFilter;
  readonly sortBy: SensitivitySortKey;
}

const DEFAULT_TABLE_FILTERS: SensitivityTableFilterState = {
  bucketFilter: "all",
  sourceFilter: "all",
  sortBy: "loss_desc",
};

function buildEvaluateInput(params: {
  readonly shockBps: number;
  readonly selectedCrisisId: string | undefined;
  readonly customMonthlyExpenseCents: number | null;
}): EvaluateStressTestInput {
  return {
    shockBps: params.shockBps,
    ...(params.selectedCrisisId !== undefined
      ? { crisisId: params.selectedCrisisId }
      : {}),
    ...(params.customMonthlyExpenseCents !== null
      ? { customMonthlyExpenseCents: params.customMonthlyExpenseCents }
      : {}),
  };
}

export function useStressTestController() {
  const [activeTab, setActiveTab] = useState<StressTestTab>("sensitivity");
  const [shockBps, setShockBps] = useState<number>(DEFAULT_STRESS_SHOCK_BPS);
  const [selectedCrisisId, setSelectedCrisisId] = useState<string | undefined>(
    undefined,
  );
  const [customShockDraft, setCustomShockDraft] = useState("");
  const [customShockError, setCustomShockError] = useState<string | null>(null);
  const [customMonthlyExpenseCents, setCustomMonthlyExpenseCents] = useState<
    number | null
  >(null);
  const [customExpenseError, setCustomExpenseError] = useState<string | null>(
    null,
  );
  const [tableFilters, setTableFilters] = useState<SensitivityTableFilterState>(
    DEFAULT_TABLE_FILTERS,
  );

  const evaluateInput = useMemo(
    () =>
      buildEvaluateInput({
        shockBps,
        selectedCrisisId,
        customMonthlyExpenseCents,
      }),
    [shockBps, selectedCrisisId, customMonthlyExpenseCents],
  );

  const query = useStressTestEvaluate(evaluateInput);
  const filteredVehicles = useMemo(
    () =>
      filterAndSortSensitivityVehicles(
        query.data?.sensitivity.vehicles ?? [],
        tableFilters,
      ),
    [query.data?.sensitivity.vehicles, tableFilters],
  );

  return {
    activeTab,
    setActiveTab,
    shockBps,
    selectedCrisisId,
    setSelectedCrisisId,
    customShockDraft,
    customShockError,
    customMonthlyExpenseCents,
    customExpenseError,
    bucketFilter: tableFilters.bucketFilter,
    setBucketFilter: (bucketFilter: StressBucketFilter) =>
      setTableFilters((prev) => ({ ...prev, bucketFilter })),
    sourceFilter: tableFilters.sourceFilter,
    setSourceFilter: (sourceFilter: StressSourceFilter) =>
      setTableFilters((prev) => ({ ...prev, sourceFilter })),
    sortBy: tableFilters.sortBy,
    setSortBy: (sortBy: SensitivitySortKey) =>
      setTableFilters((prev) => ({ ...prev, sortBy })),
    filteredVehicles,
    query,
    selectPresetShock: (nextShockBps: number) => {
      setShockBps(nextShockBps);
      setCustomShockDraft("");
      setCustomShockError(null);
    },
    handleCustomShockChange: (rawValue: string) => {
      setCustomShockDraft(rawValue);
      const parsed = parseAndValidateCustomShockInput(rawValue);
      setCustomShockError(parsed.error);
      if (parsed.shockBps !== null) setShockBps(parsed.shockBps);
    },
    handleExpenseChange: (cents: number | null) => {
      const validationError = validateCustomExpenseCents(cents);
      setCustomExpenseError(validationError);
      if (validationError === null) setCustomMonthlyExpenseCents(cents);
    },
    handleResetExpense: () => {
      setCustomMonthlyExpenseCents(null);
      setCustomExpenseError(null);
    },
    resetTableFilters: () =>
      setTableFilters((prev) => ({ ...prev, bucketFilter: "all", sourceFilter: "all" })),
  };
}
