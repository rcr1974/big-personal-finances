import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  MarketDataGranularity,
  MarketDataScope,
} from "@/shared/contracts/enums.contract";
import {
  PreviewYahooRangeInputSchema,
  type PreviewYahooRangeResponseDto,
  type YahooRangePreviewRowDto,
  YahooTickerSchema,
} from "@/shared/contracts/market-data.contract";
import {
  useApplyYahooRange,
  usePreviewYahooRange,
} from "@/ui/api/market-data.api";
import {
  buildApplyRangePayload,
  buildPreviewRangeInput,
  type CatalogEntry,
  mapRangeValidationErrors,
  type RangeFieldErrors,
  resolveDefaultInstrument,
  shiftYearMonthLocal,
} from "@/ui/components/domain/historical/yahoo-dialog/yahoo-dialog.helpers";

export interface UseYahooRangeImportParams {
  readonly open: boolean;
  readonly defaultScope: MarketDataScope;
  readonly defaultInstrumentId: string | null;
  readonly currentYm: string;
  readonly currentYear: number;
  readonly analysisEntries: readonly CatalogEntry[];
  readonly watchlistEntries: readonly CatalogEntry[];
  readonly onImported?: ((summaryMessage: string) => void) | undefined;
  readonly onClose: () => void;
}

function useRangeSelection(rangePreview: PreviewYahooRangeResponseDto | null) {
  const [selectedRangePeriods, setSelectedRangePeriods] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const handleToggleRangeRow = useCallback(
    (period: string, checked: boolean) => {
      setSelectedRangePeriods((prev) => {
        const next = new Set(prev);
        if (checked) {
          next.add(period);
        } else {
          next.delete(period);
        }
        return next;
      });
    },
    [],
  );

  const handleRangeSelectOnlyNew = useCallback(() => {
    if (rangePreview === null) {
      return;
    }
    setSelectedRangePeriods(
      new Set(
        rangePreview.rows
          .filter((row) => row.selectable && row.status === "new")
          .map((row) => row.period),
      ),
    );
  }, [rangePreview]);

  const handleRangeSelectAll = useCallback(() => {
    if (rangePreview === null) {
      return;
    }
    setSelectedRangePeriods(
      new Set(
        rangePreview.rows
          .filter((row) => row.selectable)
          .map((row) => row.period),
      ),
    );
  }, [rangePreview]);

  const handleRangeClearSelection = useCallback(() => {
    setSelectedRangePeriods(new Set());
  }, []);

  const selectedRangeRows = useMemo(() => {
    if (rangePreview === null) {
      return [];
    }
    return rangePreview.rows.filter(
      (row) => row.selectable && selectedRangePeriods.has(row.period),
    );
  }, [rangePreview, selectedRangePeriods]);

  const selectedRangeConflictsCount = useMemo(
    () => selectedRangeRows.filter((row) => row.hasConflict).length,
    [selectedRangeRows],
  );

  return {
    selectedRangePeriods,
    setSelectedRangePeriods,
    selectedRangeRows,
    selectedRangeConflictsCount,
    handleToggleRangeRow,
    handleRangeSelectOnlyNew,
    handleRangeSelectAll,
    handleRangeClearSelection,
  };
}

function useRangeFormInputs(params: {
  readonly open: boolean;
  readonly defaultScope: MarketDataScope;
  readonly defaultInstrumentId: string | null;
  readonly currentYm: string;
  readonly currentYear: number;
  readonly analysisEntries: readonly CatalogEntry[];
  readonly watchlistEntries: readonly CatalogEntry[];
}) {
  const {
    open,
    defaultScope,
    defaultInstrumentId,
    currentYm,
    currentYear,
    analysisEntries,
    watchlistEntries,
  } = params;
  const wasOpenRef = useRef(false);
  const rangeInitializedRef = useRef(false);

  const [rangeScope, setRangeScope] = useState<MarketDataScope>(defaultScope);
  const [rangeInstrumentId, setRangeInstrumentId] = useState<string>("");
  const [rangeTicker, setRangeTicker] = useState<string>("");
  const [saveRangeTicker, setSaveRangeTicker] = useState<boolean>(true);
  const [granularity, setGranularity] =
    useState<MarketDataGranularity>("monthly");
  const [fromMonth, setFromMonth] = useState<string>(() =>
    shiftYearMonthLocal(currentYm, -6),
  );
  const [toMonth, setToMonth] = useState<string>(currentYm);
  const [fromYear, setFromYear] = useState<string>(() =>
    String(Math.max(1900, currentYear - 5)),
  );
  const [toYear, setToYear] = useState<string>(() =>
    String(Math.max(1900, currentYear - 1)),
  );
  const [replaceAll, setReplaceAll] = useState<boolean>(false);
  const [rangeFieldErrors, setRangeFieldErrors] = useState<RangeFieldErrors>(
    {},
  );

  const rangeScopeEntries = useMemo(
    () => (rangeScope === "analysis" ? analysisEntries : watchlistEntries),
    [rangeScope, analysisEntries, watchlistEntries],
  );

  // Reiniciar estado de formulario antes de inicializar el instrumento por defecto
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) {
      return;
    }
    rangeInitializedRef.current = false;
    setRangeScope(defaultScope);
    setRangeInstrumentId("");
    setRangeTicker("");
    setSaveRangeTicker(true);
    setGranularity("monthly");
    setFromMonth(shiftYearMonthLocal(currentYm, -6));
    setToMonth(currentYm);
    setFromYear(String(Math.max(1900, currentYear - 5)));
    setToYear(String(Math.max(1900, currentYear - 1)));
    setReplaceAll(false);
    setRangeFieldErrors({});
  }, [open, defaultScope, currentYm, currentYear]);

  useEffect(() => {
    if (!open || rangeInitializedRef.current || rangeScopeEntries.length === 0) {
      return;
    }
    const preferred =
      rangeScope === defaultScope ? defaultInstrumentId : undefined;
    const chosen = resolveDefaultInstrument(rangeScopeEntries, preferred);
    if (chosen !== null) {
      rangeInitializedRef.current = true;
      setRangeInstrumentId(chosen.id);
      setRangeTicker(chosen.yahooTicker ?? "");
    }
  }, [open, rangeScope, defaultScope, defaultInstrumentId, rangeScopeEntries]);

  return {
    rangeScope,
    setRangeScope,
    rangeInstrumentId,
    setRangeInstrumentId,
    rangeTicker,
    setRangeTicker,
    saveRangeTicker,
    setSaveRangeTicker,
    granularity,
    setGranularity,
    fromMonth,
    setFromMonth,
    toMonth,
    setToMonth,
    fromYear,
    setFromYear,
    toYear,
    setToYear,
    replaceAll,
    setReplaceAll,
    rangeFieldErrors,
    setRangeFieldErrors,
    rangeScopeEntries,
  };
}

function useRangeSubmitActions(params: {
  readonly form: ReturnType<typeof useRangeFormInputs>;
  readonly rangePreview: PreviewYahooRangeResponseDto | null;
  readonly selectedRangeRows: readonly YahooRangePreviewRowDto[];
  readonly setRangeApiError: (value: string | null) => void;
  readonly setRangePreview: (value: PreviewYahooRangeResponseDto | null) => void;
  readonly setSelectedRangePeriods: (value: ReadonlySet<string>) => void;
  readonly onImported?: ((summaryMessage: string) => void) | undefined;
  readonly onClose: () => void;
}) {
  const {
    form,
    rangePreview,
    selectedRangeRows,
    setRangeApiError,
    setRangePreview,
    setSelectedRangePeriods,
    onImported,
    onClose,
  } = params;
  const previewRangeMutation = usePreviewYahooRange();
  const applyRangeMutation = useApplyYahooRange();

  async function handlePreviewRange() {
    form.setRangeFieldErrors({});
    setRangeApiError(null);

    const rawInput = buildPreviewRangeInput({
      scope: form.rangeScope,
      instrumentId: form.rangeInstrumentId,
      yahooTicker: form.rangeTicker,
      granularity: form.granularity,
      fromMonth: form.fromMonth,
      toMonth: form.toMonth,
      fromYear: form.fromYear,
      toYear: form.toYear,
    });

    const parsed = PreviewYahooRangeInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      form.setRangeFieldErrors(mapRangeValidationErrors(parsed.error.issues));
      return;
    }

    try {
      const result = await previewRangeMutation.mutateAsync(parsed.data);
      setRangePreview(result);
      setSelectedRangePeriods(
        new Set(
          result.rows
            .filter((row) => row.selectable && row.defaultSelected)
            .map((row) => row.period),
        ),
      );
    } catch (err) {
      setRangePreview(null);
      setSelectedRangePeriods(new Set());
      setRangeApiError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar el histórico en Yahoo Finance.",
      );
    }
  }

  async function handleApplyRange() {
    if (rangePreview === null || selectedRangeRows.length === 0) {
      return;
    }
    setRangeApiError(null);

    const parsedTicker = YahooTickerSchema.safeParse(form.rangeTicker);
    if (!parsedTicker.success) {
      form.setRangeFieldErrors({
        yahooTicker:
          parsedTicker.error.issues[0]?.message ?? "Ticker Yahoo no válido",
      });
      return;
    }

    const payload = buildApplyRangePayload({
      preview: rangePreview,
      yahooTicker: parsedTicker.data,
      saveYahooTicker: form.saveRangeTicker,
      replaceAll: form.replaceAll,
      selectedRows: selectedRangeRows,
    });
    if (payload === null) {
      return;
    }

    try {
      const result = await applyRangeMutation.mutateAsync(payload);
      const unit = result.importedCount === 1 ? "registro" : "registros";
      onImported?.(
        `Integrados ${result.importedCount} ${unit} desde Yahoo Finance para «${rangePreview.instrumentName}».`,
      );
      onClose();
    } catch (err) {
      setRangeApiError(
        err instanceof Error
          ? err.message
          : "No se pudieron integrar los registros de Yahoo Finance.",
      );
    }
  }

  return {
    isPreviewPending: previewRangeMutation.isPending,
    isApplyPending: applyRangeMutation.isPending,
    isRangeBusy: previewRangeMutation.isPending || applyRangeMutation.isPending,
    handlePreviewRange,
    handleApplyRange,
  };
}

export function useYahooRangeImport(params: UseYahooRangeImportParams) {
  const { open, analysisEntries, watchlistEntries, onImported, onClose } =
    params;
  const wasOpenRef = useRef(false);

  const form = useRangeFormInputs(params);
  const [rangeApiError, setRangeApiError] = useState<string | null>(null);
  const [rangePreview, setRangePreview] =
    useState<PreviewYahooRangeResponseDto | null>(null);
  const selection = useRangeSelection(rangePreview);
  const { setSelectedRangePeriods } = selection;

  const actions = useRangeSubmitActions({
    form,
    rangePreview,
    selectedRangeRows: selection.selectedRangeRows,
    setRangeApiError,
    setRangePreview,
    setSelectedRangePeriods,
    onImported,
    onClose,
  });

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) {
      return;
    }
    setRangeApiError(null);
    setRangePreview(null);
    setSelectedRangePeriods(new Set());
  }, [open, setSelectedRangePeriods]);

  const invalidateRangePreview = useCallback(() => {
    setRangeApiError(null);
    setRangePreview(null);
    setSelectedRangePeriods(new Set());
  }, [setSelectedRangePeriods]);

  function handleRangeScopeChange(nextScopeValue: string) {
    if (nextScopeValue !== "analysis" && nextScopeValue !== "watchlist") {
      return;
    }
    form.setRangeScope(nextScopeValue);
    const nextEntries =
      nextScopeValue === "analysis" ? analysisEntries : watchlistEntries;
    const chosen = resolveDefaultInstrument(nextEntries, null);
    form.setRangeInstrumentId(chosen?.id ?? "");
    form.setRangeTicker(chosen?.yahooTicker ?? "");
    form.setRangeFieldErrors({});
    invalidateRangePreview();
  }

  function handleRangeInstrumentChange(nextId: string) {
    form.setRangeInstrumentId(nextId);
    const chosen = form.rangeScopeEntries.find((entry) => entry.id === nextId);
    form.setRangeTicker(chosen?.yahooTicker ?? "");
    form.setRangeFieldErrors({});
    invalidateRangePreview();
  }

  function handleGranularityChange(nextGranularity: MarketDataGranularity) {
    if (nextGranularity === form.granularity) {
      return;
    }
    form.setGranularity(nextGranularity);
    form.setRangeFieldErrors({});
    invalidateRangePreview();
  }

  function handleRangeTickerChange(nextValue: string) {
    form.setRangeTicker(nextValue);
    invalidateRangePreview();
    if (form.rangeFieldErrors.yahooTicker !== undefined) {
      form.setRangeFieldErrors((prev) => ({ ...prev, yahooTicker: undefined }));
    }
  }

  function handleRangeDateChange(bound: "from" | "to", nextValue: string) {
    const isMonthly = form.granularity === "monthly";
    if (bound === "from") {
      if (isMonthly) {
        form.setFromMonth(nextValue);
      } else {
        form.setFromYear(nextValue);
      }
    } else if (isMonthly) {
      form.setToMonth(nextValue);
    } else {
      form.setToYear(nextValue);
    }
    invalidateRangePreview();
    if (form.rangeFieldErrors[bound] !== undefined) {
      form.setRangeFieldErrors((prev) => ({ ...prev, [bound]: undefined }));
    }
  }

  return {
    ...form,
    ...selection,
    ...actions,
    rangeApiError,
    rangePreview,
    handleRangeScopeChange,
    handleRangeInstrumentChange,
    handleGranularityChange,
    handleRangeTickerChange,
    handleRangeDateChange,
  };
}

export type YahooRangeImportController = ReturnType<typeof useYahooRangeImport>;
