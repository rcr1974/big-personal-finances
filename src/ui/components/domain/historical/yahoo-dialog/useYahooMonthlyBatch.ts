import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { YahooMonthlyBatchPreviewRowDto } from "@/shared/contracts/market-data.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import {
  useApplyYahooMonthlyBatch,
  usePreviewYahooMonthlyBatch,
} from "@/ui/api/market-data.api";
import {
  type BatchScopeFilter,
  buildBatchPreviewState,
  type CatalogEntry,
  countNonEurBatchRows,
  filterBatchEntriesByScope,
  removeFromMap,
  removeFromSet,
  shiftYearMonthLocal,
  validateMonthlyBatchInput,
} from "@/ui/components/domain/historical/yahoo-dialog/yahoo-dialog.helpers";

export interface UseYahooMonthlyBatchParams {
  readonly open: boolean;
  readonly currentYm: string;
  readonly analysisEntries: readonly CatalogEntry[];
  readonly watchlistEntries: readonly CatalogEntry[];
  readonly allCatalogEntries: readonly CatalogEntry[];
  readonly onImported?: ((summaryMessage: string) => void) | undefined;
  readonly onClose: () => void;
}

function useBatchSelection(params: {
  readonly visibleBatchEntries: readonly CatalogEntry[];
  readonly batchRowsByKey: ReadonlyMap<string, YahooMonthlyBatchPreviewRowDto>;
}) {
  const { visibleBatchEntries, batchRowsByKey } = params;
  const [selectedBatchKeys, setSelectedBatchKeys] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const handleToggleBatchRow = useCallback(
    (entryKey: string, checked: boolean) => {
      setSelectedBatchKeys((prev) => {
        const next = new Set(prev);
        if (checked) {
          next.add(entryKey);
        } else {
          next.delete(entryKey);
        }
        return next;
      });
    },
    [],
  );

  const handleBatchSelectOnlyNew = useCallback(() => {
    const next = new Set<string>();
    for (const entry of visibleBatchEntries) {
      const row = batchRowsByKey.get(entry.key);
      if (
        row !== undefined &&
        row.selectable &&
        row.status === "new" &&
        !row.isNonEurCurrency
      ) {
        next.add(entry.key);
      }
    }
    setSelectedBatchKeys(next);
  }, [visibleBatchEntries, batchRowsByKey]);

  const handleBatchSelectAll = useCallback(() => {
    const next = new Set<string>();
    for (const entry of visibleBatchEntries) {
      const row = batchRowsByKey.get(entry.key);
      if (row !== undefined && row.selectable) {
        next.add(entry.key);
      }
    }
    setSelectedBatchKeys(next);
  }, [visibleBatchEntries, batchRowsByKey]);

  const handleBatchClearSelection = useCallback(() => {
    setSelectedBatchKeys(new Set());
  }, []);

  const selectedBatchRows = useMemo(() => {
    const rows: YahooMonthlyBatchPreviewRowDto[] = [];
    for (const entry of visibleBatchEntries) {
      if (!selectedBatchKeys.has(entry.key)) {
        continue;
      }
      const row = batchRowsByKey.get(entry.key);
      if (row !== undefined && row.selectable) {
        rows.push(row);
      }
    }
    return rows;
  }, [visibleBatchEntries, selectedBatchKeys, batchRowsByKey]);

  const selectedBatchAnalysisCount = useMemo(
    () => selectedBatchRows.filter((row) => row.scope === "analysis").length,
    [selectedBatchRows],
  );
  const selectedBatchWatchlistCount = useMemo(
    () => selectedBatchRows.filter((row) => row.scope === "watchlist").length,
    [selectedBatchRows],
  );

  return {
    selectedBatchKeys,
    setSelectedBatchKeys,
    selectedBatchRows,
    selectedBatchAnalysisCount,
    selectedBatchWatchlistCount,
    handleToggleBatchRow,
    handleBatchSelectOnlyNew,
    handleBatchSelectAll,
    handleBatchClearSelection,
  };
}

function useBatchTickersDraft(
  open: boolean,
  allCatalogEntries: readonly CatalogEntry[],
) {
  const wasOpenRef = useRef(false);
  const [batchTickersByKey, setBatchTickersByKey] = useState<
    Readonly<Record<string, string>>
  >({});
  const [batchInvalidKeys, setBatchInvalidKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  // Reiniciar borradores de ticker en transición closed -> open antes de sincronizar
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) {
      return;
    }
    setBatchTickersByKey({});
    setBatchInvalidKeys(new Set());
  }, [open]);

  // Rellenar mapa inicial de tickers para el lote mensual sin pisar ediciones del usuario
  useEffect(() => {
    if (!open || allCatalogEntries.length === 0) {
      return;
    }
    setBatchTickersByKey((prev) => {
      let changed = false;
      const next = new Map<string, string>(Object.entries(prev));
      for (const entry of allCatalogEntries) {
        if (!next.has(entry.key)) {
          next.set(entry.key, entry.yahooTicker ?? "");
          changed = true;
        }
      }
      return changed ? Object.fromEntries(next) : prev;
    });
  }, [open, allCatalogEntries]);

  return {
    batchTickersByKey,
    setBatchTickersByKey,
    batchInvalidKeys,
    setBatchInvalidKeys,
  };
}

function useBatchSubmitActions(params: {
  readonly batchMonth: string;
  readonly currentYm: string;
  readonly saveBatchTickers: boolean;
  readonly visibleEntriesWithTicker: readonly CatalogEntry[];
  readonly batchTickersByKey: Readonly<Record<string, string>>;
  readonly selectedBatchRows: readonly YahooMonthlyBatchPreviewRowDto[];
  readonly setBatchInvalidKeys: (value: ReadonlySet<string>) => void;
  readonly setBatchValidationError: (value: string | null) => void;
  readonly setBatchApiError: (value: string | null) => void;
  readonly setBatchRowsByKey: (
    value: ReadonlyMap<string, YahooMonthlyBatchPreviewRowDto>,
  ) => void;
  readonly setSelectedBatchKeys: (value: ReadonlySet<string>) => void;
  readonly onImported?: ((summaryMessage: string) => void) | undefined;
  readonly onClose: () => void;
}) {
  const {
    batchMonth,
    currentYm,
    saveBatchTickers,
    visibleEntriesWithTicker,
    batchTickersByKey,
    selectedBatchRows,
    setBatchInvalidKeys,
    setBatchValidationError,
    setBatchApiError,
    setBatchRowsByKey,
    setSelectedBatchKeys,
    onImported,
    onClose,
  } = params;
  const previewBatchMutation = usePreviewYahooMonthlyBatch();
  const applyBatchMutation = useApplyYahooMonthlyBatch();

  async function handlePreviewMonthlyBatch() {
    setBatchValidationError(null);
    setBatchApiError(null);

    const validation = validateMonthlyBatchInput({
      batchMonth,
      currentYm,
      visibleEntriesWithTicker,
      batchTickersByKey,
    });
    if (!validation.ok) {
      if (validation.invalidKeys.size > 0) {
        setBatchInvalidKeys(validation.invalidKeys);
      }
      setBatchValidationError(validation.error);
      return;
    }

    setBatchInvalidKeys(new Set());
    try {
      const result = await previewBatchMutation.mutateAsync({
        yearMonth: batchMonth,
        items: validation.validItems,
      });
      const previewState = buildBatchPreviewState(result.rows);
      setBatchRowsByKey(previewState.rowsByKey);
      setSelectedBatchKeys(previewState.selectedKeys);
    } catch (err) {
      setBatchApiError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar el lote mensual en Yahoo Finance.",
      );
    }
  }

  async function handleApplyMonthlyBatch() {
    if (selectedBatchRows.length === 0) {
      return;
    }
    setBatchApiError(null);

    try {
      const result = await applyBatchMutation.mutateAsync({
        yearMonth: batchMonth,
        saveYahooTickers: saveBatchTickers,
        items: selectedBatchRows.map((row) => ({
          scope: row.scope,
          instrumentId: row.instrumentId,
          yahooTicker: row.yahooTicker,
          closePrice: row.closePrice,
          returnBps: row.returnBps,
        })),
      });

      const total =
        result.analysisImportedCount + result.watchlistImportedCount;
      onImported?.(
        `Integrados ${total} ${total === 1 ? "registro mensual" : "registros mensuales"} de ${formatYearMonthLong(result.yearMonth)} (${result.analysisImportedCount} en Análisis, ${result.watchlistImportedCount} en Watchlist).`,
      );
      onClose();
    } catch (err) {
      setBatchApiError(
        err instanceof Error
          ? err.message
          : "No se pudieron integrar las actualizaciones mensuales.",
      );
    }
  }

  return {
    isPreviewPending: previewBatchMutation.isPending,
    isApplyPending: applyBatchMutation.isPending,
    isBatchBusy: previewBatchMutation.isPending || applyBatchMutation.isPending,
    handlePreviewMonthlyBatch,
    handleApplyMonthlyBatch,
  };
}

export function useYahooMonthlyBatch(params: UseYahooMonthlyBatchParams) {
  const {
    open,
    currentYm,
    analysisEntries,
    watchlistEntries,
    allCatalogEntries,
    onImported,
    onClose,
  } = params;
  const wasOpenRef = useRef(false);

  const [batchMonth, setBatchMonth] = useState<string>(() =>
    shiftYearMonthLocal(currentYm, -1),
  );
  const [batchScopeFilter, setBatchScopeFilter] =
    useState<BatchScopeFilter>("all");
  const [batchValidationError, setBatchValidationError] = useState<
    string | null
  >(null);
  const [batchApiError, setBatchApiError] = useState<string | null>(null);
  const [batchRowsByKey, setBatchRowsByKey] = useState<
    ReadonlyMap<string, YahooMonthlyBatchPreviewRowDto>
  >(() => new Map());
  const [saveBatchTickers, setSaveBatchTickers] = useState<boolean>(true);

  const visibleBatchEntries = useMemo(
    () =>
      filterBatchEntriesByScope({
        scopeFilter: batchScopeFilter,
        analysisEntries,
        watchlistEntries,
        allCatalogEntries,
      }),
    [batchScopeFilter, analysisEntries, watchlistEntries, allCatalogEntries],
  );

  const tickers = useBatchTickersDraft(open, allCatalogEntries);
  const selection = useBatchSelection({ visibleBatchEntries, batchRowsByKey });
  const { setSelectedBatchKeys } = selection;

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) {
      return;
    }
    setBatchMonth(shiftYearMonthLocal(currentYm, -1));
    setBatchScopeFilter("all");
    setBatchValidationError(null);
    setBatchApiError(null);
    setBatchRowsByKey(new Map());
    setSelectedBatchKeys(new Set());
    setSaveBatchTickers(true);
  }, [open, currentYm, setSelectedBatchKeys]);

  const visibleEntriesWithTicker = useMemo(
    () =>
      visibleBatchEntries.filter(
        (entry) =>
          (tickers.batchTickersByKey[entry.key] ?? "").trim().length > 0,
      ),
    [visibleBatchEntries, tickers.batchTickersByKey],
  );

  const visibleBatchNonEurCount = useMemo(
    () => countNonEurBatchRows(visibleBatchEntries, batchRowsByKey),
    [visibleBatchEntries, batchRowsByKey],
  );

  const actions = useBatchSubmitActions({
    batchMonth,
    currentYm,
    saveBatchTickers,
    visibleEntriesWithTicker,
    batchTickersByKey: tickers.batchTickersByKey,
    selectedBatchRows: selection.selectedBatchRows,
    setBatchInvalidKeys: tickers.setBatchInvalidKeys,
    setBatchValidationError,
    setBatchApiError,
    setBatchRowsByKey,
    setSelectedBatchKeys,
    onImported,
    onClose,
  });

  function handleBatchMonthChange(nextMonth: string) {
    setBatchMonth(nextMonth);
    setBatchValidationError(null);
    setBatchApiError(null);
    setBatchRowsByKey(new Map());
    setSelectedBatchKeys(new Set());
  }

  function handleBatchTickerChange(entryKey: string, nextValue: string) {
    tickers.setBatchTickersByKey((prev) => ({ ...prev, [entryKey]: nextValue }));
    tickers.setBatchInvalidKeys((prev) => removeFromSet(prev, entryKey));
    setBatchValidationError(null);
    setBatchRowsByKey((prev) => removeFromMap(prev, entryKey));
    setSelectedBatchKeys((prev) => removeFromSet(prev, entryKey));
  }

  return {
    ...selection,
    ...tickers,
    ...actions,
    batchMonth,
    batchScopeFilter,
    setBatchScopeFilter,
    batchValidationError,
    batchApiError,
    batchRowsByKey,
    saveBatchTickers,
    setSaveBatchTickers,
    visibleBatchEntries,
    visibleEntriesWithTicker,
    visibleBatchNonEurCount,
    hasBatchPreview: batchRowsByKey.size > 0,
    handleBatchMonthChange,
    handleBatchTickerChange,
  };
}

export type YahooMonthlyBatchController = ReturnType<
  typeof useYahooMonthlyBatch
>;
