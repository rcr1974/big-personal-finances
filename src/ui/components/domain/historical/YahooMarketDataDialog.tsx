import { AlertTriangle, CloudDownload, Search } from "lucide-react";
import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  MarketDataGranularity,
  MarketDataScope,
  ReturnSource,
} from "@/shared/contracts/enums.contract";
import {
  type ApplyYahooRangeInput,
  type PreviewYahooRangeInput,
  PreviewYahooRangeInputSchema,
  type PreviewYahooRangeResponseDto,
  type YahooMonthlyBatchPreviewRowDto,
  type YahooRangePreviewRowDto,
  YahooTickerSchema,
} from "@/shared/contracts/market-data.contract";
import {
  formatBpsToPercent,
  formatDecimalPrice,
  formatYearMonthLong,
} from "@/shared/formatters";
import { useAnalysisInstruments } from "@/ui/api/instruments.api";
import {
  useApplyYahooMonthlyBatch,
  useApplyYahooRange,
  usePreviewYahooMonthlyBatch,
  usePreviewYahooRange,
} from "@/ui/api/market-data.api";
import { useWatchlistInstruments } from "@/ui/api/watchlist.api";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MonthNavigator } from "@/ui/components/MonthNavigator";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import {
  formatIsoDateShortEs,
  getInstrumentIdentifierText,
  getReturnSourceLabel,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { cn } from "@/ui/lib/utils";

export type YahooMarketDataTab = "range" | "monthly_batch";
type BatchScopeFilter = "all" | MarketDataScope;
type ResizeDirection = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

interface ModalSize {
  readonly width: number;
  readonly height: number;
}

const STICKY_TABLE_HEADER_CLASS =
  "bg-surface-subtle [&_th]:sticky [&_th]:top-0 [&_th]:z-20 [&_th]:bg-surface-subtle [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]";
const COMPACT_MODAL_TABLE_CLASS = "[&_th]:px-3.5 [&_td]:px-3.5";

interface CatalogEntry {
  readonly key: string;
  readonly scope: MarketDataScope;
  readonly id: string;
  readonly name: string;
  readonly isin: string | null;
  readonly yahooTicker: string | null;
  readonly isBenchmark: boolean;
}

function getCurrentYearMonthLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

function shiftYearMonthLocal(yearMonth: string, deltaMonths: number): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(yearMonth);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    return yearMonth;
  }
  const year = Number.parseInt(match[1], 10);
  const monthIndex = Number.parseInt(match[2], 10) - 1;
  const totalMonths = year * 12 + monthIndex + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth + 1).padStart(2, "0")}`;
}

function resolveDefaultInstrument(
  entries: readonly CatalogEntry[],
  preferredId: string | null | undefined,
): CatalogEntry | null {
  if (preferredId !== undefined && preferredId !== null) {
    const exact = entries.find((entry) => entry.id === preferredId);
    if (exact !== undefined) {
      return exact;
    }
  }
  const firstNonBenchmark = entries.find((entry) => !entry.isBenchmark);
  return firstNonBenchmark ?? entries[0] ?? null;
}

function formatExistingDbValue(
  hasConflict: boolean,
  existingReturnBps: number | null,
  existingClosePrice: string | null,
  existingSource: ReturnSource | null,
): string {
  if (!hasConflict) {
    return "Sin dato";
  }
  const sourceLabel = getReturnSourceLabel(existingSource);
  if (existingReturnBps !== null) {
    return `${formatBpsToPercent(existingReturnBps, { showSign: true })} · ${sourceLabel}`;
  }
  if (existingClosePrice !== null) {
    return `${formatDecimalPrice(existingClosePrice)} · ${sourceLabel}`;
  }
  return sourceLabel;
}

function renderRangeStatusBadge(
  row: YahooRangePreviewRowDto,
  isSelected: boolean,
) {
  switch (row.status) {
    case "new":
      return <Badge variant="positive">Nuevo</Badge>;
    case "conflict":
      return (
        <Badge variant="warning">
          {isSelected ? "Sobrescribirá" : "Conflicto"}
        </Badge>
      );
    case "no_data":
      return (
        <Badge variant="neutral" title={row.message ?? undefined}>
          Sin datos
        </Badge>
      );
    case "error":
      return (
        <Badge variant="negative" title={row.message ?? undefined}>
          Error
        </Badge>
      );
  }
}

function renderBatchStatusBadge(
  tickerDraft: string,
  previewRow: YahooMonthlyBatchPreviewRowDto | undefined,
  isSelected: boolean,
) {
  if (tickerDraft.trim().length === 0) {
    return <Badge variant="neutral">Sin ticker</Badge>;
  }
  if (previewRow === undefined) {
    return <Badge variant="neutral">Pendiente</Badge>;
  }
  if (previewRow.status === "error") {
    const notFound =
      previewRow.errorMessage?.toLowerCase().includes("no se ha encontrado") ===
      true;
    return (
      <Badge variant="negative" title={previewRow.errorMessage ?? undefined}>
        {notFound ? "Ticker no encontrado" : "Error"}
      </Badge>
    );
  }
  if (previewRow.status === "no_data") {
    return (
      <Badge variant="neutral" title={previewRow.errorMessage ?? undefined}>
        Sin datos
      </Badge>
    );
  }
  if (previewRow.isNonEurCurrency && !isSelected) {
    return (
      <Badge variant="warning">
        Divisa {previewRow.currency ?? "no EUR"}
      </Badge>
    );
  }
  if (previewRow.status === "conflict") {
    return (
      <Badge variant="warning">
        {isSelected ? "Sobrescribirá" : "Conflicto"}
      </Badge>
    );
  }
  return <Badge variant="positive">Nuevo</Badge>;
}

export interface YahooMarketDataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultScope?: MarketDataScope;
  defaultInstrumentId?: string | null;
  defaultTab?: YahooMarketDataTab;
  onImported?: (summaryMessage: string) => void;
}

export function YahooMarketDataDialog({
  open,
  onOpenChange,
  defaultScope = "analysis",
  defaultInstrumentId = null,
  defaultTab = "range",
  onImported,
}: YahooMarketDataDialogProps) {
  const scopeSelectId = useId();
  const instrumentSelectId = useId();
  const tickerInputId = useId();
  const saveTickerCheckboxId = useId();
  const fromInputId = useId();
  const toInputId = useId();
  const replaceAllCheckboxId = useId();
  const batchSaveTickersId = useId();

  const wasOpenRef = useRef(false);
  const rangeInitializedRef = useRef(false);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const [modalSize, setModalSize] = useState<ModalSize | null>(null);

  const currentYm = useMemo(() => getCurrentYearMonthLocal(), []);
  const currentYear = useMemo(
    () => Number.parseInt(currentYm.slice(0, 4), 10),
    [currentYm],
  );

  // Queries de catálogo (ambos ámbitos)
  const analysisQuery = useAnalysisInstruments({ enabled: open });
  const watchlistQuery = useWatchlistInstruments({ enabled: open });

  // Mutaciones Market Data
  const previewRangeMutation = usePreviewYahooRange();
  const applyRangeMutation = useApplyYahooRange();
  const previewBatchMutation = usePreviewYahooMonthlyBatch();
  const applyBatchMutation = useApplyYahooMonthlyBatch();

  const analysisEntries = useMemo<CatalogEntry[]>(
    () =>
      (analysisQuery.data?.instruments ?? []).map((inst) => ({
        key: `analysis::${inst.id}`,
        scope: "analysis",
        id: inst.id,
        name: inst.name,
        isin: getInstrumentIdentifierText(inst),
        yahooTicker: inst.yahooTicker,
        isBenchmark: inst.isBenchmark,
      })),
    [analysisQuery.data?.instruments],
  );

  const watchlistEntries = useMemo<CatalogEntry[]>(
    () =>
      (watchlistQuery.data?.instruments ?? []).map((inst) => ({
        key: `watchlist::${inst.id}`,
        scope: "watchlist",
        id: inst.id,
        name: inst.name,
        isin: getInstrumentIdentifierText(inst),
        yahooTicker: inst.yahooTicker,
        isBenchmark: inst.isBenchmark,
      })),
    [watchlistQuery.data?.instruments],
  );

  const allCatalogEntries = useMemo<CatalogEntry[]>(
    () => [...analysisEntries, ...watchlistEntries],
    [analysisEntries, watchlistEntries],
  );

  // Estado general de pestañas
  const [activeTab, setActiveTab] = useState<YahooMarketDataTab>(defaultTab);

  // Estado Pestaña 1 — Histórico por rango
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

  const [rangeFieldErrors, setRangeFieldErrors] = useState<{
    yahooTicker?: string | undefined;
    from?: string | undefined;
    to?: string | undefined;
    general?: string | undefined;
  }>({});
  const [rangeApiError, setRangeApiError] = useState<string | null>(null);
  const [rangePreview, setRangePreview] =
    useState<PreviewYahooRangeResponseDto | null>(null);
  const [selectedRangePeriods, setSelectedRangePeriods] = useState<
    ReadonlySet<string>
  >(() => new Set());

  // Estado Pestaña 2 — Actualización mensual (lote)
  const [batchMonth, setBatchMonth] = useState<string>(() =>
    shiftYearMonthLocal(currentYm, -1),
  );
  const [batchScopeFilter, setBatchScopeFilter] =
    useState<BatchScopeFilter>("all");
  const [batchTickersByKey, setBatchTickersByKey] = useState<
    Readonly<Record<string, string>>
  >({});
  const [batchInvalidKeys, setBatchInvalidKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [batchValidationError, setBatchValidationError] = useState<
    string | null
  >(null);
  const [batchApiError, setBatchApiError] = useState<string | null>(null);
  const [batchRowsByKey, setBatchRowsByKey] = useState<
    ReadonlyMap<string, YahooMonthlyBatchPreviewRowDto>
  >(() => new Map());
  const [selectedBatchKeys, setSelectedBatchKeys] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [saveBatchTickers, setSaveBatchTickers] = useState<boolean>(true);

  const rangeScopeEntries = useMemo(
    () => (rangeScope === "analysis" ? analysisEntries : watchlistEntries),
    [rangeScope, analysisEntries, watchlistEntries],
  );

  // Reiniciar estado únicamente en la transición closed -> open
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) {
      return;
    }

    rangeInitializedRef.current = false;
    setModalSize(null);
    setActiveTab(defaultTab);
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
    setRangeApiError(null);
    setRangePreview(null);
    setSelectedRangePeriods(new Set());

    setBatchMonth(shiftYearMonthLocal(currentYm, -1));
    setBatchScopeFilter("all");
    setBatchTickersByKey({});
    setBatchInvalidKeys(new Set());
    setBatchValidationError(null);
    setBatchApiError(null);
    setBatchRowsByKey(new Map());
    setSelectedBatchKeys(new Set());
    setSaveBatchTickers(true);
  }, [open, defaultScope, defaultTab, currentYm, currentYear]);

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
      resizeCleanupRef.current = null;
    };
  }, []);

  function handleStartResize(
    direction: ResizeDirection,
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    event.preventDefault();
    event.stopPropagation();

    const element = dialogContentRef.current;
    if (element === null) {
      return;
    }

    resizeCleanupRef.current?.();

    const rect = element.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth = rect.width;
    const startHeight = rect.height;

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (
        !Number.isFinite(moveEvent.clientX) ||
        !Number.isFinite(moveEvent.clientY)
      ) {
        return;
      }
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      const maxWidth = Math.max(320, window.innerWidth - 32);
      const maxHeight = Math.max(320, window.innerHeight - 32);
      const minWidth = Math.min(560, maxWidth);
      const minHeight = Math.min(420, maxHeight);

      let nextWidth = startWidth;
      let nextHeight = startHeight;

      // El diálogo permanece centrado (-translate-x-1/2 -translate-y-1/2),
      // por lo que expandir un borde dx desplaza ambos lados y requiere 2*dx para seguir el cursor 1:1.
      if (direction.includes("e")) {
        nextWidth = startWidth + dx * 2;
      } else if (direction.includes("w")) {
        nextWidth = startWidth - dx * 2;
      }

      if (direction.includes("s")) {
        nextHeight = startHeight + dy * 2;
      } else if (direction.includes("n")) {
        nextHeight = startHeight - dy * 2;
      }

      setModalSize({
        width: Math.round(Math.min(maxWidth, Math.max(minWidth, nextWidth))),
        height: Math.round(
          Math.min(maxHeight, Math.max(minHeight, nextHeight)),
        ),
      });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
      resizeCleanupRef.current = null;
    };

    resizeCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", cleanup);
    window.addEventListener("pointercancel", cleanup);
  }

  // Inicializar instrumento y ticker de Pestaña 1 cuando llegan los datos del catálogo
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

  // Rellenar mapa inicial de tickers para el lote mensual sin pisar ediciones del usuario
  useEffect(() => {
    if (!open || allCatalogEntries.length === 0) {
      return;
    }
    setBatchTickersByKey((prev) => {
      let changed = false;
      const next: Record<string, string> = { ...prev };
      for (const entry of allCatalogEntries) {
        if (next[entry.key] === undefined) {
          next[entry.key] = entry.yahooTicker ?? "";
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [open, allCatalogEntries]);

  const isRangeBusy =
    previewRangeMutation.isPending || applyRangeMutation.isPending;
  const isBatchBusy =
    previewBatchMutation.isPending || applyBatchMutation.isPending;
  const isBusy = isRangeBusy || isBatchBusy;
  const isCatalogLoading =
    (analysisQuery.isLoading && analysisQuery.data === undefined) ||
    (watchlistQuery.isLoading && watchlistQuery.data === undefined);
  const catalogError =
    analysisQuery.isError || watchlistQuery.isError
      ? analysisQuery.error instanceof Error
        ? analysisQuery.error.message
        : watchlistQuery.error instanceof Error
          ? watchlistQuery.error.message
          : "No se pudo cargar el catálogo de instrumentos."
      : null;

  function invalidateRangePreview() {
    setRangeApiError(null);
    setRangePreview(null);
    setSelectedRangePeriods(new Set());
  }

  function handleRangeScopeChange(nextScopeValue: string) {
    if (nextScopeValue !== "analysis" && nextScopeValue !== "watchlist") {
      return;
    }
    setRangeScope(nextScopeValue);
    const nextEntries =
      nextScopeValue === "analysis" ? analysisEntries : watchlistEntries;
    const chosen = resolveDefaultInstrument(nextEntries, null);
    setRangeInstrumentId(chosen?.id ?? "");
    setRangeTicker(chosen?.yahooTicker ?? "");
    setRangeFieldErrors({});
    invalidateRangePreview();
  }

  function handleRangeInstrumentChange(nextId: string) {
    setRangeInstrumentId(nextId);
    const chosen = rangeScopeEntries.find((entry) => entry.id === nextId);
    setRangeTicker(chosen?.yahooTicker ?? "");
    setRangeFieldErrors({});
    invalidateRangePreview();
  }

  function handleGranularityChange(nextGranularity: MarketDataGranularity) {
    if (nextGranularity === granularity) {
      return;
    }
    setGranularity(nextGranularity);
    setRangeFieldErrors({});
    invalidateRangePreview();
  }

  async function handlePreviewRange() {
    setRangeFieldErrors({});
    setRangeApiError(null);

    let rawInput: PreviewYahooRangeInput;
    if (granularity === "monthly") {
      rawInput = {
        scope: rangeScope,
        instrumentId: rangeInstrumentId,
        yahooTicker: rangeTicker,
        granularity: "monthly",
        fromMonth: fromMonth.trim(),
        toMonth: toMonth.trim(),
      };
    } else {
      const parsedFromYear = Number(fromYear.trim());
      const parsedToYear = Number(toYear.trim());
      rawInput = {
        scope: rangeScope,
        instrumentId: rangeInstrumentId,
        yahooTicker: rangeTicker,
        granularity: "annual",
        fromYear: Number.isInteger(parsedFromYear) ? parsedFromYear : -1,
        toYear: Number.isInteger(parsedToYear) ? parsedToYear : -1,
      };
    }

    const parsed = PreviewYahooRangeInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const nextErrors: {
        yahooTicker?: string | undefined;
        from?: string | undefined;
        to?: string | undefined;
        general?: string | undefined;
      } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "yahooTicker" && nextErrors.yahooTicker === undefined) {
          nextErrors.yahooTicker = issue.message;
        } else if (
          (key === "fromMonth" || key === "fromYear") &&
          nextErrors.from === undefined
        ) {
          nextErrors.from = issue.message;
        } else if (
          (key === "toMonth" || key === "toYear") &&
          nextErrors.to === undefined
        ) {
          nextErrors.to = issue.message;
        } else if (nextErrors.general === undefined) {
          nextErrors.general = issue.message;
        }
      }
      setRangeFieldErrors(nextErrors);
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

  function handleToggleRangeRow(period: string, checked: boolean) {
    setSelectedRangePeriods((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(period);
      } else {
        next.delete(period);
      }
      return next;
    });
  }

  function handleRangeSelectOnlyNew() {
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
  }

  function handleRangeSelectAll() {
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
  }

  function handleRangeClearSelection() {
    setSelectedRangePeriods(new Set());
  }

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

  async function handleApplyRange() {
    if (rangePreview === null || selectedRangeRows.length === 0) {
      return;
    }
    setRangeApiError(null);

    const parsedTicker = YahooTickerSchema.safeParse(rangeTicker);
    if (!parsedTicker.success) {
      setRangeFieldErrors({
        yahooTicker:
          parsedTicker.error.issues[0]?.message ?? "Ticker Yahoo no válido",
      });
      return;
    }

    let payload: ApplyYahooRangeInput;
    if (rangePreview.granularity === "monthly") {
      payload = {
        scope: rangePreview.scope,
        instrumentId: rangePreview.instrumentId,
        yahooTicker: parsedTicker.data,
        saveYahooTicker: saveRangeTicker,
        granularity: "monthly",
        replaceAll,
        entries: selectedRangeRows.map((row) => ({
          yearMonth: row.period,
          closePrice: row.closePrice,
          returnBps: row.returnBps,
        })),
      };
    } else {
      const annualEntries = selectedRangeRows
        .filter((row) => row.returnBps !== null)
        .map((row) => ({
          year: Number.parseInt(row.period, 10),
          returnBps: row.returnBps ?? 0,
        }));
      if (annualEntries.length === 0) {
        return;
      }
      payload = {
        scope: rangePreview.scope,
        instrumentId: rangePreview.instrumentId,
        yahooTicker: parsedTicker.data,
        saveYahooTicker: saveRangeTicker,
        granularity: "annual",
        replaceAll,
        entries: annualEntries,
      };
    }

    try {
      const result = await applyRangeMutation.mutateAsync(payload);
      const unit = result.importedCount === 1 ? "registro" : "registros";
      onImported?.(
        `Integrados ${result.importedCount} ${unit} desde Yahoo Finance para «${rangePreview.instrumentName}».`,
      );
      onOpenChange(false);
    } catch (err) {
      setRangeApiError(
        err instanceof Error
          ? err.message
          : "No se pudieron integrar los registros de Yahoo Finance.",
      );
    }
  }

  // --- Lógica Pestaña 2: Lote mensual ---
  const visibleBatchEntries = useMemo(() => {
    if (batchScopeFilter === "analysis") {
      return analysisEntries;
    }
    if (batchScopeFilter === "watchlist") {
      return watchlistEntries;
    }
    return allCatalogEntries;
  }, [batchScopeFilter, analysisEntries, watchlistEntries, allCatalogEntries]);

  const visibleEntriesWithTicker = useMemo(
    () =>
      visibleBatchEntries.filter(
        (entry) => (batchTickersByKey[entry.key] ?? "").trim().length > 0,
      ),
    [visibleBatchEntries, batchTickersByKey],
  );

  function handleBatchMonthChange(nextMonth: string) {
    setBatchMonth(nextMonth);
    setBatchValidationError(null);
    setBatchApiError(null);
    setBatchRowsByKey(new Map());
    setSelectedBatchKeys(new Set());
  }

  function handleBatchTickerChange(entryKey: string, nextValue: string) {
    setBatchTickersByKey((prev) => ({
      ...prev,
      [entryKey]: nextValue,
    }));
    setBatchInvalidKeys((prev) => {
      if (!prev.has(entryKey)) {
        return prev;
      }
      const next = new Set(prev);
      next.delete(entryKey);
      return next;
    });
    setBatchValidationError(null);
    // Invalidar preview previo de esta fila para evitar aplicar datos desalineados con el ticker
    setBatchRowsByKey((prev) => {
      if (!prev.has(entryKey)) {
        return prev;
      }
      const next = new Map(prev);
      next.delete(entryKey);
      return next;
    });
    setSelectedBatchKeys((prev) => {
      if (!prev.has(entryKey)) {
        return prev;
      }
      const next = new Set(prev);
      next.delete(entryKey);
      return next;
    });
  }

  async function handlePreviewMonthlyBatch() {
    setBatchValidationError(null);
    setBatchApiError(null);

    if (batchMonth > currentYm) {
      setBatchValidationError(
        "No se pueden consultar meses futuros posteriores al mes en curso.",
      );
      return;
    }

    if (visibleEntriesWithTicker.length === 0) {
      setBatchValidationError(
        "Añade al menos un ticker de Yahoo Finance para consultar este mes.",
      );
      return;
    }

    if (visibleEntriesWithTicker.length > 50) {
      setBatchValidationError(
        "Máximo 50 instrumentos por consulta en lote. Filtra por Análisis o Watchlist.",
      );
      return;
    }

    const invalidKeys = new Set<string>();
    const validItems: Array<{
      scope: MarketDataScope;
      instrumentId: string;
      yahooTicker: string;
    }> = [];

    for (const entry of visibleEntriesWithTicker) {
      const rawTicker = batchTickersByKey[entry.key] ?? "";
      const parsed = YahooTickerSchema.safeParse(rawTicker);
      if (!parsed.success) {
        invalidKeys.add(entry.key);
      } else {
        validItems.push({
          scope: entry.scope,
          instrumentId: entry.id,
          yahooTicker: parsed.data,
        });
      }
    }

    if (invalidKeys.size > 0) {
      setBatchInvalidKeys(invalidKeys);
      setBatchValidationError(
        "Revisa el formato de los tickers marcados en rojo (ej. VWCE.DE o 0P00000RQC.F).",
      );
      return;
    }

    setBatchInvalidKeys(new Set());

    try {
      const result = await previewBatchMutation.mutateAsync({
        yearMonth: batchMonth,
        items: validItems,
      });

      const nextMap = new Map<string, YahooMonthlyBatchPreviewRowDto>();
      const nextSelected = new Set<string>();
      for (const row of result.rows) {
        const key = `${row.scope}::${row.instrumentId}`;
        nextMap.set(key, row);
        if (row.selectable && row.defaultSelected) {
          nextSelected.add(key);
        }
      }

      setBatchRowsByKey(nextMap);
      setSelectedBatchKeys(nextSelected);
    } catch (err) {
      setBatchApiError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar el lote mensual en Yahoo Finance.",
      );
    }
  }

  function handleToggleBatchRow(entryKey: string, checked: boolean) {
    setSelectedBatchKeys((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(entryKey);
      } else {
        next.delete(entryKey);
      }
      return next;
    });
  }

  function handleBatchSelectOnlyNew() {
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
  }

  function handleBatchSelectAll() {
    const next = new Set<string>();
    for (const entry of visibleBatchEntries) {
      const row = batchRowsByKey.get(entry.key);
      if (row !== undefined && row.selectable) {
        next.add(entry.key);
      }
    }
    setSelectedBatchKeys(next);
  }

  function handleBatchClearSelection() {
    setSelectedBatchKeys(new Set());
  }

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

  const visibleBatchNonEurCount = useMemo(() => {
    let count = 0;
    for (const entry of visibleBatchEntries) {
      if (batchRowsByKey.get(entry.key)?.isNonEurCurrency === true) {
        count += 1;
      }
    }
    return count;
  }, [visibleBatchEntries, batchRowsByKey]);

  const selectedBatchAnalysisCount = useMemo(
    () => selectedBatchRows.filter((row) => row.scope === "analysis").length,
    [selectedBatchRows],
  );
  const selectedBatchWatchlistCount = useMemo(
    () => selectedBatchRows.filter((row) => row.scope === "watchlist").length,
    [selectedBatchRows],
  );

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
      onOpenChange(false);
    } catch (err) {
      setBatchApiError(
        err instanceof Error
          ? err.message
          : "No se pudieron integrar las actualizaciones mensuales.",
      );
    }
  }

  const hasBatchPreview = batchRowsByKey.size > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isBusy && !nextOpen) {
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        ref={dialogContentRef}
        style={
          modalSize !== null
            ? {
                width: `${modalSize.width}px`,
                height: `${modalSize.height}px`,
                maxWidth: "calc(100vw - 2rem)",
                maxHeight: "calc(100vh - 2rem)",
              }
            : undefined
        }
        className="flex max-h-[90vh] max-w-4xl flex-col gap-0 overflow-hidden p-0"
      >
        {/* Cabecera fija con selector de pestañas segmentadas */}
        <DialogHeader className="space-y-3 border-b border-border px-6 py-5">
          <div className="space-y-1">
            <DialogTitle>Importar datos desde Yahoo Finance</DialogTitle>
            <DialogDescription>
              {activeTab === "range"
                ? "Consulta series históricas puras para instrumentos de Análisis y Watchlist. No afecta a tu patrimonio ni a tus valoraciones."
                : "Actualiza en un solo paso el cierre del último día hábil del mes para tus instrumentos de Análisis y Watchlist."}
            </DialogDescription>
          </div>

          <div
            role="tablist"
            aria-label="Modo de importación desde Yahoo Finance"
            className="inline-flex w-fit items-center gap-1 rounded-control border border-border bg-surface-subtle p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "range"}
              disabled={isBusy}
              onClick={() => setActiveTab("range")}
              className={cn(
                "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                activeTab === "range"
                  ? "bg-brand-soft text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              Histórico por rango
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "monthly_batch"}
              disabled={isBusy}
              onClick={() => setActiveTab("monthly_batch")}
              className={cn(
                "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                activeTab === "monthly_batch"
                  ? "bg-brand-soft text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              Actualización mensual (lote)
            </button>
          </div>
        </DialogHeader>

        {/* Cuerpo scrollable */}
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-6 py-5",
            modalSize !== null ? "flex flex-col gap-4" : "space-y-4",
          )}
        >
          {catalogError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo cargar el catálogo de instrumentos"
              message={catalogError}
              onRetry={() => {
                void Promise.all([
                  analysisQuery.refetch(),
                  watchlistQuery.refetch(),
                ]);
              }}
            />
          )}

          {activeTab === "range" ? (
            <>
              {/* Tarjeta de filtros de rango */}
              <div className="shrink-0 space-y-4 rounded-card border border-border bg-surface-subtle/40 p-4">
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
                  <div className="space-y-1.5 md:col-span-3">
                    <label
                      htmlFor={scopeSelectId}
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Ámbito
                    </label>
                    <Select
                      value={rangeScope}
                      onValueChange={handleRangeScopeChange}
                      disabled={isBusy}
                    >
                      <SelectTrigger id={scopeSelectId}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="analysis">
                          Análisis (Cartera)
                        </SelectItem>
                        <SelectItem value="watchlist">Watchlist</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5 md:col-span-5">
                    <label
                      htmlFor={instrumentSelectId}
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Instrumento
                    </label>
                    <Select
                      value={rangeInstrumentId}
                      onValueChange={handleRangeInstrumentChange}
                      disabled={
                        isBusy ||
                        isCatalogLoading ||
                        rangeScopeEntries.length === 0
                      }
                    >
                      <SelectTrigger
                        id={instrumentSelectId}
                        className="min-w-0 [&>span]:truncate"
                      >
                        <SelectValue
                          placeholder={
                            isCatalogLoading
                              ? "Cargando instrumentos..."
                              : "Selecciona un instrumento"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {rangeScopeEntries.map((entry) => (
                          <SelectItem key={entry.id} value={entry.id}>
                            {entry.name}
                            {entry.isin !== null ? ` · ${entry.isin}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5 md:col-span-4">
                    <label
                      htmlFor={tickerInputId}
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Ticker Yahoo Finance
                    </label>
                    <Input
                      id={tickerInputId}
                      value={rangeTicker}
                      onChange={(event) => {
                        setRangeTicker(event.target.value);
                        invalidateRangePreview();
                        if (rangeFieldErrors.yahooTicker !== undefined) {
                          setRangeFieldErrors((prev) => ({
                            ...prev,
                            yahooTicker: undefined,
                          }));
                        }
                      }}
                      placeholder="Ej. VWCE.DE"
                      maxLength={24}
                      disabled={isBusy}
                      className="font-mono uppercase"
                      aria-invalid={
                        rangeFieldErrors.yahooTicker !== undefined
                          ? "true"
                          : undefined
                      }
                      aria-describedby={
                        rangeFieldErrors.yahooTicker !== undefined
                          ? `${tickerInputId}-error`
                          : undefined
                      }
                    />
                    {rangeFieldErrors.yahooTicker !== undefined && (
                      <p
                        id={`${tickerInputId}-error`}
                        role="alert"
                        className="text-xs text-negative"
                      >
                        {rangeFieldErrors.yahooTicker}
                      </p>
                    )}
                    <label
                      htmlFor={saveTickerCheckboxId}
                      className="flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-ink-secondary select-none"
                    >
                      <input
                        id={saveTickerCheckboxId}
                        type="checkbox"
                        checked={saveRangeTicker}
                        onChange={(event) =>
                          setSaveRangeTicker(event.target.checked)
                        }
                        disabled={isBusy}
                        className="h-3.5 w-3.5 rounded-xs border-border-strong accent-brand"
                      />
                      <span>Guardar ticker en la ficha del instrumento</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3 border-t border-border/70 pt-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-ink-secondary">
                        Granularidad
                      </span>
                      <div
                        role="group"
                        aria-label="Granularidad de consulta"
                        className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface p-0.5"
                      >
                        <button
                          type="button"
                          aria-pressed={granularity === "monthly"}
                          disabled={isBusy}
                          onClick={() => handleGranularityChange("monthly")}
                          className={cn(
                            "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors duration-150",
                            granularity === "monthly"
                              ? "bg-brand-soft text-brand"
                              : "text-ink-secondary hover:text-ink-primary",
                          )}
                        >
                          Mensual
                        </button>
                        <button
                          type="button"
                          aria-pressed={granularity === "annual"}
                          disabled={isBusy}
                          onClick={() => handleGranularityChange("annual")}
                          className={cn(
                            "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors duration-150",
                            granularity === "annual"
                              ? "bg-brand-soft text-brand"
                              : "text-ink-secondary hover:text-ink-primary",
                          )}
                        >
                          Anual
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={fromInputId}
                        className="block text-xs font-medium text-ink-secondary"
                      >
                        Desde
                      </label>
                      <Input
                        id={fromInputId}
                        type="text"
                        inputMode="numeric"
                        value={granularity === "monthly" ? fromMonth : fromYear}
                        onChange={(event) => {
                          if (granularity === "monthly") {
                            setFromMonth(event.target.value);
                          } else {
                            setFromYear(event.target.value);
                          }
                          invalidateRangePreview();
                          if (rangeFieldErrors.from !== undefined) {
                            setRangeFieldErrors((prev) => ({
                              ...prev,
                              from: undefined,
                            }));
                          }
                        }}
                        placeholder={
                          granularity === "monthly" ? "2025-07" : "2020"
                        }
                        maxLength={granularity === "monthly" ? 7 : 4}
                        disabled={isBusy}
                        className="w-28 tabular-nums"
                        aria-invalid={
                          rangeFieldErrors.from !== undefined
                            ? "true"
                            : undefined
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={toInputId}
                        className="block text-xs font-medium text-ink-secondary"
                      >
                        Hasta
                      </label>
                      <Input
                        id={toInputId}
                        type="text"
                        inputMode="numeric"
                        value={granularity === "monthly" ? toMonth : toYear}
                        onChange={(event) => {
                          if (granularity === "monthly") {
                            setToMonth(event.target.value);
                          } else {
                            setToYear(event.target.value);
                          }
                          invalidateRangePreview();
                          if (rangeFieldErrors.to !== undefined) {
                            setRangeFieldErrors((prev) => ({
                              ...prev,
                              to: undefined,
                            }));
                          }
                        }}
                        placeholder={
                          granularity === "monthly" ? "2026-01" : "2025"
                        }
                        maxLength={granularity === "monthly" ? 7 : 4}
                        disabled={isBusy}
                        className="w-28 tabular-nums"
                        aria-invalid={
                          rangeFieldErrors.to !== undefined ? "true" : undefined
                        }
                      />
                    </div>
                  </div>

                  <Button
                    type="button"
                    disabled={isBusy || rangeInstrumentId.length === 0}
                    onClick={() => {
                      void handlePreviewRange();
                    }}
                  >
                    <CloudDownload className="h-4 w-4" />
                    {previewRangeMutation.isPending
                      ? "Consultando..."
                      : "Consultar Yahoo"}
                  </Button>
                </div>

                {(rangeFieldErrors.from !== undefined ||
                  rangeFieldErrors.to !== undefined ||
                  rangeFieldErrors.general !== undefined) && (
                  <p role="alert" className="text-xs text-negative">
                    {rangeFieldErrors.from ??
                      rangeFieldErrors.to ??
                      rangeFieldErrors.general}
                  </p>
                )}
              </div>

              {/* Estado Error API */}
              {rangeApiError !== null && (
                <InlineBanner
                  variant="error"
                  title="Error al consultar Yahoo Finance"
                  message={rangeApiError}
                  onRetry={() => {
                    void handlePreviewRange();
                  }}
                />
              )}

              {/* Estado Loading */}
              {previewRangeMutation.isPending ? (
                <div
                  role="status"
                  aria-label="Consultando serie histórica en Yahoo Finance"
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between gap-4">
                    <Skeleton className="h-5 w-72" />
                    <Skeleton className="h-4 w-56" />
                  </div>
                  <TableSkeleton rows={5} columns={6} />
                </div>
              ) : rangePreview !== null ? (
                <>
                  {/* Metadatos Yahoo */}
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-primary">
                        {rangePreview.meta.symbol}
                        {rangePreview.meta.shortName !== null
                          ? ` · ${rangePreview.meta.shortName}`
                          : ""}
                        {rangePreview.meta.exchangeName !== null
                          ? ` (${rangePreview.meta.exchangeName})`
                          : ""}
                      </span>
                      <Badge
                        variant={
                          rangePreview.meta.isNonEurCurrency
                            ? "warning"
                            : "neutral"
                        }
                      >
                        Divisa: {rangePreview.meta.currency ?? "N/D"}
                      </Badge>
                    </div>
                    <span className="text-ink-muted">
                      Precio: Cierre ajustado (Adj Close · último día hábil{" "}
                      {rangePreview.granularity === "monthly"
                        ? "del mes"
                        : "del año"}
                      )
                    </span>
                  </div>

                  {/* Banners amarillos no bloqueantes (divisa ≠ EUR / conflictos) */}
                  {rangePreview.warnings.length > 0 && (
                    <div
                      role="status"
                      className="flex shrink-0 items-start gap-2.5 rounded-control border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs text-warning-ink"
                    >
                      <AlertTriangle
                        aria-hidden="true"
                        className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                      />
                      <div className="space-y-1">
                        {rangePreview.warnings.map((warning) => (
                          <p key={warning}>{warning}</p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Contadores y accesos rápidos */}
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="positive" className="tabular-nums">
                        {rangePreview.newCount}{" "}
                        {rangePreview.newCount === 1 ? "nuevo" : "nuevos"}
                      </Badge>
                      {rangePreview.conflictCount > 0 && (
                        <Badge variant="warning" className="tabular-nums">
                          {rangePreview.conflictCount}{" "}
                          {rangePreview.conflictCount === 1
                            ? "conflicto"
                            : "conflictos"}
                        </Badge>
                      )}
                      {rangePreview.partialCount > 0 && (
                        <Badge variant="neutral" className="tabular-nums">
                          {rangePreview.partialCount}{" "}
                          {rangePreview.granularity === "monthly"
                            ? rangePreview.partialCount === 1
                              ? "mes en curso"
                              : "meses en curso"
                            : "año en curso"}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs font-medium">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleRangeSelectOnlyNew}
                        className="cursor-pointer text-action hover:underline disabled:opacity-50"
                      >
                        Solo nuevos
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleRangeSelectAll}
                        className="cursor-pointer text-action hover:underline disabled:opacity-50"
                      >
                        Marcar todos
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleRangeClearSelection}
                        className="cursor-pointer text-ink-secondary hover:text-ink-primary hover:underline disabled:opacity-50"
                      >
                        Desmarcar
                      </button>
                    </div>
                  </div>

                  {/* Tabla scrollable con checkbox por fila */}
                  {rangePreview.rows.length === 0 ? (
                    <EmptyState
                      icon={<Search className="h-5 w-5" />}
                      title="Yahoo Finance no devolvió cotizaciones válidas"
                      description="Comprueba el ticker y el rango de fechas solicitado."
                    />
                  ) : (
                    <div
                      className={cn(
                        "overflow-auto rounded-card border border-border bg-surface",
                        modalSize !== null
                          ? "min-h-[200px] flex-1"
                          : "max-h-72",
                      )}
                    >
                      <DataTable
                        aria-label="Vista previa histórica de Yahoo Finance"
                        className={COMPACT_MODAL_TABLE_CLASS}
                      >
                        <DataTableHeader className={STICKY_TABLE_HEADER_CLASS}>
                          <DataTableRow hoverable={false}>
                            <DataTableHead className="w-10">
                              <span className="sr-only">Seleccionar</span>
                            </DataTableHead>
                            <DataTableHead>
                              {rangePreview.granularity === "monthly"
                                ? "Período"
                                : "Año"}
                            </DataTableHead>
                            <DataTableHead>Último día hábil</DataTableHead>
                            <DataTableHead align="right">
                              Cierre (Adj Close)
                            </DataTableHead>
                            <DataTableHead align="right">
                              % var. nuevo
                            </DataTableHead>
                            <DataTableHead align="right">
                              Dato actual en BD
                            </DataTableHead>
                            <DataTableHead align="right">Estado</DataTableHead>
                          </DataTableRow>
                        </DataTableHeader>
                        <DataTableBody>
                          {rangePreview.rows.map((row) => {
                            const isSelected = selectedRangePeriods.has(
                              row.period,
                            );
                            const periodLabel =
                              rangePreview.granularity === "monthly"
                                ? formatYearMonthLong(row.period)
                                : row.period;

                            return (
                              <DataTableRow key={row.period}>
                                <DataTableCell className="py-2.5">
                                  <input
                                    type="checkbox"
                                    aria-label={`Seleccionar ${periodLabel}`}
                                    checked={isSelected}
                                    disabled={!row.selectable || isBusy}
                                    onChange={(event) =>
                                      handleToggleRangeRow(
                                        row.period,
                                        event.target.checked,
                                      )
                                    }
                                    className="h-4 w-4 rounded-xs border-border-strong accent-brand disabled:opacity-40"
                                  />
                                </DataTableCell>
                                <DataTableCell className="py-2.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium text-ink-primary tabular-nums">
                                      {periodLabel}
                                    </span>
                                    {row.isPartialPeriod && (
                                      <Badge variant="neutral">En curso</Badge>
                                    )}
                                  </div>
                                </DataTableCell>
                                <DataTableCell className="py-2.5 text-ink-secondary tabular-nums">
                                  {formatIsoDateShortEs(row.lastTradingDate)}
                                </DataTableCell>
                                <DataTableCell
                                  align="right"
                                  className="py-2.5 font-medium text-ink-primary tabular-nums"
                                >
                                  {formatDecimalPrice(row.closePrice)}
                                </DataTableCell>
                                <DataTableCell
                                  align="right"
                                  className={cn(
                                    "py-2.5 font-semibold tabular-nums",
                                    getReturnToneClass(row.returnBps),
                                  )}
                                >
                                  {formatBpsToPercent(row.returnBps, {
                                    showSign: true,
                                  })}
                                </DataTableCell>
                                <DataTableCell
                                  align="right"
                                  className="py-2.5 text-xs text-ink-secondary tabular-nums"
                                >
                                  {formatExistingDbValue(
                                    row.hasConflict,
                                    row.existingReturnBps,
                                    row.existingClosePrice,
                                    row.existingSource,
                                  )}
                                </DataTableCell>
                                <DataTableCell
                                  align="right"
                                  className="py-2.5"
                                >
                                  {renderRangeStatusBadge(row, isSelected)}
                                </DataTableCell>
                              </DataTableRow>
                            );
                          })}
                        </DataTableBody>
                      </DataTable>
                    </div>
                  )}
                </>
              ) : (
                <EmptyState
                  icon={<CloudDownload className="h-5 w-5" />}
                  title={
                    rangeScopeEntries.length === 0 && !isCatalogLoading
                      ? "No hay instrumentos en este ámbito"
                      : "Consulta una serie histórica para previsualizarla"
                  }
                  description={
                    rangeScopeEntries.length === 0 && !isCatalogLoading
                      ? "Crea primero un instrumento en Análisis o Watchlist para poder importar datos desde Yahoo Finance."
                      : "Indica el ticker de Yahoo Finance y el rango deseado, luego pulsa «Consultar Yahoo» para revisar conflictos antes de integrar."
                  }
                />
              )}
            </>
          ) : (
            <>
              {/* Pestaña 2 — Barra superior de lote mensual */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface-subtle/40 p-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <MonthNavigator
                    value={batchMonth}
                    onChange={handleBatchMonthChange}
                    disabled={isBusy}
                  />

                  <div
                    role="group"
                    aria-label="Filtrar lote por ámbito"
                    className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface p-0.5"
                  >
                    {(
                      [
                        {
                          value: "all",
                          label: `Todos (${allCatalogEntries.length})`,
                        },
                        {
                          value: "analysis",
                          label: `Análisis (${analysisEntries.length})`,
                        },
                        {
                          value: "watchlist",
                          label: `Watchlist (${watchlistEntries.length})`,
                        },
                      ] as const
                    ).map((option) => {
                      const active = batchScopeFilter === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={active}
                          disabled={isBusy}
                          onClick={() => setBatchScopeFilter(option.value)}
                          className={cn(
                            "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium tabular-nums transition-colors duration-150",
                            active
                              ? "bg-brand-soft text-brand"
                              : "text-ink-secondary hover:text-ink-primary",
                          )}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Button
                  type="button"
                  disabled={isBusy || visibleEntriesWithTicker.length === 0}
                  onClick={() => {
                    void handlePreviewMonthlyBatch();
                  }}
                >
                  <CloudDownload className="h-4 w-4" />
                  {previewBatchMutation.isPending
                    ? "Consultando mes..."
                    : `Consultar mes (${visibleEntriesWithTicker.length} con ticker)`}
                </Button>
              </div>

              {batchValidationError !== null && (
                <InlineBanner
                  variant="error"
                  message={batchValidationError}
                />
              )}

              {batchApiError !== null && (
                <InlineBanner
                  variant="error"
                  title="Error al consultar el lote mensual"
                  message={batchApiError}
                  onRetry={() => {
                    void handlePreviewMonthlyBatch();
                  }}
                />
              )}

              {visibleBatchNonEurCount > 0 && (
                <div
                  role="status"
                  className="flex shrink-0 items-start gap-2.5 rounded-control border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs text-warning-ink"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                  />
                  <p>
                    {visibleBatchNonEurCount}{" "}
                    {visibleBatchNonEurCount === 1
                      ? "instrumento devuelve"
                      : "instrumentos devuelven"}{" "}
                    cotización en divisa distinta de EUR. Cierre trabaja en EUR
                    y no convierte divisas automáticamente; revisa{" "}
                    {visibleBatchNonEurCount === 1 ? "esa fila" : "esas filas"}{" "}
                    antes de{" "}
                    {visibleBatchNonEurCount === 1
                      ? "integrarla"
                      : "integrarlas"}
                    .
                  </p>
                </div>
              )}

              {/* Cabecera de tabla y acciones rápidas */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-ink-secondary">
                  {formatYearMonthLong(batchMonth)} · Último día hábil con
                  registro por instrumento
                </span>

                <div className="flex items-center gap-3 font-medium">
                  <button
                    type="button"
                    disabled={isBusy || !hasBatchPreview}
                    onClick={handleBatchSelectOnlyNew}
                    className="cursor-pointer text-action hover:underline disabled:opacity-40"
                  >
                    Solo nuevos
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || !hasBatchPreview}
                    onClick={handleBatchSelectAll}
                    className="cursor-pointer text-action hover:underline disabled:opacity-40"
                  >
                    Marcar todos
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || !hasBatchPreview}
                    onClick={handleBatchClearSelection}
                    className="cursor-pointer text-ink-secondary hover:text-ink-primary hover:underline disabled:opacity-40"
                  >
                    Desmarcar
                  </button>
                </div>
              </div>

              {/* Tabla de lote mensual */}
              {isCatalogLoading || previewBatchMutation.isPending ? (
                <div
                  role="status"
                  aria-label="Consultando cierres mensuales en Yahoo Finance"
                >
                  <TableSkeleton rows={5} columns={8} />
                </div>
              ) : visibleBatchEntries.length === 0 ? (
                <EmptyState
                  icon={<CloudDownload className="h-5 w-5" />}
                  title="No hay instrumentos disponibles en este ámbito"
                  description="Añade instrumentos en Análisis o Watchlist para poder consultarlos en lote."
                />
              ) : (
                <div
                  className={cn(
                    "overflow-auto rounded-card border border-border bg-surface",
                    modalSize !== null ? "min-h-[200px] flex-1" : "max-h-80",
                  )}
                >
                  <DataTable
                    aria-label="Vista previa de actualización mensual en lote"
                    className={COMPACT_MODAL_TABLE_CLASS}
                  >
                    <DataTableHeader className={STICKY_TABLE_HEADER_CLASS}>
                      <DataTableRow hoverable={false}>
                        <DataTableHead className="w-10">
                          <span className="sr-only">Seleccionar</span>
                        </DataTableHead>
                        <DataTableHead>Instrumento</DataTableHead>
                        <DataTableHead>Ámbito</DataTableHead>
                        <DataTableHead>Ticker Yahoo</DataTableHead>
                        <DataTableHead>Último día hábil</DataTableHead>
                        <DataTableHead align="right">
                          Cierre (Adj Close)
                        </DataTableHead>
                        <DataTableHead align="right">% var. mes</DataTableHead>
                        <DataTableHead align="right">Dato actual</DataTableHead>
                        <DataTableHead align="right">Estado</DataTableHead>
                      </DataTableRow>
                    </DataTableHeader>
                    <DataTableBody>
                      {visibleBatchEntries.map((entry) => {
                        const tickerDraft = batchTickersByKey[entry.key] ?? "";
                        const previewRow = batchRowsByKey.get(entry.key);
                        const isSelected = selectedBatchKeys.has(entry.key);
                        const isInvalidTicker = batchInvalidKeys.has(entry.key);

                        return (
                          <DataTableRow key={entry.key}>
                            <DataTableCell className="py-2.5">
                              <input
                                type="checkbox"
                                aria-label={`Seleccionar ${entry.name}`}
                                checked={isSelected}
                                disabled={
                                  previewRow === undefined ||
                                  !previewRow.selectable ||
                                  isBusy
                                }
                                onChange={(event) =>
                                  handleToggleBatchRow(
                                    entry.key,
                                    event.target.checked,
                                  )
                                }
                                className="h-4 w-4 rounded-xs border-border-strong accent-brand disabled:opacity-40"
                              />
                            </DataTableCell>

                            <DataTableCell className="min-w-[180px] py-2.5">
                              <div className="space-y-0.5">
                                <p className="text-[13px] font-medium leading-4 text-ink-primary">
                                  {entry.name}
                                </p>
                                {entry.isin !== null && (
                                  <p className="font-mono text-[11px] text-ink-muted">
                                    {entry.isin}
                                  </p>
                                )}
                              </div>
                            </DataTableCell>

                            <DataTableCell className="py-2.5">
                              <Badge
                                variant={
                                  entry.scope === "analysis"
                                    ? "neutral"
                                    : "brand"
                                }
                              >
                                {entry.scope === "analysis"
                                  ? "Análisis"
                                  : "Watchlist"}
                              </Badge>
                            </DataTableCell>

                            <DataTableCell className="py-2.5">
                              <Input
                                value={tickerDraft}
                                onChange={(event) =>
                                  handleBatchTickerChange(
                                    entry.key,
                                    event.target.value,
                                  )
                                }
                                placeholder="Sin ticker"
                                maxLength={24}
                                disabled={isBusy}
                                aria-label={`Ticker Yahoo de ${entry.name}`}
                                aria-invalid={
                                  isInvalidTicker ? "true" : undefined
                                }
                                className="h-8 w-36 font-mono text-xs uppercase"
                              />
                            </DataTableCell>

                            <DataTableCell className="whitespace-nowrap py-2.5 text-xs text-ink-secondary tabular-nums">
                              {previewRow !== undefined
                                ? formatIsoDateShortEs(
                                    previewRow.lastTradingDate,
                                  )
                                : "—"}
                            </DataTableCell>

                            <DataTableCell
                              align="right"
                              className="whitespace-nowrap py-2.5 font-medium text-ink-primary tabular-nums"
                            >
                              {previewRow !== undefined
                                ? formatDecimalPrice(previewRow.closePrice)
                                : "—"}
                            </DataTableCell>

                            <DataTableCell
                              align="right"
                              className={cn(
                                "whitespace-nowrap py-2.5 font-semibold tabular-nums",
                                previewRow !== undefined
                                  ? getReturnToneClass(previewRow.returnBps)
                                  : "text-ink-muted",
                              )}
                            >
                              {previewRow !== undefined
                                ? formatBpsToPercent(previewRow.returnBps, {
                                    showSign: true,
                                  })
                                : "—"}
                            </DataTableCell>

                            <DataTableCell
                              align="right"
                              className="whitespace-nowrap py-2.5 text-xs text-ink-secondary tabular-nums"
                            >
                              {previewRow !== undefined
                                ? formatExistingDbValue(
                                    previewRow.hasConflict,
                                    previewRow.existingReturnBps,
                                    previewRow.existingClosePrice,
                                    previewRow.existingSource,
                                  )
                                : "—"}
                            </DataTableCell>

                            <DataTableCell
                              align="right"
                              className="whitespace-nowrap py-2.5"
                            >
                              {renderBatchStatusBadge(
                                tickerDraft,
                                previewRow,
                                isSelected,
                              )}
                            </DataTableCell>
                          </DataTableRow>
                        );
                      })}
                    </DataTableBody>
                  </DataTable>
                </div>
              )}
            </>
          )}
        </div>

        {/* Pie sticky diferenciado por pestaña */}
        <DialogFooter className="flex-col items-stretch justify-between gap-3 border-t border-border bg-surface px-6 py-4 sm:flex-row sm:items-center">
          {activeTab === "range" ? (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
                <span className="tabular-nums">
                  {rangePreview !== null
                    ? `${selectedRangeRows.length} de ${rangePreview.totalCount} filas seleccionadas`
                    : "0 filas seleccionadas"}
                  {selectedRangeConflictsCount > 0
                    ? ` · ${selectedRangeConflictsCount} ${selectedRangeConflictsCount === 1 ? "registro existente será sobrescrito" : "registros existentes serán sobrescritos"}`
                    : ""}
                </span>
                <label
                  htmlFor={replaceAllCheckboxId}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-action select-none"
                >
                  <input
                    id={replaceAllCheckboxId}
                    type="checkbox"
                    checked={replaceAll}
                    onChange={(event) => setReplaceAll(event.target.checked)}
                    disabled={isBusy}
                    className="h-3.5 w-3.5 rounded-xs border-border-strong accent-brand"
                  />
                  <span>Reemplazar serie completa</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isBusy}
                  onClick={() => onOpenChange(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={
                    isBusy ||
                    rangePreview === null ||
                    selectedRangeRows.length === 0
                  }
                  onClick={() => {
                    void handleApplyRange();
                  }}
                >
                  {applyRangeMutation.isPending
                    ? "Integrando..."
                    : `Integrar ${selectedRangeRows.length} ${selectedRangeRows.length === 1 ? "registro" : "registros"}`}
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1 text-xs">
                <label
                  htmlFor={batchSaveTickersId}
                  className="inline-flex cursor-pointer items-center gap-2 font-medium text-ink-primary select-none"
                >
                  <input
                    id={batchSaveTickersId}
                    type="checkbox"
                    checked={saveBatchTickers}
                    onChange={(event) =>
                      setSaveBatchTickers(event.target.checked)
                    }
                    disabled={isBusy}
                    className="h-3.5 w-3.5 rounded-xs border-border-strong accent-brand"
                  />
                  <span>Guardar tickers modificados en las fichas</span>
                </label>
                <p className="text-ink-muted tabular-nums">
                  {selectedBatchRows.length}{" "}
                  {selectedBatchRows.length === 1
                    ? "instrumento seleccionado"
                    : "instrumentos seleccionados"}{" "}
                  para integrar ({selectedBatchAnalysisCount} en Análisis,{" "}
                  {selectedBatchWatchlistCount} en Watchlist)
                </p>
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isBusy}
                  onClick={() => onOpenChange(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={isBusy || selectedBatchRows.length === 0}
                  onClick={() => {
                    void handleApplyMonthlyBatch();
                  }}
                >
                  {applyBatchMutation.isPending
                    ? "Integrando..."
                    : `Integrar ${selectedBatchRows.length} ${selectedBatchRows.length === 1 ? "seleccionado" : "seleccionados"}`}
                </Button>
              </div>
            </>
          )}
        </DialogFooter>

        {/* Tiradores de redimensionado (bordes y esquinas) */}
        <div
          aria-label="Redimensionar ventana desde borde superior"
          onPointerDown={(event) => handleStartResize("n", event)}
          onDoubleClick={() => setModalSize(null)}
          className="absolute inset-x-3 top-0 z-30 h-1.5 cursor-ns-resize touch-none"
        />
        <div
          aria-label="Redimensionar ventana desde borde inferior"
          onPointerDown={(event) => handleStartResize("s", event)}
          onDoubleClick={() => setModalSize(null)}
          className="absolute inset-x-3 bottom-0 z-30 h-1.5 cursor-ns-resize touch-none"
        />
        <div
          aria-label="Redimensionar ventana desde borde izquierdo"
          onPointerDown={(event) => handleStartResize("w", event)}
          onDoubleClick={() => setModalSize(null)}
          className="absolute inset-y-3 left-0 z-30 w-1.5 cursor-ew-resize touch-none"
        />
        <div
          aria-label="Redimensionar ventana desde borde derecho"
          onPointerDown={(event) => handleStartResize("e", event)}
          onDoubleClick={() => setModalSize(null)}
          className="absolute inset-y-3 right-0 z-30 w-1.5 cursor-ew-resize touch-none"
        />
        <div
          aria-label="Redimensionar ventana desde esquina superior izquierda"
          onPointerDown={(event) => handleStartResize("nw", event)}
          onDoubleClick={() => setModalSize(null)}
          className="absolute left-0 top-0 z-30 h-3 w-3 cursor-nwse-resize touch-none"
        />
        <div
          aria-label="Redimensionar ventana desde esquina superior derecha"
          onPointerDown={(event) => handleStartResize("ne", event)}
          onDoubleClick={() => setModalSize(null)}
          className="absolute right-0 top-0 z-30 h-3 w-3 cursor-nesw-resize touch-none"
        />
        <div
          aria-label="Redimensionar ventana desde esquina inferior izquierda"
          onPointerDown={(event) => handleStartResize("sw", event)}
          onDoubleClick={() => setModalSize(null)}
          className="absolute bottom-0 left-0 z-30 h-3 w-3 cursor-nesw-resize touch-none"
        />
        <div
          aria-label="Redimensionar ventana desde esquina inferior derecha"
          title="Arrastra para redimensionar (doble clic para restaurar tamaño)"
          onPointerDown={(event) => handleStartResize("se", event)}
          onDoubleClick={() => setModalSize(null)}
          className="absolute bottom-0 right-0 z-30 flex h-4 w-4 cursor-nwse-resize touch-none items-end justify-end p-0.5 text-ink-muted/60 transition-colors hover:text-ink-primary"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className="h-2.5 w-2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="M10 3L3 10" />
            <path d="M10 7L7 10" />
          </svg>
        </div>
      </DialogContent>
    </Dialog>
  );
}
