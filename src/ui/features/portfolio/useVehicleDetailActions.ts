import { useState } from "react";
import { toast } from "sonner";
import type { ValuationDto } from "@/shared/contracts/portfolio.contract";
import type {
  CreateVehicleInput,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import { useBackgroundFundSheetSync } from "@/ui/api/market-fund-sheet.api";
import {
  useDeleteValuation,
  useUpsertValuation,
} from "@/ui/api/portfolio.api";
import { useUpdateVehicle } from "@/ui/api/vehicles.api";
import { getPortfolioErrorMessage } from "@/ui/features/portfolio/utils";
import {
  isArchivedDuplicateError,
  useArchivedDuplicatePrompt,
} from "@/ui/features/portfolio/useArchivedDuplicatePrompt";
import type { ValuationDrawerSubmitPayload } from "@/ui/features/portfolio/ValuationDrawer";

function useVehicleValuationActions(
  vehicle: VehicleDto | null,
  setActionError: (message: string | null) => void,
) {
  const [valuationDrawerOpen, setValuationDrawerOpen] = useState(false);
  const [editingValuation, setEditingValuation] = useState<ValuationDto | null>(
    null,
  );
  const [valuationError, setValuationError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ValuationDto | null>(null);

  const upsertValuationMutation = useUpsertValuation();
  const deleteValuationMutation = useDeleteValuation();

  function handleOpenCreateValuation() {
    setEditingValuation(null);
    setValuationError(null);
    setActionError(null);
    setValuationDrawerOpen(true);
  }

  function handleOpenEditValuation(valuation: ValuationDto) {
    setEditingValuation(valuation);
    setValuationError(null);
    setActionError(null);
    setValuationDrawerOpen(true);
  }

  function handleValuationDrawerOpenChange(nextOpen: boolean) {
    setValuationDrawerOpen(nextOpen);
    if (!nextOpen) {
      setEditingValuation(null);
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

  async function handleConfirmDeleteValuation() {
    if (deleteTarget === null || vehicle === null) {
      return;
    }

    setActionError(null);
    try {
      await deleteValuationMutation.mutateAsync({
        vehicleId: vehicle.id,
        yearMonth: deleteTarget.yearMonth,
      });
      toast.success(
        `Valoración de ${formatYearMonthLong(deleteTarget.yearMonth)} eliminada correctamente.`,
      );
      setDeleteTarget(null);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo eliminar la valoración.",
      );
      setDeleteTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  return {
    valuationDrawerOpen,
    editingValuation,
    valuationError,
    deleteTarget,
    setDeleteTarget,
    isSavingValuation: upsertValuationMutation.isPending,
    isDeletingValuation: deleteValuationMutation.isPending,
    handleOpenCreateValuation,
    handleOpenEditValuation,
    handleValuationDrawerOpenChange,
    handleValuationSubmit,
    handleConfirmDeleteValuation,
  };
}

export function useVehicleDetailActions(vehicle: VehicleDto | null) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [vehicleDrawerOpen, setVehicleDrawerOpen] = useState(false);
  const [vehicleDrawerError, setVehicleDrawerError] = useState<string | null>(
    null,
  );

  const updateVehicleMutation = useUpdateVehicle();
  const { triggerBackgroundSync } = useBackgroundFundSheetSync();
  const valuationActions = useVehicleValuationActions(vehicle, setActionError);
  const archivedDuplicate = useArchivedDuplicatePrompt(handleVehicleSubmit);

  function handleOpenEditVehicle() {
    setVehicleDrawerError(null);
    archivedDuplicate.clearArchivedDuplicatePrompt();
    setVehicleDrawerOpen(true);
  }

  function handleVehicleDrawerOpenChange(nextOpen: boolean) {
    setVehicleDrawerOpen(nextOpen);
    if (!nextOpen) {
      setVehicleDrawerError(null);
      archivedDuplicate.clearArchivedDuplicatePrompt();
    }
  }

  async function handleVehicleSubmit(values: CreateVehicleInput) {
    if (vehicle === null) {
      return;
    }

    setVehicleDrawerError(null);
    const previousYahooTicker = vehicle.yahooTicker;

    try {
      const updatedVehicle = await updateVehicleMutation.mutateAsync({
        id: vehicle.id,
        input: values,
      });
      toast.success(`Vehículo «${values.name}» actualizado correctamente.`);
      setVehicleDrawerOpen(false);

      void triggerBackgroundSync({
        yahooTicker: updatedVehicle.yahooTicker,
        previousYahooTicker,
      });
    } catch (err) {
      if (isArchivedDuplicateError(err)) {
        archivedDuplicate.openArchivedDuplicatePrompt({
          message: err.message,
          isEditing: true,
          payload: values,
        });
        return;
      }
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo actualizar el vehículo.",
      );
      setVehicleDrawerError(message);
      toast.error(message);
    }
  }

  return {
    actionError,
    setActionError,
    vehicleDrawerOpen,
    vehicleDrawerError,
    isUpdatingVehicle: updateVehicleMutation.isPending,
    handleOpenEditVehicle,
    handleVehicleDrawerOpenChange,
    handleVehicleSubmit,
    archivedDuplicatePrompt: archivedDuplicate.archivedDuplicatePrompt,
    clearArchivedDuplicatePrompt: archivedDuplicate.clearArchivedDuplicatePrompt,
    handleConfirmArchivedDuplicate:
      archivedDuplicate.handleConfirmArchivedDuplicate,
    ...valuationActions,
  };
}
