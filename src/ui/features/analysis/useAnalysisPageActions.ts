import { useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  AnalysisInstrumentDto,
  CreateAnalysisInstrumentInput,
  InstrumentComparisonRowDto,
  UpsertAnnualReturnsByYearInput,
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import { useBackgroundFundSheetSync } from "@/ui/api/market-fund-sheet.api";
import {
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
import type { ManualReturnsDrawerTab } from "@/ui/components/domain/historical/ManualReturnsDrawer";
import {
  computeDefaultBatchYear,
  extractBatchExistingYears,
} from "@/ui/components/domain/historical/useHistoricalComparisonFilters";

function useAnalysisOverlaysState() {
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

  return {
    instrumentDrawerOpen,
    setInstrumentDrawerOpen,
    editingInstrument,
    setEditingInstrument,
    instrumentSubmitError,
    setInstrumentSubmitError,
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
    batchDrawerOpen,
    setBatchDrawerOpen,
    batchSubmitError,
    setBatchSubmitError,
    deletingInstrument,
    setDeletingInstrument,
  };
}

function useAnalysisAuxiliaryQueries(params: {
  readonly overlays: ReturnType<typeof useAnalysisOverlaysState>;
  readonly allRows: readonly InstrumentComparisonRowDto[];
  readonly availableMaxYear: number | null | undefined;
}) {
  const { overlays, allRows, availableMaxYear } = params;

  const fullHistoryQuery = useInstrumentComparison(
    { onlyCommonYears: false },
    { enabled: overlays.batchDrawerOpen, keepPrevious: false },
  );
  const manualDetailQuery = useInstrumentDetail(
    overlays.manualDrawerInstrument?.id,
    undefined,
    { enabled: overlays.manualDrawerInstrument !== null, keepPrevious: false },
  );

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
  const manualHistoryError =
    overlays.manualDrawerInstrument !== null && manualDetailQuery.isError
      ? manualDetailQuery.error instanceof Error
        ? manualDetailQuery.error.message
        : "No se pudo cargar el histórico del instrumento."
      : null;

  return {
    manualDetailQuery,
    defaultBatchYear,
    batchExistingYears,
    manualDrawerYearRows,
    manualHistoryError,
  };
}

function useAnalysisCrudMutations(
  overlays: ReturnType<typeof useAnalysisOverlaysState>,
) {
  const createInstrumentMutation = useCreateAnalysisInstrument();
  const updateInstrumentMutation = useUpdateAnalysisInstrument();
  const deleteInstrumentMutation = useDeleteAnalysisInstrument();
  const { triggerBackgroundSync } = useBackgroundFundSheetSync();

  async function handleSubmitInstrument(values: CreateAnalysisInstrumentInput) {
    overlays.setInstrumentSubmitError(null);
    const editingInstrument = overlays.editingInstrument;
    const isEditing = editingInstrument !== null;
    const previousYahooTicker = editingInstrument?.yahooTicker ?? null;
    try {
      const savedInstrument =
        editingInstrument !== null
          ? await updateInstrumentMutation.mutateAsync({
              id: editingInstrument.id,
              input: values,
            })
          : await createInstrumentMutation.mutateAsync(values);
      toast.success(
        isEditing
          ? `Instrumento «${values.name}» actualizado.`
          : `Instrumento «${values.name}» añadido al comparador.`,
      );
      overlays.setInstrumentDrawerOpen(false);
      overlays.setEditingInstrument(null);

      void triggerBackgroundSync({
        yahooTicker: savedInstrument.yahooTicker,
        previousYahooTicker: isEditing ? previousYahooTicker : null,
      });
    } catch (err) {
      overlays.setInstrumentSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar el instrumento.",
      );
    }
  }

  async function handleConfirmDeleteInstrument() {
    if (overlays.deletingInstrument === null) {
      return;
    }
    try {
      await deleteInstrumentMutation.mutateAsync(overlays.deletingInstrument.id);
      toast.success(`Instrumento «${overlays.deletingInstrument.name}» eliminado.`);
      overlays.setDeletingInstrument(null);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el instrumento.",
      );
    }
  }

  return {
    isFormSubmitting:
      createInstrumentMutation.isPending || updateInstrumentMutation.isPending,
    isDeletePending: deleteInstrumentMutation.isPending,
    handleSubmitInstrument,
    handleConfirmDeleteInstrument,
  };
}

function useAnalysisReturnsMutations(
  overlays: ReturnType<typeof useAnalysisOverlaysState>,
) {
  const upsertAnnualMutation = useUpsertAnnualReturns();
  const upsertMonthlyMutation = useUpsertMonthlyReturns();
  const upsertByYearMutation = useUpsertAnnualReturnsByYear();
  const deleteAnnualMutation = useDeleteAnnualReturn();
  const previewCsvMutation = usePreviewInstrumentCsvImport();
  const importCsvMutation = useImportInstrumentCsv();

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

export function useAnalysisPageActions(params: {
  readonly allRows: readonly InstrumentComparisonRowDto[];
  readonly availableMaxYear: number | null | undefined;
}) {
  const overlays = useAnalysisOverlaysState();
  const aux = useAnalysisAuxiliaryQueries({ ...params, overlays });
  const crud = useAnalysisCrudMutations(overlays);
  const returns = useAnalysisReturnsMutations(overlays);

  function handleOpenCreateInstrument() {
    overlays.setEditingInstrument(null);
    overlays.setInstrumentSubmitError(null);
    overlays.setInstrumentDrawerOpen(true);
  }

  function handleOpenEditInstrument(instrument: AnalysisInstrumentDto) {
    overlays.setEditingInstrument(instrument);
    overlays.setInstrumentSubmitError(null);
    overlays.setInstrumentDrawerOpen(true);
  }

  function handleOpenManualDrawer(
    instrument: AnalysisInstrumentDto,
    tab: ManualReturnsDrawerTab,
  ) {
    overlays.setManualSubmitError(null);
    overlays.setManualDrawerTab(tab);
    overlays.setManualDrawerInstrument(instrument);
  }

  function handleOpenCsvImport(targetInstrument?: AnalysisInstrumentDto) {
    overlays.setCsvDefaultInstrumentId(targetInstrument?.id ?? null);
    overlays.setCsvDialogOpen(true);
  }

  function handleOpenYahooImport(targetInstrument?: AnalysisInstrumentDto) {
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

export type AnalysisPageActionsController = ReturnType<
  typeof useAnalysisPageActions
>;
