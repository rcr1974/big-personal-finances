import {
  ChartNoAxesCombined,
  CloudDownload,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { type FormEvent, useEffect, useId, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type {
  AnalysisInstrumentDto,
  CreateAnalysisInstrumentInput,
  UpsertAnnualReturnsByYearInput,
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import {
  type InstrumentComparisonQueryParams,
  useCreateAnalysisInstrument,
  useDeleteAnalysisInstrument,
  useDeleteAnnualReturn,
  useImportInstrumentCsv,
  useInstrumentComparison,
  useInstrumentDetail,
  usePreviewInstrumentCsvImport,
  useUpdateAnalysisInstrument,
  useUpsertAnnualReturns,
  useUpsertAnnualReturnsByYear,
  useUpsertMonthlyReturns,
} from "@/ui/api/instruments.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { Switch } from "@/ui/components/ui/switch";
import { AddYearBatchDrawer } from "@/ui/components/domain/historical/AddYearBatchDrawer";
import { AnnualComparisonBarChart } from "@/ui/components/domain/historical/AnnualComparisonBarChart";
import { AnnualComparisonLineChart } from "@/ui/components/domain/historical/AnnualComparisonLineChart";
import { ComparisonExcelTable } from "@/ui/components/domain/historical/ComparisonExcelTable";
import { CsvImportDialog } from "@/ui/components/domain/historical/CsvImportDialog";
import {
  type AnalysisRangePreset,
  assignInstrumentColors,
  computePresetYearRange,
  matchesInstrumentSearch,
  parseYearInput,
} from "@/ui/components/domain/historical/historical-utils";
import {
  ManualReturnsDrawer,
  type ManualReturnsDrawerTab,
} from "@/ui/components/domain/historical/ManualReturnsDrawer";
import { YahooMarketDataDialog } from "@/ui/components/domain/historical/YahooMarketDataDialog";
import { InstrumentFormDrawer } from "@/ui/features/analysis/InstrumentFormDrawer";
import { cn } from "@/ui/lib/utils";

export function AnalysisPage() {
  const navigate = useNavigate();
  const commonSwitchId = useId();
  const searchInputId = useId();

  // Estado de filtros
  const [rangePreset, setRangePreset] = useState<AnalysisRangePreset>("10y");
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

  // Estado de drawers y diálogos
  const [instrumentDrawerOpen, setInstrumentDrawerOpen] = useState(false);
  const [editingInstrument, setEditingInstrument] =
    useState<AnalysisInstrumentDto | null>(null);
  const [instrumentSubmitError, setInstrumentSubmitError] = useState<
    string | null
  >(null);

  const [manualDrawerInstrument, setManualDrawerInstrument] =
    useState<AnalysisInstrumentDto | null>(null);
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

  const [batchDrawerOpen, setBatchDrawerOpen] = useState(false);
  const [batchSubmitError, setBatchSubmitError] = useState<string | null>(null);

  const [deletingInstrument, setDeletingInstrument] =
    useState<AnalysisInstrumentDto | null>(null);

  // Construcción de query para GET /api/instruments/comparison
  const comparisonQueryParams = useMemo<InstrumentComparisonQueryParams>(() => {
    if (rangePreset === "custom" && customRange !== null) {
      return {
        fromYear: customRange.fromYear,
        toYear: customRange.toYear,
        onlyCommonYears,
      };
    }

    if (rangePreset === "5y" || rangePreset === "10y") {
      const { fromYear, toYear } = computePresetYearRange(
        rangePreset,
        anchorRange.minYear,
        anchorRange.maxYear,
      );
      return {
        fromYear,
        toYear,
        onlyCommonYears,
      };
    }

    return {
      onlyCommonYears,
    };
  }, [rangePreset, customRange, anchorRange, onlyCommonYears]);

  const needsPresetAnchor =
    (rangePreset === "5y" || rangePreset === "10y") &&
    anchorRange.maxYear === null;

  const comparisonQuery = useInstrumentComparison(comparisonQueryParams, {
    keepPrevious: hasSettledInitialView,
  });

  // Histórico completo para detectar años existentes en AddYearBatchDrawer
  const fullHistoryQuery = useInstrumentComparison(
    { onlyCommonYears: false },
    {
      enabled: batchDrawerOpen,
      keepPrevious: false,
    },
  );

  // Detalle completo (anual explícito + mensual) para ManualReturnsDrawer
  const manualDetailQuery = useInstrumentDetail(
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

  // Mutaciones
  const createInstrumentMutation = useCreateAnalysisInstrument();
  const updateInstrumentMutation = useUpdateAnalysisInstrument();
  const deleteInstrumentMutation = useDeleteAnalysisInstrument();
  const upsertAnnualReturnsMutation = useUpsertAnnualReturns();
  const upsertMonthlyReturnsMutation = useUpsertMonthlyReturns();
  const upsertByYearMutation = useUpsertAnnualReturnsByYear();
  const deleteAnnualReturnMutation = useDeleteAnnualReturn();
  const previewCsvMutation = usePreviewInstrumentCsvImport();
  const importCsvMutation = useImportInstrumentCsv();

  const allRows = useMemo(
    () => comparisonQuery.data?.rows ?? [],
    [comparisonQuery.data],
  );
  const years = useMemo(
    () => comparisonQuery.data?.years ?? [],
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

  const usedVehicleIds = useMemo(
    () =>
      allInstruments
        .map((item) => item.linkedVehicleId)
        .filter((id): id is string => id !== null),
    [allInstruments],
  );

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
    setInstrumentSubmitError(null);
    setInstrumentDrawerOpen(true);
  }

  function handleOpenEditInstrument(instrument: AnalysisInstrumentDto) {
    setEditingInstrument(instrument);
    setInstrumentSubmitError(null);
    setInstrumentDrawerOpen(true);
  }

  async function handleSubmitInstrument(values: CreateAnalysisInstrumentInput) {
    setInstrumentSubmitError(null);
    try {
      if (editingInstrument !== null) {
        await updateInstrumentMutation.mutateAsync({
          id: editingInstrument.id,
          input: values,
        });
        toast.success(`Instrumento «${values.name}» actualizado.`);
      } else {
        await createInstrumentMutation.mutateAsync(values);
        toast.success(`Instrumento «${values.name}» añadido al comparador.`);
      }
      setInstrumentDrawerOpen(false);
      setEditingInstrument(null);
    } catch (err) {
      setInstrumentSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar el instrumento.",
      );
    }
  }

  async function handleSaveCell(
    instrumentId: string,
    year: number,
    returnBps: number,
  ) {
    await upsertAnnualReturnsMutation.mutateAsync({
      instrumentId,
      input: {
        entries: [{ year, returnBps }],
        deletions: [],
      },
    });
    toast.success(`Rentabilidad de ${year} guardada.`);
  }

  async function handleDeleteCell(instrumentId: string, year: number) {
    await deleteAnnualReturnMutation.mutateAsync({ instrumentId, year });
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
      await upsertAnnualReturnsMutation.mutateAsync({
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
      await upsertMonthlyReturnsMutation.mutateAsync({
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

  function handleOpenCsvImport(targetInstrument?: AnalysisInstrumentDto) {
    setCsvDefaultInstrumentId(targetInstrument?.id ?? null);
    setCsvDialogOpen(true);
  }

  function handleOpenYahooImport(targetInstrument?: AnalysisInstrumentDto) {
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
      await deleteInstrumentMutation.mutateAsync(deletingInstrument.id);
      toast.success(`Instrumento «${deletingInstrument.name}» eliminado.`);
      setDeletingInstrument(null);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el instrumento.",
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
        : "No se pudo cargar el análisis de instrumentos."
      : null;
  const staleRefreshError =
    comparisonQuery.isError && comparisonQuery.data !== undefined
      ? comparisonQuery.error instanceof Error
        ? comparisonQuery.error.message
        : "No se pudo actualizar el análisis de instrumentos."
      : null;
  const manualHistoryError =
    manualDrawerInstrument !== null && manualDetailQuery.isError
      ? manualDetailQuery.error instanceof Error
        ? manualDetailQuery.error.message
        : "No se pudo cargar el histórico del instrumento."
      : null;

  const isPageEmpty =
    !isInitialLoading && pageError === null && allRows.length === 0;
  const onlyBenchmarkExists =
    !isInitialLoading &&
    pageError === null &&
    allRows.length === 1 &&
    allRows[0]?.instrument.isBenchmark === true;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Análisis de instrumentos
          </h1>
          <p className="text-[13px] text-ink-secondary">
            Históricos puros en EUR (acumulación) · No altera tu patrimonio
            personal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            disabled={allInstruments.length === 0}
            onClick={() => handleOpenCsvImport()}
          >
            <Upload className="h-4 w-4" />
            Importar CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={allInstruments.length === 0}
            onClick={() => handleOpenYahooImport()}
          >
            <CloudDownload className="h-4 w-4" />
            Importar Yahoo
          </Button>
          <Button type="button" onClick={handleOpenCreateInstrument}>
            <Plus className="h-4 w-4" />
            Añadir instrumento
          </Button>
        </div>
      </header>

      <section
        aria-label="Filtros del comparador"
        className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface p-3 shadow-card"
      >
        <div
          role="group"
          aria-label="Rango temporal de análisis"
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
                      htmlFor="custom-from-year"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Desde
                    </label>
                    <Input
                      id="custom-from-year"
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
                      htmlFor="custom-to-year"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Hasta
                    </label>
                    <Input
                      id="custom-to-year"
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
          <div className="relative w-64 max-w-full">
            <label htmlFor={searchInputId} className="sr-only">
              Buscar instrumento por nombre o ISIN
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
              placeholder="Buscar por nombre o ISIN..."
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
      </section>

      {pageError !== null ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el análisis de instrumentos"
          message={pageError}
          onRetry={() => {
            void comparisonQuery.refetch();
          }}
        />
      ) : isPageEmpty ? (
        <EmptyState
          icon={<ChartNoAxesCombined className="h-5 w-5" />}
          title="Aún no hay instrumentos para analizar"
          description="Añade fondos, ETFs, acciones o índices para comparar sus rentabilidades anuales puras en EUR."
          action={{
            label: "Añadir instrumento",
            onClick: handleOpenCreateInstrument,
          }}
        />
      ) : (
        <>
          {staleRefreshError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo actualizar el análisis de instrumentos"
              message={staleRefreshError}
              onRetry={() => {
                void comparisonQuery.refetch();
              }}
            />
          )}

          {onlyBenchmarkExists && (
            <InlineBanner
              variant="info"
              title="Referencia MSCI World lista para comparar"
              message="Añade tus fondos, ETFs, acciones o planes de pensiones para comparar su rentabilidad anual frente al índice de referencia."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={handleOpenCreateInstrument}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Añadir instrumento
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
            searchQuery={searchQuery}
            onClearSearch={() => setSearchQuery("")}
            getInstrumentDetailPath={(instrument) =>
              `/analysis/${instrument.id}`
            }
            onAddYear={() => {
              setBatchSubmitError(null);
              setBatchDrawerOpen(true);
            }}
            onSaveCell={handleSaveCell}
            onDeleteCell={handleDeleteCell}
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
            onViewDetail={(instrument) => {
              void navigate(`/analysis/${instrument.id}`);
            }}
            onEditMetadata={handleOpenEditInstrument}
            onDeleteInstrument={(instrument) => {
              setDeletingInstrument(instrument);
            }}
          />
        </>
      )}

      <InstrumentFormDrawer
        open={instrumentDrawerOpen}
        onOpenChange={(nextOpen) => {
          setInstrumentDrawerOpen(nextOpen);
          if (!nextOpen) {
            setEditingInstrument(null);
            setInstrumentSubmitError(null);
          }
        }}
        instrument={editingInstrument}
        usedVehicleIds={usedVehicleIds}
        onSubmit={handleSubmitInstrument}
        isSubmitting={
          createInstrumentMutation.isPending ||
          updateInstrumentMutation.isPending
        }
        submitError={instrumentSubmitError}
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
          upsertAnnualReturnsMutation.isPending ||
          upsertMonthlyReturnsMutation.isPending
        }
        submitError={manualSubmitError}
      />

      <CsvImportDialog
        open={csvDialogOpen}
        onOpenChange={setCsvDialogOpen}
        instruments={allInstruments}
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
        defaultScope="analysis"
        defaultInstrumentId={yahooDefaultInstrumentId}
        onImported={(message) => {
          toast.success(message);
        }}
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
        title="¿Eliminar instrumento?"
        description={
          deletingInstrument !== null
            ? `Se eliminará «${deletingInstrument.name}» junto con todas sus rentabilidades históricas registradas. Esta acción no altera tu cartera ni tu patrimonio personal.`
            : ""
        }
        confirmLabel="Eliminar"
        variant="destructive"
        isLoading={deleteInstrumentMutation.isPending}
        onConfirm={handleConfirmDeleteInstrument}
      />
    </div>
  );
}
