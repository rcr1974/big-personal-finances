import {
  Bookmark,
  CloudDownload,
  Plus,
  RotateCcw,
  Search,
  Upload,
  X,
} from "lucide-react";
import { type FormEvent, useEffect, useId, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type {
  InstrumentType,
  WatchlistPortfolioFilter,
} from "@/shared/contracts/enums.contract";
import type {
  UpsertAnnualReturnsByYearInput,
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import type {
  CreateWatchlistInstrumentInput,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import {
  useCreateWatchlistInstrument,
  useDeleteWatchlistAnnualReturn,
  useDeleteWatchlistInstrument,
  useImportWatchlistCsv,
  usePreviewWatchlistCsvImport,
  useUpdateWatchlistInstrument,
  useUpsertWatchlistAnnualReturns,
  useUpsertWatchlistAnnualReturnsByYear,
  useUpsertWatchlistMonthlyReturns,
  useWatchlistComparison,
  useWatchlistDetail,
  useWatchlistInstruments,
  type WatchlistComparisonQueryParams,
} from "@/ui/api/watchlist.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { AddYearBatchDrawer } from "@/ui/components/domain/historical/AddYearBatchDrawer";
import { AnnualComparisonBarChart } from "@/ui/components/domain/historical/AnnualComparisonBarChart";
import { AnnualComparisonLineChart } from "@/ui/components/domain/historical/AnnualComparisonLineChart";
import { ComparisonExcelTable } from "@/ui/components/domain/historical/ComparisonExcelTable";
import { CsvImportDialog } from "@/ui/components/domain/historical/CsvImportDialog";
import {
  assignInstrumentColors,
  computePresetYearRange,
  type HistoricalRangePreset,
  matchesInstrumentSearch,
  parseYearInput,
} from "@/ui/components/domain/historical/historical-utils";
import {
  ManualReturnsDrawer,
  type ManualReturnsDrawerTab,
} from "@/ui/components/domain/historical/ManualReturnsDrawer";
import { YahooMarketDataDialog } from "@/ui/components/domain/historical/YahooMarketDataDialog";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { Switch } from "@/ui/components/ui/switch";
import { CopyToAnalysisDialog } from "@/ui/features/watchlist/CopyToAnalysisDialog";
import { WatchlistFormDrawer } from "@/ui/features/watchlist/WatchlistFormDrawer";
import { cn } from "@/ui/lib/utils";

const TYPE_FILTER_PILLS: readonly {
  readonly value: InstrumentType | "all";
  readonly label: string;
}[] = [
  { value: "all", label: "Todos" },
  { value: "fund", label: "Fondo" },
  { value: "etf", label: "ETF" },
  { value: "stock", label: "Acción" },
  { value: "pension_plan", label: "Plan Pensiones" },
  { value: "index", label: "Índice" },
];

const PORTFOLIO_FILTER_OPTIONS: readonly {
  readonly value: WatchlistPortfolioFilter;
  readonly label: string;
}[] = [
  { value: "all", label: "Todos" },
  { value: "in_portfolio", label: "En cartera" },
  { value: "not_in_portfolio", label: "Solo seguimiento" },
];

export function WatchlistPage() {
  const navigate = useNavigate();
  const commonSwitchId = useId();
  const searchInputId = useId();

  // Estado de filtros temporales y de catálogo
  const [rangePreset, setRangePreset] = useState<HistoricalRangePreset>("10y");
  const [anchorRange, setAnchorRange] = useState<{
    minYear: number | null;
    maxYear: number | null;
  }>({ minYear: null, maxYear: null });
  const [hasSettledInitialView, setHasSettledInitialView] = useState(false);
  const [customRange, setCustomRange] = useState<{
    fromYear: number;
    toYear: number;
  } | null>(null);
  const [customPopoverOpen, setCustomPopoverOpen] = useState(false);
  const [customFromDraft, setCustomFromDraft] = useState("");
  const [customToDraft, setCustomToDraft] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [onlyCommonYears, setOnlyCommonYears] = useState(false);
  const [selectedType, setSelectedType] = useState<InstrumentType | undefined>(
    undefined,
  );
  const [selectedTag, setSelectedTag] = useState<string | undefined>(undefined);
  const [portfolioFilter, setPortfolioFilter] =
    useState<WatchlistPortfolioFilter>("all");

  // Estado de drawers y diálogos
  const [formDrawerOpen, setFormDrawerOpen] = useState(false);
  const [editingInstrument, setEditingInstrument] =
    useState<WatchlistInstrumentDto | null>(null);
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null);

  const [manualDrawerInstrument, setManualDrawerInstrument] =
    useState<WatchlistInstrumentDto | null>(null);
  const [manualDrawerTab, setManualDrawerTab] =
    useState<ManualReturnsDrawerTab>("annual");
  const [manualSubmitError, setManualSubmitError] = useState<string | null>(
    null,
  );

  const [csvDialogOpen, setCsvDialogOpen] = useState(false);
  const [csvDefaultInstrumentId, setCsvDefaultInstrumentId] = useState<
    string | null
  >(null);

  const [yahooDialogOpen, setYahooDialogOpen] = useState(false);
  const [yahooDefaultInstrumentId, setYahooDefaultInstrumentId] = useState<
    string | null
  >(null);

  const [copyDialogInstrument, setCopyDialogInstrument] =
    useState<WatchlistInstrumentDto | null>(null);

  const [batchDrawerOpen, setBatchDrawerOpen] = useState(false);
  const [batchSubmitError, setBatchSubmitError] = useState<string | null>(null);

  const [deletingInstrument, setDeletingInstrument] =
    useState<WatchlistInstrumentDto | null>(null);

  // Query params para GET /api/watchlist/comparison
  const comparisonQueryParams = useMemo<WatchlistComparisonQueryParams>(() => {
    const base: WatchlistComparisonQueryParams = {
      onlyCommonYears,
      type: selectedType,
      tag: selectedTag,
      portfolioFilter,
    };

    if (rangePreset === "custom" && customRange !== null) {
      return {
        ...base,
        fromYear: customRange.fromYear,
        toYear: customRange.toYear,
      };
    }

    if (rangePreset === "5y" || rangePreset === "10y") {
      const { fromYear, toYear } = computePresetYearRange(
        rangePreset,
        anchorRange.minYear,
        anchorRange.maxYear,
      );
      return {
        ...base,
        fromYear,
        toYear,
      };
    }

    return base;
  }, [
    rangePreset,
    customRange,
    anchorRange,
    onlyCommonYears,
    selectedType,
    selectedTag,
    portfolioFilter,
  ]);

  const needsPresetAnchor =
    (rangePreset === "5y" || rangePreset === "10y") &&
    anchorRange.maxYear === null;

  const comparisonQuery = useWatchlistComparison(comparisonQueryParams, {
    keepPrevious: hasSettledInitialView,
  });

  // Histórico completo para drawers (benchmarks y años existentes en batch)
  const fullHistoryQuery = useWatchlistComparison(
    { onlyCommonYears: false },
    {
      enabled: batchDrawerOpen || formDrawerOpen,
      keepPrevious: false,
    },
  );

  // Catálogo completo para CsvImportDialog (incluso si hay filtros activos)
  const watchlistCatalogQuery = useWatchlistInstruments({
    enabled: csvDialogOpen,
  });

  // Detalle completo (anual explícito + mensual) para ManualReturnsDrawer
  const manualDetailQuery = useWatchlistDetail(
    manualDrawerInstrument?.id,
    undefined,
    {
      enabled: manualDrawerInstrument !== null,
      keepPrevious: false,
    },
  );

  const isAwaitingPresetAnchor =
    needsPresetAnchor &&
    comparisonQuery.data !== undefined &&
    comparisonQuery.data.availableMaxYear !== null;

  useEffect(() => {
    const data = comparisonQuery.data;
    if (data === undefined) {
      return;
    }
    setAnchorRange((prev) => {
      if (
        prev.minYear === data.availableMinYear &&
        prev.maxYear === data.availableMaxYear
      ) {
        return prev;
      }
      return {
        minYear: data.availableMinYear,
        maxYear: data.availableMaxYear,
      };
    });
    if (!isAwaitingPresetAnchor) {
      setHasSettledInitialView(true);
    }
  }, [comparisonQuery.data, isAwaitingPresetAnchor]);

  // Mutaciones Watchlist
  const createMutation = useCreateWatchlistInstrument();
  const updateMutation = useUpdateWatchlistInstrument();
  const deleteMutation = useDeleteWatchlistInstrument();
  const upsertAnnualMutation = useUpsertWatchlistAnnualReturns();
  const upsertMonthlyMutation = useUpsertWatchlistMonthlyReturns();
  const upsertByYearMutation = useUpsertWatchlistAnnualReturnsByYear();
  const deleteAnnualMutation = useDeleteWatchlistAnnualReturn();
  const previewCsvMutation = usePreviewWatchlistCsvImport();
  const importCsvMutation = useImportWatchlistCsv();

  const allRows = useMemo(
    () => comparisonQuery.data?.rows ?? [],
    [comparisonQuery.data],
  );
  const years = useMemo(
    () => comparisonQuery.data?.years ?? [],
    [comparisonQuery.data],
  );
  const availableTags = useMemo(
    () => comparisonQuery.data?.availableTags ?? [],
    [comparisonQuery.data],
  );
  const colorByInstrumentId = useMemo(
    () => assignInstrumentColors(allRows),
    [allRows],
  );

  const filteredTableRows = useMemo(() => {
    if (searchQuery.trim().length === 0) {
      return allRows;
    }
    return allRows.filter((row) =>
      matchesInstrumentSearch(row.instrument, searchQuery),
    );
  }, [allRows, searchQuery]);

  const allInstruments = useMemo(
    () => allRows.map((row) => row.instrument),
    [allRows],
  );

  const benchmarkOptions = useMemo(() => {
    const sourceRows = fullHistoryQuery.data?.rows ?? allRows;
    return sourceRows
      .map((row) => row.instrument)
      .filter((instrument) => instrument.type === "index");
  }, [fullHistoryQuery.data, allRows]);

  const defaultBatchYear = useMemo(() => {
    const maxYear = comparisonQuery.data?.availableMaxYear ?? null;
    if (maxYear !== null) {
      return Math.min(2100, maxYear + 1);
    }
    return new Date().getFullYear();
  }, [comparisonQuery.data?.availableMaxYear]);

  const batchExistingYears = useMemo(() => {
    const sourceRows = fullHistoryQuery.data?.rows ?? allRows;
    const recordedYears = new Set<number>();
    for (const row of sourceRows) {
      for (const cell of Object.values(row.cellsByYear)) {
        if (cell.returnBps !== null) {
          recordedYears.add(cell.year);
        }
      }
    }
    return Array.from(recordedYears).sort((a, b) => a - b);
  }, [fullHistoryQuery.data, allRows]);

  const manualDrawerYearRows = useMemo(
    () => manualDetailQuery.data?.yearRows ?? [],
    [manualDetailQuery.data?.yearRows],
  );

  const csvInstruments = useMemo(() => {
    const listed = watchlistCatalogQuery.data?.instruments;
    if (listed !== undefined && listed.length > 0) {
      return listed;
    }
    return allInstruments;
  }, [watchlistCatalogQuery.data?.instruments, allInstruments]);

  const activeRangeLabel = useMemo(() => {
    if (rangePreset === "custom" && customRange !== null) {
      return `Personalizado (${customRange.fromYear}–${customRange.toYear})`;
    }
    if (years.length > 0) {
      const first = years[0];
      const last = years[years.length - 1];
      if (first !== undefined && last !== undefined) {
        return `Personalizado (${first}–${last})`;
      }
    }
    return "Personalizado";
  }, [rangePreset, customRange, years]);

  const hasActiveCatalogFilters =
    selectedType !== undefined ||
    selectedTag !== undefined ||
    portfolioFilter !== "all";
  const hasAnyFilter = hasActiveCatalogFilters || searchQuery.trim().length > 0;

  function handleClearAllFilters() {
    setSelectedType(undefined);
    setSelectedTag(undefined);
    setPortfolioFilter("all");
    setSearchQuery("");
  }

  function handleOpenCustomPopover(nextOpen: boolean) {
    setCustomPopoverOpen(nextOpen);
    if (nextOpen) {
      const fallbackFrom =
        customRange?.fromYear ??
        years[0] ??
        anchorRange.minYear ??
        new Date().getFullYear() - 9;
      const fallbackTo =
        customRange?.toYear ??
        years[years.length - 1] ??
        anchorRange.maxYear ??
        new Date().getFullYear();
      setCustomFromDraft(String(fallbackFrom));
      setCustomToDraft(String(fallbackTo));
      setCustomError(null);
    }
  }

  function handleApplyCustomRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fromYear = parseYearInput(customFromDraft);
    const toYear = parseYearInput(customToDraft);
    if (fromYear === null || toYear === null) {
      setCustomError("Introduce años válidos entre 1900 y 2100.");
      return;
    }
    if (fromYear > toYear) {
      setCustomError("El año inicial no puede ser mayor que el año final.");
      return;
    }

    setCustomError(null);
    setCustomRange({ fromYear, toYear });
    setRangePreset("custom");
    setCustomPopoverOpen(false);
  }

  function handleOpenCreateInstrument() {
    setEditingInstrument(null);
    setFormSubmitError(null);
    setFormDrawerOpen(true);
  }

  function handleOpenEditInstrument(instrument: WatchlistInstrumentDto) {
    setEditingInstrument(instrument);
    setFormSubmitError(null);
    setFormDrawerOpen(true);
  }

  async function handleSubmitInstrument(
    values: CreateWatchlistInstrumentInput,
  ) {
    setFormSubmitError(null);
    try {
      if (editingInstrument !== null) {
        await updateMutation.mutateAsync({
          id: editingInstrument.id,
          input: values,
        });
        toast.success(`Ficha de «${values.name}» actualizada.`);
      } else {
        await createMutation.mutateAsync(values);
        toast.success(`Instrumento «${values.name}» añadido a la Watchlist.`);
      }
      setFormDrawerOpen(false);
      setEditingInstrument(null);
    } catch (err) {
      setFormSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar el instrumento en Watchlist.",
      );
    }
  }

  async function handleSaveCell(
    instrumentId: string,
    year: number,
    returnBps: number,
  ) {
    await upsertAnnualMutation.mutateAsync({
      instrumentId,
      input: {
        entries: [{ year, returnBps }],
        deletions: [],
      },
    });
    toast.success(`Rentabilidad de ${year} guardada.`);
  }

  async function handleDeleteCell(instrumentId: string, year: number) {
    await deleteAnnualMutation.mutateAsync({ instrumentId, year });
    toast.success(`Dato de ${year} eliminado.`);
  }

  async function handleSubmitManualAnnualReturns(
    input: UpsertAnnualReturnsInput,
  ) {
    if (manualDrawerInstrument === null) {
      return;
    }
    setManualSubmitError(null);
    try {
      await upsertAnnualMutation.mutateAsync({
        instrumentId: manualDrawerInstrument.id,
        input,
      });
      toast.success(
        `Rentabilidades anuales de «${manualDrawerInstrument.name}» actualizadas.`,
      );
      setManualDrawerInstrument(null);
    } catch (err) {
      setManualSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar las rentabilidades anuales.",
      );
    }
  }

  async function handleSubmitManualMonthlyReturns(
    input: UpsertMonthlyReturnsInput,
  ) {
    if (manualDrawerInstrument === null) {
      return;
    }
    setManualSubmitError(null);
    try {
      await upsertMonthlyMutation.mutateAsync({
        instrumentId: manualDrawerInstrument.id,
        input,
      });
      toast.success(
        `Histórico mensual de «${manualDrawerInstrument.name}» guardado correctamente.`,
      );
      setManualDrawerInstrument(null);
    } catch (err) {
      setManualSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar los datos mensuales.",
      );
    }
  }

  function handleOpenCsvImport(targetInstrument?: WatchlistInstrumentDto) {
    setCsvDefaultInstrumentId(targetInstrument?.id ?? null);
    setCsvDialogOpen(true);
  }

  function handleOpenYahooImport(targetInstrument?: WatchlistInstrumentDto) {
    setYahooDefaultInstrumentId(targetInstrument?.id ?? null);
    setYahooDialogOpen(true);
  }

  async function handleSubmitBatchYear(input: UpsertAnnualReturnsByYearInput) {
    setBatchSubmitError(null);
    try {
      const result = await upsertByYearMutation.mutateAsync(input);
      toast.success(
        `Año ${result.year} guardado para ${result.upsertedCount} ${result.upsertedCount === 1 ? "instrumento" : "instrumentos"}.`,
      );
      setBatchDrawerOpen(false);
    } catch (err) {
      setBatchSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar el lote anual.",
      );
    }
  }

  async function handleConfirmDeleteInstrument() {
    if (deletingInstrument === null) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(deletingInstrument.id);
      toast.success(
        `Instrumento «${deletingInstrument.name}» eliminado de la Watchlist.`,
      );
      setDeletingInstrument(null);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el instrumento de la Watchlist.",
      );
    }
  }

  const isInitialLoading =
    (comparisonQuery.isLoading && comparisonQuery.data === undefined) ||
    isAwaitingPresetAnchor;
  const pageError =
    comparisonQuery.isError && comparisonQuery.data === undefined
      ? comparisonQuery.error instanceof Error
        ? comparisonQuery.error.message
        : "No se pudo cargar la Watchlist de instrumentos."
      : null;
  const staleRefreshError =
    comparisonQuery.isError && comparisonQuery.data !== undefined
      ? comparisonQuery.error instanceof Error
        ? comparisonQuery.error.message
        : "No se pudo actualizar la Watchlist de instrumentos."
      : null;
  const manualHistoryError =
    manualDrawerInstrument !== null && manualDetailQuery.isError
      ? manualDetailQuery.error instanceof Error
        ? manualDetailQuery.error.message
        : "No se pudo cargar el histórico del instrumento."
      : null;

  const isCatalogEmpty =
    !isInitialLoading &&
    pageError === null &&
    allRows.length === 0 &&
    !hasActiveCatalogFilters;
  const isFilteredEmpty =
    !isInitialLoading &&
    pageError === null &&
    allRows.length === 0 &&
    hasActiveCatalogFilters;
  const onlyBenchmarkExists =
    !isInitialLoading &&
    pageError === null &&
    !hasActiveCatalogFilters &&
    allRows.length === 1 &&
    allRows[0]?.instrument.isBenchmark === true;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Watchlist de instrumentos
          </h1>
          <p className="text-[13px] text-ink-secondary">
            Seguimiento histórico puro en EUR (acumulación) · Independiente de
            tu cartera
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            disabled={allInstruments.length === 0 && !hasActiveCatalogFilters}
            onClick={() => handleOpenCsvImport()}
          >
            <Upload className="h-4 w-4" />
            Importar CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={allInstruments.length === 0 && !hasActiveCatalogFilters}
            onClick={() => handleOpenYahooImport()}
          >
            <CloudDownload className="h-4 w-4" />
            Importar Yahoo
          </Button>
          <Button type="button" onClick={handleOpenCreateInstrument}>
            <Plus className="h-4 w-4" />
            Nuevo instrumento
          </Button>
        </div>
      </header>

      <section
        aria-label="Filtros de la Watchlist"
        className="space-y-3 rounded-card border border-border bg-surface p-3 shadow-card"
      >
        {/* Fila superior: rango temporal, buscador y años comunes */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Rango temporal de Watchlist"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
          >
            {(
              [
                { value: "5y", label: "5A" },
                { value: "10y", label: "10A" },
                { value: "all", label: "Todo" },
              ] as const
            ).map((option) => {
              const active = rangePreset === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRangePreset(option.value)}
                  className={cn(
                    "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                    active
                      ? "bg-brand text-white shadow-card"
                      : "text-ink-secondary hover:text-ink-primary",
                  )}
                >
                  {option.label}
                </button>
              );
            })}

            <Popover
              open={customPopoverOpen}
              onOpenChange={handleOpenCustomPopover}
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-pressed={rangePreset === "custom"}
                  className={cn(
                    "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                    rangePreset === "custom"
                      ? "bg-brand text-white shadow-card"
                      : "text-ink-secondary hover:text-ink-primary",
                  )}
                >
                  {activeRangeLabel}
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72 p-4">
                <form
                  noValidate
                  onSubmit={handleApplyCustomRange}
                  className="space-y-3"
                >
                  <p className="font-display text-sm font-semibold text-ink-primary">
                    Rango personalizado
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="watchlist-custom-from-year"
                        className="block text-xs font-medium text-ink-secondary"
                      >
                        Desde
                      </label>
                      <Input
                        id="watchlist-custom-from-year"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={customFromDraft}
                        onChange={(event) => {
                          setCustomFromDraft(event.target.value);
                          if (customError !== null) {
                            setCustomError(null);
                          }
                        }}
                        className="h-8 tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="watchlist-custom-to-year"
                        className="block text-xs font-medium text-ink-secondary"
                      >
                        Hasta
                      </label>
                      <Input
                        id="watchlist-custom-to-year"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={customToDraft}
                        onChange={(event) => {
                          setCustomToDraft(event.target.value);
                          if (customError !== null) {
                            setCustomError(null);
                          }
                        }}
                        className="h-8 tabular-nums"
                      />
                    </div>
                  </div>
                  {customError !== null && (
                    <p role="alert" className="text-xs text-negative">
                      {customError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setCustomPopoverOpen(false)}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" size="sm">
                      Aplicar
                    </Button>
                  </div>
                </form>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="relative w-72 max-w-full">
              <label htmlFor={searchInputId} className="sr-only">
                Buscar por nombre, ISIN, ticker o Morningstar
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              />
              <Input
                id={searchInputId}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Buscar por nombre, ISIN, ticker o Morningstar..."
                className="h-8 pl-8 pr-8 text-xs"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  aria-label="Limpiar búsqueda"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-ink-muted hover:text-ink-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <Switch
                id={commonSwitchId}
                checked={onlyCommonYears}
                onCheckedChange={setOnlyCommonYears}
              />
              <label
                htmlFor={commonSwitchId}
                className="cursor-pointer select-none text-xs font-medium text-ink-secondary"
              >
                Métricas solo en años comunes
                {onlyCommonYears && comparisonQuery.data !== undefined && (
                  <span className="ml-1.5 text-ink-muted tabular-nums">
                    ({comparisonQuery.data.commonYearsCount})
                  </span>
                )}
              </label>
            </div>
          </div>
        </div>

        {/* Fila inferior: pills de tipo, chips de etiquetas y estado en Cartera */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filtrar por tipo de instrumento"
              className="flex flex-wrap items-center gap-1.5"
            >
              {TYPE_FILTER_PILLS.map((pill) => {
                const isActive =
                  pill.value === "all"
                    ? selectedType === undefined
                    : selectedType === pill.value;
                return (
                  <button
                    key={pill.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() =>
                      setSelectedType(
                        pill.value === "all" ? undefined : pill.value,
                      )
                    }
                    className={cn(
                      "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                      isActive
                        ? "bg-brand text-white"
                        : "bg-surface-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {availableTags.length > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="hidden h-4 w-px bg-border sm:inline-block"
                />
                <div
                  role="group"
                  aria-label="Filtrar por etiqueta personal"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {availableTags.map((tag) => {
                    const isActive = selectedTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() =>
                          setSelectedTag((prev) =>
                            prev === tag ? undefined : tag,
                          )
                        }
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                          isActive
                            ? "border-brand/30 bg-brand-soft text-brand"
                            : "border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink-primary",
                        )}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filtrar por presencia en Cartera"
              className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
            >
              {PORTFOLIO_FILTER_OPTIONS.map((option) => {
                const isActive = portfolioFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setPortfolioFilter(option.value)}
                    className={cn(
                      "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                      isActive
                        ? "bg-surface text-ink-primary shadow-card"
                        : "text-ink-secondary hover:text-ink-primary",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-ink-muted transition-colors hover:text-ink-primary"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Limpiar filtros</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {pageError !== null ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar la Watchlist"
          message={pageError}
          onRetry={() => {
            void comparisonQuery.refetch();
          }}
        />
      ) : isCatalogEmpty ? (
        <EmptyState
          icon={<Bookmark className="h-5 w-5" />}
          title="Tu Watchlist está vacía"
          description="Añade fondos, ETFs, acciones o índices para comparar su histórico puro en EUR, guardar sus fichas externas y etiquetarlos."
          action={{
            label: "Nuevo instrumento",
            onClick: handleOpenCreateInstrument,
          }}
        />
      ) : isFilteredEmpty ? (
        <EmptyState
          icon={<Bookmark className="h-5 w-5" />}
          title="Sin instrumentos para los filtros aplicados"
          description="Prueba cambiando el tipo, la etiqueta o el filtro de Cartera, o limpia todos los filtros."
          action={{
            label: "Limpiar filtros",
            onClick: handleClearAllFilters,
          }}
        />
      ) : (
        <>
          {staleRefreshError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo actualizar la Watchlist"
              message={staleRefreshError}
              onRetry={() => {
                void comparisonQuery.refetch();
              }}
            />
          )}

          {onlyBenchmarkExists && (
            <InlineBanner
              variant="info"
              title="Referencia MSCI World lista en tu Watchlist"
              message="Añade candidatos de inversión (fondos, ETFs, acciones o índices) con su TER, etiquetas y enlaces para compararlos frente a la referencia."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={handleOpenCreateInstrument}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo instrumento
                </Button>
              }
            />
          )}

          <AnnualComparisonBarChart
            years={years}
            rows={allRows}
            colorByInstrumentId={colorByInstrumentId}
            isLoading={isInitialLoading}
          />

          <AnnualComparisonLineChart
            years={years}
            rows={allRows}
            colorByInstrumentId={colorByInstrumentId}
            isLoading={isInitialLoading}
          />

          <ComparisonExcelTable
            years={years}
            rows={filteredTableRows}
            isLoading={isInitialLoading}
            title="Rentabilidades anuales por instrumento"
            subtitle="Haz clic en cualquier celda de año para editar · Clic en el nombre para ver la ficha completa y el detalle mensual"
            searchQuery={searchQuery}
            hasActiveFilters={hasActiveCatalogFilters}
            emptyActionLabel={
              hasActiveCatalogFilters ? "Limpiar filtros" : "Limpiar búsqueda"
            }
            onClearSearch={handleClearAllFilters}
            getInstrumentDetailPath={(instrument) =>
              `/watchlist/${instrument.id}`
            }
            onAddYear={() => {
              setBatchSubmitError(null);
              setBatchDrawerOpen(true);
            }}
            onSaveCell={handleSaveCell}
            onDeleteCell={handleDeleteCell}
            onViewDetail={(instrument) => {
              void navigate(`/watchlist/${instrument.id}`);
            }}
            viewDetailLabel="Ver ficha completa"
            onCopyToAnalysis={(instrument) => {
              setCopyDialogInstrument(instrument);
            }}
            onEditAnnualReturns={(instrument) => {
              setManualSubmitError(null);
              setManualDrawerTab("annual");
              setManualDrawerInstrument(instrument);
            }}
            onEditMonthlyReturns={(instrument) => {
              setManualSubmitError(null);
              setManualDrawerTab("monthly");
              setManualDrawerInstrument(instrument);
            }}
            onImportCsv={(instrument) => handleOpenCsvImport(instrument)}
            onImportYahoo={(instrument) => handleOpenYahooImport(instrument)}
            onEditMetadata={handleOpenEditInstrument}
            editMetadataLabel="Editar ficha"
            onDeleteInstrument={(instrument) => {
              setDeletingInstrument(instrument);
            }}
            deleteLabel="Eliminar de Watchlist"
            onSelectTag={(tag) =>
              setSelectedTag((prev) => (prev === tag ? undefined : tag))
            }
          />
        </>
      )}

      <WatchlistFormDrawer
        open={formDrawerOpen}
        onOpenChange={(nextOpen) => {
          setFormDrawerOpen(nextOpen);
          if (!nextOpen) {
            setEditingInstrument(null);
            setFormSubmitError(null);
          }
        }}
        instrument={editingInstrument}
        benchmarkOptions={benchmarkOptions}
        availableTags={availableTags}
        onSubmit={handleSubmitInstrument}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        submitError={formSubmitError}
      />

      <ManualReturnsDrawer
        open={manualDrawerInstrument !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setManualDrawerInstrument(null);
            setManualSubmitError(null);
          }
        }}
        instrument={manualDrawerInstrument}
        initialTab={manualDrawerTab}
        yearRows={manualDrawerYearRows}
        isLoadingHistory={
          manualDrawerInstrument !== null &&
          manualDetailQuery.isLoading &&
          manualDetailQuery.data === undefined
        }
        historyError={manualHistoryError}
        onRetryHistory={() => {
          void manualDetailQuery.refetch();
        }}
        onSubmitAnnual={handleSubmitManualAnnualReturns}
        onSubmitMonthly={handleSubmitManualMonthlyReturns}
        isSubmitting={
          upsertAnnualMutation.isPending || upsertMonthlyMutation.isPending
        }
        submitError={manualSubmitError}
      />

      <CsvImportDialog
        open={csvDialogOpen}
        onOpenChange={setCsvDialogOpen}
        instruments={csvInstruments}
        defaultInstrumentId={csvDefaultInstrumentId}
        onPreviewCsv={(params) => previewCsvMutation.mutateAsync(params)}
        onApplyCsv={(params) => importCsvMutation.mutateAsync(params)}
        onImported={(result) => {
          toast.success(
            `Importados ${result.importedCount} ${result.importedCount === 1 ? "registro" : "registros"} desde CSV.`,
          );
        }}
      />

      <YahooMarketDataDialog
        open={yahooDialogOpen}
        onOpenChange={setYahooDialogOpen}
        defaultScope="watchlist"
        defaultInstrumentId={yahooDefaultInstrumentId}
        onImported={(message) => {
          toast.success(message);
        }}
      />

      <CopyToAnalysisDialog
        open={copyDialogInstrument !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setCopyDialogInstrument(null);
          }
        }}
        instrument={copyDialogInstrument}
      />

      <AddYearBatchDrawer
        open={batchDrawerOpen}
        onOpenChange={(nextOpen) => {
          setBatchDrawerOpen(nextOpen);
          if (!nextOpen) {
            setBatchSubmitError(null);
          }
        }}
        instruments={allInstruments}
        existingYears={batchExistingYears}
        defaultYear={defaultBatchYear}
        onSubmit={handleSubmitBatchYear}
        isSubmitting={upsertByYearMutation.isPending}
        submitError={batchSubmitError}
      />

      <ConfirmDialog
        open={deletingInstrument !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeletingInstrument(null);
          }
        }}
        title="¿Eliminar instrumento de Watchlist?"
        description={
          deletingInstrument !== null
            ? `Se eliminará «${deletingInstrument.name}» junto con sus etiquetas, enlaces externos y todos sus históricos anuales y mensuales de la Watchlist. Esta acción no altera tu cartera ni tu análisis.`
            : ""
        }
        confirmLabel="Eliminar de Watchlist"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDeleteInstrument}
      />
    </div>
  );
}
