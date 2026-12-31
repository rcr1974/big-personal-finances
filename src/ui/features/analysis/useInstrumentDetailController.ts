import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type {
  AnalysisInstrumentDto,
  CreateAnalysisInstrumentInput,
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import { ApiClientError } from "@/ui/api/http-client";
import { useBackgroundFundSheetSync } from "@/ui/api/market-fund-sheet.api";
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
import type { ManualReturnsDrawerTab } from "@/ui/components/domain/historical/ManualReturnsDrawer";

interface MutationCallbacks {
  onCloseManual: () => void;
  onManualError: (message: string | null) => void;
  onCloseMetadata: () => void;
  onMetadataError: (message: string | null) => void;
  onCloseDelete: () => void;
}

function useInstrumentDetailMutations(
  instrument: AnalysisInstrumentDto | null,
  callbacks: MutationCallbacks,
) {
  const navigate = useNavigate();
  const upsertAnnualMutation = useUpsertAnnualReturns();
  const upsertMonthlyMutation = useUpsertMonthlyReturns();
  const updateInstrumentMutation = useUpdateAnalysisInstrument();
  const deleteInstrumentMutation = useDeleteAnalysisInstrument();
  const previewCsvMutation = usePreviewInstrumentCsvImport();
  const importCsvMutation = useImportInstrumentCsv();
  const { triggerBackgroundSync } = useBackgroundFundSheetSync();

  async function handleSubmitAnnual(input: UpsertAnnualReturnsInput) {
    if (instrument === null) {
      return;
    }
    callbacks.onManualError(null);
    try {
      await upsertAnnualMutation.mutateAsync({
        instrumentId: instrument.id,
        input,
      });
      toast.success(
        `Rentabilidades anuales de «${instrument.name}» actualizadas.`,
      );
      callbacks.onCloseManual();
    } catch (err) {
      callbacks.onManualError(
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
    callbacks.onManualError(null);
    try {
      await upsertMonthlyMutation.mutateAsync({
        instrumentId: instrument.id,
        input,
      });
      toast.success(
        `Histórico mensual de «${instrument.name}» guardado correctamente.`,
      );
      callbacks.onCloseManual();
    } catch (err) {
      callbacks.onManualError(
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
    callbacks.onMetadataError(null);
    const previousYahooTicker = instrument.yahooTicker;
    try {
      const updated = await updateInstrumentMutation.mutateAsync({
        id: instrument.id,
        input: values,
      });
      toast.success(`Instrumento «${values.name}» actualizado.`);
      callbacks.onCloseMetadata();

      void triggerBackgroundSync({
        yahooTicker: updated.yahooTicker,
        previousYahooTicker,
      });
    } catch (err) {
      callbacks.onMetadataError(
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
      callbacks.onCloseDelete();
      void navigate("/analysis", { replace: true });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el instrumento.",
      );
    }
  }

  return {
    previewCsvMutation,
    importCsvMutation,
    isSavingManual:
      upsertAnnualMutation.isPending || upsertMonthlyMutation.isPending,
    isUpdatingMetadata: updateInstrumentMutation.isPending,
    isDeleting: deleteInstrumentMutation.isPending,
    handleSubmitAnnual,
    handleSubmitMonthly,
    handleSubmitMetadata,
    handleConfirmDelete,
  };
}

export function useInstrumentDetailController(id: string | undefined) {
  const [selectedYear, setSelectedYear] = useState<number | undefined>(
    undefined,
  );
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

  useEffect(() => {
    setSelectedYear(undefined);
  }, [id]);

  const detailQuery = useInstrumentDetail(id, selectedYear, {
    keepPrevious: true,
  });
  const instrumentsListQuery = useAnalysisInstruments({
    enabled: csvDialogOpen || metadataDrawerOpen,
  });

  const detail = detailQuery.data;
  const instrument = detail?.instrument ?? null;
  const yearRows = useMemo(() => detail?.yearRows ?? [], [detail?.yearRows]);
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

  const usedVehicleIds = useMemo(
    () =>
      (instrumentsListQuery.data?.instruments ?? [])
        .map((item) => item.linkedVehicleId)
        .filter((vehicleId): vehicleId is string => vehicleId !== null),
    [instrumentsListQuery.data?.instruments],
  );

  const csvInstruments = useMemo(() => {
    const listed = instrumentsListQuery.data?.instruments;
    if (listed !== undefined && listed.length > 0) {
      return listed;
    }
    return instrument !== null ? [instrument] : [];
  }, [instrumentsListQuery.data?.instruments, instrument]);

  const mutations = useInstrumentDetailMutations(instrument, {
    onCloseManual: () => setManualDrawerOpen(false),
    onManualError: setManualSubmitError,
    onCloseMetadata: () => setMetadataDrawerOpen(false),
    onMetadataError: setMetadataSubmitError,
    onCloseDelete: () => setDeleteConfirmOpen(false),
  });

  function openManualDrawer(tab: ManualReturnsDrawerTab, year?: number | null) {
    setManualDrawerTab(tab);
    setManualDrawerYear(year ?? activeYear);
    setManualSubmitError(null);
    setManualDrawerOpen(true);
  }

  return {
    detailQuery,
    detail,
    instrument,
    yearRows,
    availableYears: detail?.availableYears ?? [],
    activeYear,
    usedVehicleIds,
    csvInstruments,
    isNotFoundError:
      detailQuery.isError &&
      detailQuery.error instanceof ApiClientError &&
      detailQuery.error.status === 404,
    isInitialLoading: detailQuery.isLoading && detail === undefined,
    setSelectedYear,
    manualDrawerOpen,
    setManualDrawerOpen,
    manualDrawerTab,
    manualDrawerYear,
    manualSubmitError,
    setManualSubmitError,
    csvDialogOpen,
    setCsvDialogOpen,
    yahooDialogOpen,
    setYahooDialogOpen,
    metadataDrawerOpen,
    setMetadataDrawerOpen,
    metadataSubmitError,
    setMetadataSubmitError,
    deleteConfirmOpen,
    setDeleteConfirmOpen,
    openManualDrawer,
    ...mutations,
  };
}
