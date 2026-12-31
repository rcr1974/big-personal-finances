import { useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  UpsertAnnualReturnsByYearInput,
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import type {
  CreateWatchlistInstrumentInput,
  WatchlistComparisonRowDto,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { useBackgroundFundSheetSync } from "@/ui/api/market-fund-sheet.api";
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
} from "@/ui/api/watchlist.api";
import type { ManualReturnsDrawerTab } from "@/ui/components/domain/historical/ManualReturnsDrawer";
import {
  computeDefaultBatchYear,
  extractBatchExistingYears,
} from "@/ui/components/domain/historical/useHistoricalComparisonFilters";

function useWatchlistOverlaysState() {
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

  return {
    formDrawerOpen,
    setFormDrawerOpen,
    editingInstrument,
    setEditingInstrument,
    formSubmitError,
    setFormSubmitError,
    manualDrawerInstrument,
    setManualDrawerInstrument,
    manualDrawerTab,
    setManualDrawerTab,
    manualSubmitError,
    setManualSubmitError,
    csvDialogOpen,
    setCsvDialogOpen,
    csvDefaultInstrumentId,
    setCsvDefaultInstrumentId,
    yahooDialogOpen,
    setYahooDialogOpen,
    yahooDefaultInstrumentId,
    setYahooDefaultInstrumentId,
    copyDialogInstrument,
    setCopyDialogInstrument,
    batchDrawerOpen,
    setBatchDrawerOpen,
    batchSubmitError,
    setBatchSubmitError,
    deletingInstrument,
    setDeletingInstrument,
  };
}

function useWatchlistAuxiliaryQueries(params: {
  readonly overlays: ReturnType<typeof useWatchlistOverlaysState>;
  readonly allRows: readonly WatchlistComparisonRowDto[];
  readonly allInstruments: readonly WatchlistInstrumentDto[];
  readonly availableMaxYear: number | null | undefined;
}) {
  const { overlays, allRows, allInstruments, availableMaxYear } = params;

  const fullHistoryQuery = useWatchlistComparison(
    { onlyCommonYears: false },
    {
      enabled: overlays.batchDrawerOpen || overlays.formDrawerOpen,
      keepPrevious: false,
    },
  );
  const watchlistCatalogQuery = useWatchlistInstruments({
    enabled: overlays.csvDialogOpen,
  });
  const manualDetailQuery = useWatchlistDetail(
    overlays.manualDrawerInstrument?.id,
    undefined,
    {
      enabled: overlays.manualDrawerInstrument !== null,
      keepPrevious: false,
    },
  );

  const benchmarkOptions = useMemo(() => {
    const sourceRows = fullHistoryQuery.data?.rows ?? allRows;
    return sourceRows
      .map((row) => row.instrument)
      .filter((instrument) => instrument.type === "index");
  }, [fullHistoryQuery.data, allRows]);

  const defaultBatchYear = useMemo(
    () => computeDefaultBatchYear(availableMaxYear),
    [availableMaxYear],
  );

  const batchExistingYears = useMemo(
    () => extractBatchExistingYears(fullHistoryQuery.data?.rows ?? allRows),
    [fullHistoryQuery.data, allRows],
  );

  const manualDrawerYearRows = useMemo(
    () => manualDetailQuery.data?.yearRows ?? [],
    [manualDetailQuery.data?.yearRows],
  );

  const csvInstruments = useMemo(() => {
    const listed = watchlistCatalogQuery.data?.instruments;
    return listed !== undefined && listed.length > 0 ? listed : allInstruments;
  }, [watchlistCatalogQuery.data?.instruments, allInstruments]);

  const manualHistoryError =
    overlays.manualDrawerInstrument !== null && manualDetailQuery.isError
      ? manualDetailQuery.error instanceof Error
        ? manualDetailQuery.error.message
        : "No se pudo cargar el histórico del instrumento."
      : null;

  return {
    manualDetailQuery,
    benchmarkOptions,
    defaultBatchYear,
    batchExistingYears,
    manualDrawerYearRows,
    csvInstruments,
    manualHistoryError,
  };
}

function useWatchlistCrudMutations(
  overlays: ReturnType<typeof useWatchlistOverlaysState>,
) {
  const createMutation = useCreateWatchlistInstrument();
  const updateMutation = useUpdateWatchlistInstrument();
  const deleteMutation = useDeleteWatchlistInstrument();
  const { triggerBackgroundSync } = useBackgroundFundSheetSync();

  async function handleSubmitInstrument(values: CreateWatchlistInstrumentInput) {
    overlays.setFormSubmitError(null);
    const editingInstrument = overlays.editingInstrument;
    const isEditing = editingInstrument !== null;
    const previousYahooTicker = editingInstrument?.yahooTicker ?? null;
    try {
      const savedInstrument =
        editingInstrument !== null
          ? await updateMutation.mutateAsync({
              id: editingInstrument.id,
              input: values,
            })
          : await createMutation.mutateAsync(values);
      toast.success(
        isEditing
          ? `Ficha de «${values.name}» actualizada.`
          : `Instrumento «${values.name}» añadido a la Watchlist.`,
      );
      overlays.setFormDrawerOpen(false);
      overlays.setEditingInstrument(null);

      void triggerBackgroundSync({
        yahooTicker: savedInstrument.yahooTicker,
        previousYahooTicker: isEditing ? previousYahooTicker : null,
      });
    } catch (err) {
      overlays.setFormSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar el instrumento en Watchlist.",
      );
    }
  }

  async function handleConfirmDeleteInstrument() {
    if (overlays.deletingInstrument === null) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(overlays.deletingInstrument.id);
      toast.success(
        `Instrumento «${overlays.deletingInstrument.name}» eliminado de la Watchlist.`,
      );
      overlays.setDeletingInstrument(null);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el instrumento de la Watchlist.",
      );
    }
  }

  return {
    isFormSubmitting: createMutation.isPending || updateMutation.isPending,
    isDeletePending: deleteMutation.isPending,
    handleSubmitInstrument,
    handleConfirmDeleteInstrument,
  };
}

function useWatchlistReturnsMutations(
  overlays: ReturnType<typeof useWatchlistOverlaysState>,
) {
  const upsertAnnualMutation = useUpsertWatchlistAnnualReturns();
  const upsertMonthlyMutation = useUpsertWatchlistMonthlyReturns();
  const upsertByYearMutation = useUpsertWatchlistAnnualReturnsByYear();
  const deleteAnnualMutation = useDeleteWatchlistAnnualReturn();
  const previewCsvMutation = usePreviewWatchlistCsvImport();
  const importCsvMutation = useImportWatchlistCsv();

  async function handleSaveCell(
    instrumentId: string,
    year: number,
    returnBps: number,
  ) {
    await upsertAnnualMutation.mutateAsync({
      instrumentId,
      input: { entries: [{ year, returnBps }], deletions: [] },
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
    if (overlays.manualDrawerInstrument === null) {
      return;
    }
    overlays.setManualSubmitError(null);
    try {
      await upsertAnnualMutation.mutateAsync({
        instrumentId: overlays.manualDrawerInstrument.id,
        input,
      });
      toast.success(
        `Rentabilidades anuales de «${overlays.manualDrawerInstrument.name}» actualizadas.`,
      );
      overlays.setManualDrawerInstrument(null);
    } catch (err) {
      overlays.setManualSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar las rentabilidades anuales.",
      );
    }
  }

  async function handleSubmitManualMonthlyReturns(
    input: UpsertMonthlyReturnsInput,
  ) {
    if (overlays.manualDrawerInstrument === null) {
      return;
    }
    overlays.setManualSubmitError(null);
    try {
      await upsertMonthlyMutation.mutateAsync({
        instrumentId: overlays.manualDrawerInstrument.id,
        input,
      });
      toast.success(
        `Histórico mensual de «${overlays.manualDrawerInstrument.name}» guardado correctamente.`,
      );
      overlays.setManualDrawerInstrument(null);
    } catch (err) {
      overlays.setManualSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar los datos mensuales.",
      );
    }
  }

  async function handleSubmitBatchYear(input: UpsertAnnualReturnsByYearInput) {
    overlays.setBatchSubmitError(null);
    try {
      const result = await upsertByYearMutation.mutateAsync(input);
      toast.success(
        `Año ${result.year} guardado para ${result.upsertedCount} ${result.upsertedCount === 1 ? "instrumento" : "instrumentos"}.`,
      );
      overlays.setBatchDrawerOpen(false);
    } catch (err) {
      overlays.setBatchSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar el lote anual.",
      );
    }
  }

  return {
    isManualSubmitting:
      upsertAnnualMutation.isPending || upsertMonthlyMutation.isPending,
    isBatchSubmitting: upsertByYearMutation.isPending,
    previewCsvMutation,
    importCsvMutation,
    handleSaveCell,
    handleDeleteCell,
    handleSubmitManualAnnualReturns,
    handleSubmitManualMonthlyReturns,
    handleSubmitBatchYear,
  };
}

export function useWatchlistPageActions(params: {
  readonly allRows: readonly WatchlistComparisonRowDto[];
  readonly allInstruments: readonly WatchlistInstrumentDto[];
  readonly availableMaxYear: number | null | undefined;
}) {
  const overlays = useWatchlistOverlaysState();
  const aux = useWatchlistAuxiliaryQueries({ ...params, overlays });
  const crud = useWatchlistCrudMutations(overlays);
  const returns = useWatchlistReturnsMutations(overlays);

  function handleOpenCreateInstrument() {
    overlays.setEditingInstrument(null);
    overlays.setFormSubmitError(null);
    overlays.setFormDrawerOpen(true);
  }

  function handleOpenEditInstrument(instrument: WatchlistInstrumentDto) {
    overlays.setEditingInstrument(instrument);
    overlays.setFormSubmitError(null);
    overlays.setFormDrawerOpen(true);
  }

  function handleOpenManualDrawer(
    instrument: WatchlistInstrumentDto,
    tab: ManualReturnsDrawerTab,
  ) {
    overlays.setManualSubmitError(null);
    overlays.setManualDrawerTab(tab);
    overlays.setManualDrawerInstrument(instrument);
  }

  function handleOpenCsvImport(targetInstrument?: WatchlistInstrumentDto) {
    overlays.setCsvDefaultInstrumentId(targetInstrument?.id ?? null);
    overlays.setCsvDialogOpen(true);
  }

  function handleOpenYahooImport(targetInstrument?: WatchlistInstrumentDto) {
    overlays.setYahooDefaultInstrumentId(targetInstrument?.id ?? null);
    overlays.setYahooDialogOpen(true);
  }

  function handleOpenBatchDrawer() {
    overlays.setBatchSubmitError(null);
    overlays.setBatchDrawerOpen(true);
  }

  return {
    overlays,
    ...aux,
    ...crud,
    ...returns,
    handleOpenCreateInstrument,
    handleOpenEditInstrument,
    handleOpenManualDrawer,
    handleOpenCsvImport,
    handleOpenYahooImport,
    handleOpenBatchDrawer,
  };
}

export type WatchlistPageActionsController = ReturnType<
  typeof useWatchlistPageActions
>;
