import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { ProfileEnrichFieldKey } from "@/shared/contracts/enums.contract";
import type {
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import type { WatchlistProfileProposedPatchDto } from "@/shared/contracts/profile-enrichment.contract";
import type {
  CreateWatchlistInstrumentInput,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { buildSelectedProfileUpdatePatch } from "@/ui/features/watchlist/yahoo-profile/watchlist-yahoo-profile.helpers";
import { ApiClientError } from "@/ui/api/http-client";
import { useBackgroundFundSheetSync } from "@/ui/api/market-fund-sheet.api";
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
import type { ManualReturnsDrawerTab } from "@/ui/components/domain/historical/ManualReturnsDrawer";

interface WatchlistMutationCallbacks {
  onCloseForm: () => void;
  onFormError: (message: string | null) => void;
  onCloseManual: () => void;
  onManualError: (message: string | null) => void;
  onCloseDelete: () => void;
}

function useWatchlistDetailReturnsMutations(
  instrument: WatchlistInstrumentDto | null,
  callbacks: Pick<WatchlistMutationCallbacks, "onCloseManual" | "onManualError">,
) {
  const upsertAnnualMutation = useUpsertWatchlistAnnualReturns();
  const upsertMonthlyMutation = useUpsertWatchlistMonthlyReturns();
  const previewCsvMutation = usePreviewWatchlistCsvImport();
  const importCsvMutation = useImportWatchlistCsv();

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

  return {
    previewCsvMutation,
    importCsvMutation,
    isSavingManual:
      upsertAnnualMutation.isPending || upsertMonthlyMutation.isPending,
    handleSubmitAnnual,
    handleSubmitMonthly,
  };
}

function useWatchlistDetailMutations(
  instrument: WatchlistInstrumentDto | null,
  callbacks: WatchlistMutationCallbacks,
) {
  const navigate = useNavigate();
  const updateMutation = useUpdateWatchlistInstrument();
  const deleteMutation = useDeleteWatchlistInstrument();
  const { triggerBackgroundSync } = useBackgroundFundSheetSync();
  const returnsMutations = useWatchlistDetailReturnsMutations(
    instrument,
    callbacks,
  );

  async function handleSubmitForm(values: CreateWatchlistInstrumentInput) {
    if (instrument === null) {
      return;
    }
    callbacks.onFormError(null);
    const previousYahooTicker = instrument.yahooTicker;
    try {
      const updated = await updateMutation.mutateAsync({
        id: instrument.id,
        input: values,
      });
      toast.success(`Ficha de «${values.name}» actualizada.`);
      callbacks.onCloseForm();

      void triggerBackgroundSync({
        yahooTicker: updated.yahooTicker,
        previousYahooTicker,
      });
    } catch (err) {
      callbacks.onFormError(
        err instanceof Error
          ? err.message
          : "No se pudo actualizar la ficha del instrumento.",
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
      callbacks.onCloseDelete();
      void navigate("/watchlist", { replace: true });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el instrumento de la Watchlist.",
      );
    }
  }

  async function handleApplyYahooProfile(
    selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
    proposedPatch: WatchlistProfileProposedPatchDto,
  ) {
    if (instrument === null || selectedKeys.size === 0) {
      return;
    }
    const patch = buildSelectedProfileUpdatePatch(selectedKeys, proposedPatch);
    await updateMutation.mutateAsync({ id: instrument.id, input: patch });
    const count = selectedKeys.size;
    toast.success(
      `Ficha actualizada con ${count} ${count === 1 ? "campo" : "campos"} desde Yahoo Finance.`,
    );
  }

  return {
    ...returnsMutations,
    isUpdatingForm: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
    handleSubmitForm,
    handleApplyYahooProfile,
    handleConfirmDelete,
  };
}

export function useWatchlistDetailController(id: string | undefined) {
  const [selectedYear, setSelectedYear] = useState<number | undefined>(
    undefined,
  );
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
  const [yahooProfileDialogOpen, setYahooProfileDialogOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    setSelectedYear(undefined);
  }, [id]);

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

  const mutations = useWatchlistDetailMutations(instrument, {
    onCloseForm: () => setFormDrawerOpen(false),
    onFormError: setFormSubmitError,
    onCloseManual: () => setManualDrawerOpen(false),
    onManualError: setManualSubmitError,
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
    csvInstruments,
    benchmarkOptions,
    availableTags,
    canCopyToAnalysis:
      instrument !== null &&
      !instrument.isBenchmark &&
      instrument.type !== "index",
    isNotFoundError:
      detailQuery.isError &&
      detailQuery.error instanceof ApiClientError &&
      detailQuery.error.status === 404,
    isInitialLoading: detailQuery.isLoading && detail === undefined,
    setSelectedYear,
    copyDialogOpen,
    setCopyDialogOpen,
    formDrawerOpen,
    setFormDrawerOpen,
    formSubmitError,
    setFormSubmitError,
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
    yahooProfileDialogOpen,
    setYahooProfileDialogOpen,
    deleteConfirmOpen,
    setDeleteConfirmOpen,
    openManualDrawer,
    ...mutations,
  };
}
