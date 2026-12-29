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

export function useStressTestController() {
  const [activeTab, setActiveTab] = useState<StressTestTab>("sensitivity");
  const [shockBps, setShockBps] = useState<number>(DEFAULT_STRESS_SHOCK_BPS);
  const [selectedCrisisId, setSelectedCrisisId] = useState<string | undefined>(
    undefined,
  );
  const [customShockDraft, setCustomShockDraft] = useState<string>("");
  const [customShockError, setCustomShockError] = useState<string | null>(null);
  const [customMonthlyExpenseCents, setCustomMonthlyExpenseCents] = useState<
    number | null
  >(null);
  const [customExpenseError, setCustomExpenseError] = useState<string | null>(
    null,
  );
  const [bucketFilter, setBucketFilter] = useState<StressBucketFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<StressSourceFilter>("all");
  const [sortBy, setSortBy] = useState<SensitivitySortKey>("loss_desc");

  const evaluateInput = useMemo<EvaluateStressTestInput>(
    () => ({
      shockBps,
      ...(selectedCrisisId !== undefined ? { crisisId: selectedCrisisId } : {}),
      ...(customMonthlyExpenseCents !== null
        ? { customMonthlyExpenseCents }
        : {}),
    }),
    [shockBps, selectedCrisisId, customMonthlyExpenseCents],
  );

  const query = useStressTestEvaluate(evaluateInput);

  const filteredVehicles = useMemo(() => {
    const vehicles = query.data?.sensitivity.vehicles ?? [];
    return filterAndSortSensitivityVehicles(vehicles, {
      bucketFilter,
      sourceFilter,
      sortBy,
    });
  }, [query.data?.sensitivity.vehicles, bucketFilter, sourceFilter, sortBy]);

  function selectPresetShock(nextShockBps: number) {
    setShockBps(nextShockBps);
    setCustomShockDraft("");
    setCustomShockError(null);
  }

  function handleCustomShockChange(rawValue: string) {
    setCustomShockDraft(rawValue);
    const parsed = parseAndValidateCustomShockInput(rawValue);
    setCustomShockError(parsed.error);
    if (parsed.shockBps !== null) {
      setShockBps(parsed.shockBps);
    }
  }

  function handleExpenseChange(cents: number | null) {
    const validationError = validateCustomExpenseCents(cents);
    setCustomExpenseError(validationError);
    if (validationError === null) {
      setCustomMonthlyExpenseCents(cents);
    }
  }

  function handleResetExpense() {
    setCustomMonthlyExpenseCents(null);
    setCustomExpenseError(null);
  }

  function resetTableFilters() {
    setBucketFilter("all");
    setSourceFilter("all");
  }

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
    bucketFilter,
    setBucketFilter,
    sourceFilter,
    setSourceFilter,
    sortBy,
    setSortBy,
    filteredVehicles,
    query,
    selectPresetShock,
    handleCustomShockChange,
    handleExpenseChange,
    handleResetExpense,
    resetTableFilters,
  };
}
