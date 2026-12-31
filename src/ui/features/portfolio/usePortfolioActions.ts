import { useState } from "react";
import { toast } from "sonner";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import type {
  CreateVehicleInput,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import { useBackgroundFundSheetSync } from "@/ui/api/market-fund-sheet.api";
import { useUpsertValuation } from "@/ui/api/portfolio.api";
import {
  useArchiveVehicle,
  useCreateVehicle,
  useDeleteVehicle,
  useUnarchiveVehicle,
  useUpdateVehicle,
} from "@/ui/api/vehicles.api";
import { getPortfolioErrorMessage } from "@/ui/features/portfolio/utils";
import {
  isArchivedDuplicateError,
  useArchivedDuplicatePrompt,
} from "@/ui/features/portfolio/useArchivedDuplicatePrompt";
import type { ValuationDrawerSubmitPayload } from "@/ui/features/portfolio/ValuationDrawer";

function useVehicleLifecycleActions(
  setActionError: (message: string | null) => void,
) {
  const [archiveTarget, setArchiveTarget] = useState<VehicleDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VehicleDto | null>(null);

  const archiveMutation = useArchiveVehicle();
  const unarchiveMutation = useUnarchiveVehicle();
  const deleteMutation = useDeleteVehicle();

  async function handleConfirmArchive() {
    if (archiveTarget === null) {
      return;
    }

    setActionError(null);
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      toast.success(
        `Vehículo «${archiveTarget.name}» archivado correctamente.`,
      );
      setArchiveTarget(null);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo archivar el vehículo. Comprueba que su valor actual sea 0,00 €.",
      );
      setArchiveTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleUnarchive(vehicle: VehicleDto) {
    setActionError(null);
    try {
      await unarchiveMutation.mutateAsync(vehicle.id);
      toast.success(`Vehículo «${vehicle.name}» reactivado correctamente.`);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo reactivar el vehículo.",
      );
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleConfirmDelete() {
    if (deleteTarget === null) {
      return;
    }

    setActionError(null);
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success(`Vehículo «${deleteTarget.name}» eliminado correctamente.`);
      setDeleteTarget(null);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo eliminar el vehículo.",
      );
      setDeleteTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  return {
    archiveTarget,
    setArchiveTarget,
    deleteTarget,
    setDeleteTarget,
    isArchiving: archiveMutation.isPending,
    isUnarchiving: unarchiveMutation.isPending,
    isDeleting: deleteMutation.isPending,
    handleConfirmArchive,
    handleUnarchive,
    handleConfirmDelete,
  };
}

function useValuationDrawerActions(
  setActionError: (message: string | null) => void,
) {
  const [valuationTarget, setValuationTarget] =
    useState<PortfolioPositionDto | null>(null);
  const [valuationError, setValuationError] = useState<string | null>(null);
  const upsertValuationMutation = useUpsertValuation();

  function handleOpenValuation(position: PortfolioPositionDto) {
    setValuationTarget(position);
    setValuationError(null);
    setActionError(null);
  }

  function handleValuationDrawerOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setValuationTarget(null);
      setValuationError(null);
    }
  }

  async function handleValuationSubmit(payload: ValuationDrawerSubmitPayload) {
    setValuationError(null);
    try {
      await upsertValuationMutation.mutateAsync(payload);
      toast.success(
        `Valoración de ${formatYearMonthLong(payload.yearMonth)} guardada correctamente.`,
      );
      handleValuationDrawerOpenChange(false);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo guardar la valoración. Inténtalo de nuevo.",
      );
      setValuationError(message);
      toast.error(message);
    }
  }

  return {
    valuationTarget,
    valuationError,
    isValuationSubmitting: upsertValuationMutation.isPending,
    handleOpenValuation,
    handleValuationDrawerOpenChange,
    handleValuationSubmit,
  };
}

export function usePortfolioActions() {
  const [vehicleDrawerOpen, setVehicleDrawerOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleDto | null>(null);
  const [vehicleDrawerError, setVehicleDrawerError] = useState<string | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const createMutation = useCreateVehicle();
  const updateMutation = useUpdateVehicle();
  const { triggerBackgroundSync } = useBackgroundFundSheetSync();
  const lifecycle = useVehicleLifecycleActions(setActionError);
  const valuation = useValuationDrawerActions(setActionError);
  const archivedDuplicate = useArchivedDuplicatePrompt(handleVehicleSubmit);

  function handleOpenCreate() {
    setEditingVehicle(null);
    setVehicleDrawerError(null);
    archivedDuplicate.clearArchivedDuplicatePrompt();
    setVehicleDrawerOpen(true);
  }

  function handleOpenEdit(vehicle: VehicleDto) {
    setEditingVehicle(vehicle);
    setVehicleDrawerError(null);
    setActionError(null);
    archivedDuplicate.clearArchivedDuplicatePrompt();
    setVehicleDrawerOpen(true);
  }

  function handleVehicleDrawerOpenChange(nextOpen: boolean) {
    setVehicleDrawerOpen(nextOpen);
    if (!nextOpen) {
      setEditingVehicle(null);
      setVehicleDrawerError(null);
      archivedDuplicate.clearArchivedDuplicatePrompt();
    }
  }

  async function handleVehicleSubmit(values: CreateVehicleInput) {
    setVehicleDrawerError(null);
    const isEditing = editingVehicle !== null;
    const previousYahooTicker = editingVehicle?.yahooTicker ?? null;

    try {
      const savedVehicle = isEditing
        ? await updateMutation.mutateAsync({
            id: editingVehicle.id,
            input: values,
          })
        : await createMutation.mutateAsync(values);

      toast.success(
        isEditing
          ? `Vehículo «${values.name}» actualizado correctamente.`
          : `Vehículo «${values.name}» creado correctamente.`,
      );
      handleVehicleDrawerOpenChange(false);

      void triggerBackgroundSync({
        yahooTicker: savedVehicle.yahooTicker,
        previousYahooTicker: isEditing ? previousYahooTicker : null,
      });
    } catch (err) {
      if (isArchivedDuplicateError(err)) {
        archivedDuplicate.openArchivedDuplicatePrompt({
          message: err.message,
          isEditing,
          payload: values,
        });
        return;
      }
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo guardar el vehículo. Inténtalo de nuevo.",
      );
      setVehicleDrawerError(message);
      toast.error(message);
    }
  }

  return {
    vehicleDrawerOpen,
    editingVehicle,
    vehicleDrawerError,
    actionError,
    setActionError,
    isVehicleSubmitting: createMutation.isPending || updateMutation.isPending,
    handleOpenCreate,
    handleOpenEdit,
    handleVehicleDrawerOpenChange,
    handleVehicleSubmit,
    archivedDuplicatePrompt: archivedDuplicate.archivedDuplicatePrompt,
    clearArchivedDuplicatePrompt: archivedDuplicate.clearArchivedDuplicatePrompt,
    handleConfirmArchivedDuplicate:
      archivedDuplicate.handleConfirmArchivedDuplicate,
    ...valuation,
    ...lifecycle,
  };
}
