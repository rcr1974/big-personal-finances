import {
  ArrowLeft,
  ArrowRightLeft,
  CloudDownload,
  FileSearch,
  MoreHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import type {
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import type { CreateWatchlistInstrumentInput } from "@/shared/contracts/watchlist.contract";
import { formatBpsToPercent, formatRatioToPercent } from "@/shared/formatters";
import { ApiClientError } from "@/ui/api/http-client";
import {
  useDeleteWatchlistInstrument,
  useImportWatchlistCsv,
  usePreviewWatchlistCsvImport,
  useUpdateWatchlistInstrument,
  useUpsertWatchlistAnnualReturns,
  useUpsertWatchlistMonthlyReturns,
  useWatchlistComparison,
  useWatchlistDetail,
  useWatchlistInstruments,
} from "@/ui/api/watchlist.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import { CsvImportDialog } from "@/ui/components/domain/historical/CsvImportDialog";
import { getInstrumentBadgeLabel } from "@/ui/components/domain/historical/historical-utils";
import {
  ManualReturnsDrawer,
  type ManualReturnsDrawerTab,
} from "@/ui/components/domain/historical/ManualReturnsDrawer";
import { MonthlyMatrixTable } from "@/ui/components/domain/historical/MonthlyMatrixTable";
import { MonthlyYearChart } from "@/ui/components/domain/historical/MonthlyYearChart";
import { YahooMarketDataDialog } from "@/ui/components/domain/historical/YahooMarketDataDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { CopyToAnalysisDialog } from "@/ui/features/watchlist/CopyToAnalysisDialog";
import { WatchlistDossierCard } from "@/ui/features/watchlist/WatchlistDossierCard";
import { WatchlistFormDrawer } from "@/ui/features/watchlist/WatchlistFormDrawer";

function resolveKpiTone(bps: number | null | undefined): KpiCardTone {
  if (bps === null || bps === undefined || bps === 0) {
    return "default";
  }
  return bps > 0 ? "positive" : "negative";
}

export function WatchlistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [selectedYear, setSelectedYear] = useState<number | undefined>(
    undefined,
  );

  useEffect(() => {
    setSelectedYear(undefined);
  }, [id]);

  // Estado de drawers y modales
  const [copyDialogOpen, setCopyDialogOpen] = useState(false);
  const [formDrawerOpen, setFormDrawerOpen] = useState(false);
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null);

  const [manualDrawerOpen, setManualDrawerOpen] = useState(false);
  const [manualDrawerTab, setManualDrawerTab] =
    useState<ManualReturnsDrawerTab>("monthly");
  const [manualDrawerYear, setManualDrawerYear] = useState<number | null>(null);
  const [manualSubmitError, setManualSubmitError] = useState<string | null>(
    null,
  );

  const [csvDialogOpen, setCsvDialogOpen] = useState(false);
  const [yahooDialogOpen, setYahooDialogOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Queries
  const detailQuery = useWatchlistDetail(id, selectedYear, {
    keepPrevious: true,
  });
  const watchlistListQuery = useWatchlistInstruments({
    enabled: csvDialogOpen || formDrawerOpen,
  });
  const tagsQuery = useWatchlistComparison(
    { onlyCommonYears: false },
    { enabled: formDrawerOpen, keepPrevious: false },
  );

  // Mutaciones
  const updateMutation = useUpdateWatchlistInstrument();
  const deleteMutation = useDeleteWatchlistInstrument();
  const upsertAnnualMutation = useUpsertWatchlistAnnualReturns();
  const upsertMonthlyMutation = useUpsertWatchlistMonthlyReturns();
  const previewCsvMutation = usePreviewWatchlistCsvImport();
  const importCsvMutation = useImportWatchlistCsv();

  const detail = detailQuery.data;
  const instrument = detail?.instrument ?? null;
  const summary = detail?.summary;
  const yearRows = useMemo(() => detail?.yearRows ?? [], [detail?.yearRows]);
  const availableYears = detail?.availableYears ?? [];
  const activeYear = detail?.selectedYear ?? null;

  useEffect(() => {
    if (
      selectedYear !== undefined &&
      detail !== undefined &&
      detail.availableYears.length > 0 &&
      !detail.availableYears.includes(selectedYear)
    ) {
      setSelectedYear(undefined);
    }
  }, [selectedYear, detail]);

  const isNotFoundError =
    detailQuery.isError &&
    detailQuery.error instanceof ApiClientError &&
    detailQuery.error.status === 404;

  const isInitialLoading = detailQuery.isLoading && detail === undefined;

  const csvInstruments = useMemo(() => {
    const listed = watchlistListQuery.data?.instruments;
    if (listed !== undefined && listed.length > 0) {
      return listed;
    }
    return instrument !== null ? [instrument] : [];
  }, [watchlistListQuery.data?.instruments, instrument]);

  const benchmarkOptions = useMemo(() => {
    const listed = watchlistListQuery.data?.instruments ?? [];
    return listed.filter((item) => item.type === "index");
  }, [watchlistListQuery.data?.instruments]);

  const availableTags = useMemo(
    () => tagsQuery.data?.availableTags ?? instrument?.tags ?? [],
    [tagsQuery.data?.availableTags, instrument?.tags],
  );

  const canCopyToAnalysis =
    instrument !== null &&
    !instrument.isBenchmark &&
    instrument.type !== "index";

  function openManualDrawer(tab: ManualReturnsDrawerTab, year?: number | null) {
    setManualDrawerTab(tab);
    setManualDrawerYear(year ?? activeYear);
    setManualSubmitError(null);
    setManualDrawerOpen(true);
  }

  async function handleSubmitForm(values: CreateWatchlistInstrumentInput) {
    if (instrument === null) {
      return;
    }
    setFormSubmitError(null);
    try {
      await updateMutation.mutateAsync({
        id: instrument.id,
        input: values,
      });
      toast.success(`Ficha de «${values.name}» actualizada.`);
      setFormDrawerOpen(false);
    } catch (err) {
      setFormSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo actualizar la ficha del instrumento.",
      );
    }
  }

  async function handleSubmitAnnual(input: UpsertAnnualReturnsInput) {
    if (instrument === null) {
      return;
    }
    setManualSubmitError(null);
    try {
      await upsertAnnualMutation.mutateAsync({
        instrumentId: instrument.id,
        input,
      });
      toast.success(
        `Rentabilidades anuales de «${instrument.name}» actualizadas.`,
      );
      setManualDrawerOpen(false);
    } catch (err) {
      setManualSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar las rentabilidades anuales.",
      );
    }
  }

  async function handleSubmitMonthly(input: UpsertMonthlyReturnsInput) {
    if (instrument === null) {
      return;
    }
    setManualSubmitError(null);
    try {
      await upsertMonthlyMutation.mutateAsync({
        instrumentId: instrument.id,
        input,
      });
      toast.success(
        `Histórico mensual de «${instrument.name}» guardado correctamente.`,
      );
      setManualDrawerOpen(false);
    } catch (err) {
      setManualSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar los datos mensuales.",
      );
    }
  }

  async function handleConfirmDelete() {
    if (instrument === null) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(instrument.id);
      toast.success(
        `Instrumento «${instrument.name}» eliminado de la Watchlist.`,
      );
      setDeleteConfirmOpen(false);
      void navigate("/watchlist", { replace: true });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el instrumento de la Watchlist.",
      );
    }
  }

  if (isNotFoundError) {
    return (
      <section className="space-y-6">
        <nav aria-label="Ruta de navegación">
          <Link
            to="/watchlist"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a Watchlist
          </Link>
        </nav>

        <div className="rounded-card border border-border bg-surface p-8 shadow-card">
          <EmptyState
            icon={<FileSearch className="h-5 w-5" />}
            title="Instrumento no encontrado"
            description="El instrumento de Watchlist que buscas no existe o ha sido eliminado."
            className="border-0 py-6 shadow-none"
          />
          <div className="mt-2 flex justify-center">
            <Button asChild>
              <Link to="/watchlist">
                <ArrowLeft className="h-4 w-4" />
                Volver a Watchlist
              </Link>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const headerSubtitleParts: string[] = [];
  if (instrument !== null) {
    if (instrument.isin !== null) {
      headerSubtitleParts.push(instrument.isin);
    } else if (instrument.ticker !== null) {
      headerSubtitleParts.push(instrument.ticker);
    }
    headerSubtitleParts.push("EUR (Acumulación)");
    if (instrument.morningstarId !== null) {
      headerSubtitleParts.push(`Morningstar: ${instrument.morningstarId}`);
    }
  }

  return (
    <section className="space-y-6">
      <nav aria-label="Ruta de navegación">
        <Link
          to="/watchlist"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Watchlist
        </Link>
      </nav>

      {detailQuery.isError && detail === undefined ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el detalle del instrumento"
          message={
            detailQuery.error instanceof Error
              ? detailQuery.error.message
              : "No se pudo conectar con el servidor local."
          }
          onRetry={() => {
            void detailQuery.refetch();
          }}
        />
      ) : (
        <>
          {detailQuery.isError && detail !== undefined && (
            <InlineBanner
              variant="error"
              title="No se pudo actualizar el detalle del instrumento"
              message={
                detailQuery.error instanceof Error
                  ? detailQuery.error.message
                  : "No se pudo conectar con el servidor local."
              }
              onRetry={() => {
                void detailQuery.refetch();
              }}
            />
          )}

          <header className="flex flex-wrap items-start justify-between gap-4">
            {isInitialLoading || instrument === null ? (
              <div className="space-y-2">
                <Skeleton className="h-8 w-80" />
                <Skeleton className="h-4 w-64" />
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
                    {instrument.name}
                  </h1>
                  <Badge variant={instrument.isBenchmark ? "brand" : "neutral"}>
                    {getInstrumentBadgeLabel(instrument)}
                  </Badge>
                  {instrument.inPortfolio &&
                    (instrument.matchedVehicleId !== null ? (
                      <Link
                        to={`/portfolio/${instrument.matchedVehicleId}`}
                        title={
                          instrument.matchedVehicleName !== null
                            ? `Ver en Cartera: ${instrument.matchedVehicleName}`
                            : "Ver vehículo en Cartera"
                        }
                        className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 rounded-full"
                      >
                        <Badge variant="positive">En cartera</Badge>
                      </Link>
                    ) : (
                      <Badge variant="positive">En cartera</Badge>
                    ))}
                </div>

                <p className="text-[13px] text-ink-secondary">
                  {headerSubtitleParts.join(" · ")}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {canCopyToAnalysis && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setCopyDialogOpen(true)}
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  Copiar a Análisis
                </Button>
              )}

              <Button
                type="button"
                variant="secondary"
                disabled={instrument === null}
                onClick={() => {
                  setFormSubmitError(null);
                  setFormDrawerOpen(true);
                }}
              >
                Editar ficha
              </Button>

              <Button
                type="button"
                variant="secondary"
                disabled={instrument === null}
                onClick={() => openManualDrawer("monthly", activeYear)}
              >
                Editar históricos
              </Button>

              <Button
                type="button"
                variant="secondary"
                disabled={instrument === null}
                onClick={() => setCsvDialogOpen(true)}
              >
                <Upload className="h-4 w-4" />
                Importar CSV
              </Button>

              <Button
                type="button"
                disabled={instrument === null}
                onClick={() => setYahooDialogOpen(true)}
              >
                <CloudDownload className="h-4 w-4" />
                Importar Yahoo
              </Button>

              {instrument !== null && !instrument.isBenchmark && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      aria-label={`Más acciones para ${instrument.name}`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setDeleteConfirmOpen(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar de Watchlist
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </header>

          <WatchlistDossierCard
            instrument={instrument}
            isLoading={isInitialLoading}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="CAGR (años con datos)"
              value={formatBpsToPercent(summary?.cagrBps ?? null, {
                showSign: true,
              })}
              tone={resolveKpiTone(summary?.cagrBps)}
              subtitle={
                summary !== undefined && summary.yearsWithData > 0
                  ? `${summary.yearsWithData} ${summary.yearsWithData === 1 ? "año disponible" : "años disponibles"}`
                  : "Sin datos anuales"
              }
              isLoading={isInitialLoading}
            />

            <KpiCard
              title="Mejor año"
              value={formatBpsToPercent(summary?.bestYear?.returnBps ?? null, {
                showSign: true,
              })}
              tone={resolveKpiTone(summary?.bestYear?.returnBps)}
              subtitle={
                summary?.bestYear !== null && summary?.bestYear !== undefined
                  ? String(summary.bestYear.year)
                  : "Sin datos"
              }
              isLoading={isInitialLoading}
            />

            <KpiCard
              title="Peor año"
              value={formatBpsToPercent(summary?.worstYear?.returnBps ?? null, {
                showSign: true,
              })}
              tone={resolveKpiTone(summary?.worstYear?.returnBps)}
              subtitle={
                summary?.worstYear !== null && summary?.worstYear !== undefined
                  ? String(summary.worstYear.year)
                  : "Sin datos"
              }
              isLoading={isInitialLoading}
            />

            <KpiCard
              title="Años positivos"
              value={
                summary?.positiveYearsRatio !== null &&
                summary?.positiveYearsRatio !== undefined
                  ? formatRatioToPercent(summary.positiveYearsRatio, {
                      decimals: 1,
                    })
                  : "N/D"
              }
              subtitle={
                summary !== undefined && summary.yearsWithData > 0
                  ? `${summary.positiveYearsCount} de ${summary.yearsWithData} ${summary.yearsWithData === 1 ? "año" : "años"}`
                  : "Sin datos"
              }
              isLoading={isInitialLoading}
            />
          </div>

          <MonthlyYearChart
            availableYears={availableYears}
            selectedYear={activeYear}
            series={detail?.selectedYearSeries ?? []}
            isLoading={isInitialLoading}
            onSelectYear={(year) => setSelectedYear(year)}
            onImportCsv={() => setCsvDialogOpen(true)}
          />

          <MonthlyMatrixTable
            yearRows={yearRows}
            isLoading={isInitialLoading}
            onEditYear={(year) => openManualDrawer("monthly", year)}
            onImportCsv={() => setCsvDialogOpen(true)}
          />
        </>
      )}

      <CopyToAnalysisDialog
        open={copyDialogOpen}
        onOpenChange={setCopyDialogOpen}
        instrument={instrument}
      />

      <WatchlistFormDrawer
        open={formDrawerOpen}
        onOpenChange={(nextOpen) => {
          setFormDrawerOpen(nextOpen);
          if (!nextOpen) {
            setFormSubmitError(null);
          }
        }}
        instrument={instrument}
        benchmarkOptions={benchmarkOptions}
        availableTags={availableTags}
        onSubmit={handleSubmitForm}
        isSubmitting={updateMutation.isPending}
        submitError={formSubmitError}
      />

      <ManualReturnsDrawer
        open={manualDrawerOpen}
        onOpenChange={(nextOpen) => {
          setManualDrawerOpen(nextOpen);
          if (!nextOpen) {
            setManualSubmitError(null);
          }
        }}
        instrument={instrument}
        initialTab={manualDrawerTab}
        initialYear={manualDrawerYear}
        yearRows={yearRows}
        onSubmitAnnual={handleSubmitAnnual}
        onSubmitMonthly={handleSubmitMonthly}
        isSubmitting={
          upsertAnnualMutation.isPending || upsertMonthlyMutation.isPending
        }
        submitError={manualSubmitError}
      />

      <CsvImportDialog
        open={csvDialogOpen}
        onOpenChange={setCsvDialogOpen}
        instruments={csvInstruments}
        defaultInstrumentId={instrument?.id ?? null}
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
        defaultInstrumentId={instrument?.id ?? null}
        onImported={(message) => {
          toast.success(message);
        }}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="¿Eliminar instrumento de Watchlist?"
        description={
          instrument !== null
            ? `Se eliminará «${instrument.name}» junto con sus etiquetas, enlaces externos y todos sus históricos anuales y mensuales de la Watchlist. Esta acción no altera tu cartera ni tu análisis.`
            : ""
        }
        confirmLabel="Eliminar de Watchlist"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
