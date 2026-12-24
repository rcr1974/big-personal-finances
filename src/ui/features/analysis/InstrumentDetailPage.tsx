import {
  ArrowLeft,
  ArrowUpRight,
  CloudDownload,
  FileSearch,
  MoreHorizontal,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import type {
  CreateAnalysisInstrumentInput,
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent, formatRatioToPercent } from "@/shared/formatters";
import { ApiClientError } from "@/ui/api/http-client";
import {
  useAnalysisInstruments,
  useDeleteAnalysisInstrument,
  useImportInstrumentCsv,
  useInstrumentDetail,
  usePreviewInstrumentCsvImport,
  useUpdateAnalysisInstrument,
  useUpsertAnnualReturns,
  useUpsertMonthlyReturns,
} from "@/ui/api/instruments.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { CsvImportDialog } from "@/ui/components/domain/historical/CsvImportDialog";
import { getInstrumentBadgeLabel } from "@/ui/components/domain/historical/historical-utils";
import {
  ManualReturnsDrawer,
  type ManualReturnsDrawerTab,
} from "@/ui/components/domain/historical/ManualReturnsDrawer";
import { MonthlyMatrixTable } from "@/ui/components/domain/historical/MonthlyMatrixTable";
import { MonthlyYearChart } from "@/ui/components/domain/historical/MonthlyYearChart";
import { YahooMarketDataDialog } from "@/ui/components/domain/historical/YahooMarketDataDialog";
import { InstrumentFormDrawer } from "@/ui/features/analysis/InstrumentFormDrawer";

function resolveKpiTone(bps: number | null | undefined): KpiCardTone {
  if (bps === null || bps === undefined || bps === 0) {
    return "default";
  }
  return bps > 0 ? "positive" : "negative";
}

export function InstrumentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [selectedYear, setSelectedYear] = useState<number | undefined>(
    undefined,
  );

  // Reiniciar el año seleccionado si cambia el instrumento en la ruta
  useEffect(() => {
    setSelectedYear(undefined);
  }, [id]);

  // Estado de drawers y modales
  const [manualDrawerOpen, setManualDrawerOpen] = useState(false);
  const [manualDrawerTab, setManualDrawerTab] =
    useState<ManualReturnsDrawerTab>("monthly");
  const [manualDrawerYear, setManualDrawerYear] = useState<number | null>(null);
  const [manualSubmitError, setManualSubmitError] = useState<string | null>(
    null,
  );

  const [csvDialogOpen, setCsvDialogOpen] = useState(false);
  const [yahooDialogOpen, setYahooDialogOpen] = useState(false);

  const [metadataDrawerOpen, setMetadataDrawerOpen] = useState(false);
  const [metadataSubmitError, setMetadataSubmitError] = useState<string | null>(
    null,
  );
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Queries y mutaciones
  const detailQuery = useInstrumentDetail(id, selectedYear, {
    keepPrevious: true,
  });
  const instrumentsListQuery = useAnalysisInstruments({
    enabled: csvDialogOpen || metadataDrawerOpen,
  });

  const usedVehicleIds = useMemo(
    () =>
      (instrumentsListQuery.data?.instruments ?? [])
        .map((item) => item.linkedVehicleId)
        .filter((vehicleId): vehicleId is string => vehicleId !== null),
    [instrumentsListQuery.data?.instruments],
  );

  const upsertAnnualMutation = useUpsertAnnualReturns();
  const upsertMonthlyMutation = useUpsertMonthlyReturns();
  const updateInstrumentMutation = useUpdateAnalysisInstrument();
  const deleteInstrumentMutation = useDeleteAnalysisInstrument();
  const previewCsvMutation = usePreviewInstrumentCsvImport();
  const importCsvMutation = useImportInstrumentCsv();

  const detail = detailQuery.data;
  const instrument = detail?.instrument ?? null;
  const summary = detail?.summary;
  const yearRows = useMemo(() => detail?.yearRows ?? [], [detail?.yearRows]);
  const availableYears = detail?.availableYears ?? [];
  const activeYear = detail?.selectedYear ?? null;

  // Si tras borrar datos el año seleccionado ya no existe en availableYears, volver al por defecto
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
    const listed = instrumentsListQuery.data?.instruments;
    if (listed !== undefined && listed.length > 0) {
      return listed;
    }
    return instrument !== null ? [instrument] : [];
  }, [instrumentsListQuery.data?.instruments, instrument]);

  function openManualDrawer(tab: ManualReturnsDrawerTab, year?: number | null) {
    setManualDrawerTab(tab);
    setManualDrawerYear(year ?? activeYear);
    setManualSubmitError(null);
    setManualDrawerOpen(true);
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

  async function handleSubmitMetadata(values: CreateAnalysisInstrumentInput) {
    if (instrument === null) {
      return;
    }
    setMetadataSubmitError(null);
    try {
      await updateInstrumentMutation.mutateAsync({
        id: instrument.id,
        input: values,
      });
      toast.success(`Instrumento «${values.name}» actualizado.`);
      setMetadataDrawerOpen(false);
    } catch (err) {
      setMetadataSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el instrumento.",
      );
    }
  }

  async function handleConfirmDelete() {
    if (instrument === null) {
      return;
    }
    try {
      await deleteInstrumentMutation.mutateAsync(instrument.id);
      toast.success(`Instrumento «${instrument.name}» eliminado.`);
      setDeleteConfirmOpen(false);
      void navigate("/analysis", { replace: true });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el instrumento.",
      );
    }
  }

  if (isNotFoundError) {
    return (
      <section className="space-y-6">
        <nav aria-label="Ruta de navegación">
          <Link
            to="/analysis"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a Análisis
          </Link>
        </nav>

        <div className="rounded-card border border-border bg-surface p-8 shadow-card">
          <EmptyState
            icon={<FileSearch className="h-5 w-5" />}
            title="Instrumento no encontrado"
            description="El instrumento de análisis que buscas no existe o ha sido eliminado."
            className="border-0 py-6 shadow-none"
          />
          <div className="mt-2 flex justify-center">
            <Button asChild>
              <Link to="/analysis">
                <ArrowLeft className="h-4 w-4" />
                Volver a Análisis
              </Link>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <nav aria-label="Ruta de navegación">
        <Link
          to="/analysis"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Análisis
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
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
                    {instrument.name}
                  </h1>
                  <Badge variant={instrument.isBenchmark ? "brand" : "neutral"}>
                    {getInstrumentBadgeLabel(instrument)}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-ink-secondary">
                  <span>
                    {instrument.isinOrTicker !== null
                      ? `${instrument.isinOrTicker} · `
                      : ""}
                    EUR (Acumulación)
                  </span>

                  {instrument.yahooTicker !== null && (
                    <span className="rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
                      Yahoo: {instrument.yahooTicker}
                    </span>
                  )}

                  {instrument.linkedVehicleId !== null && (
                    <Link
                      to={`/portfolio/${instrument.linkedVehicleId}`}
                      className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand transition-colors hover:bg-action-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
                    >
                      <span>Vinculado en Cartera</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={instrument === null}
                onClick={() => openManualDrawer("annual")}
              >
                Editar anuales
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={instrument === null}
                onClick={() => openManualDrawer("monthly", activeYear)}
              >
                Editar mensuales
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

              {instrument !== null && (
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
                      onSelect={() => {
                        setMetadataSubmitError(null);
                        setMetadataDrawerOpen(true);
                      }}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Editar metadatos
                    </DropdownMenuItem>
                    {!instrument.isBenchmark && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => setDeleteConfirmOpen(true)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Eliminar instrumento
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </header>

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
        defaultScope="analysis"
        defaultInstrumentId={instrument?.id ?? null}
        onImported={(message) => {
          toast.success(message);
        }}
      />

      <InstrumentFormDrawer
        open={metadataDrawerOpen}
        onOpenChange={(nextOpen) => {
          setMetadataDrawerOpen(nextOpen);
          if (!nextOpen) {
            setMetadataSubmitError(null);
          }
        }}
        instrument={instrument}
        usedVehicleIds={usedVehicleIds}
        onSubmit={handleSubmitMetadata}
        isSubmitting={updateInstrumentMutation.isPending}
        submitError={metadataSubmitError}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="¿Eliminar instrumento?"
        description={
          instrument !== null
            ? `Se eliminará «${instrument.name}» junto con todos sus históricos anuales y mensuales. Esta acción no altera tu cartera ni tu patrimonio personal.`
            : ""
        }
        confirmLabel="Eliminar"
        variant="destructive"
        isLoading={deleteInstrumentMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
