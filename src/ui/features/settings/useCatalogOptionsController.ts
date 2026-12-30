import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  type CatalogOptionDto,
  type CatalogType,
  MAX_CATALOG_OPTIONS_PER_TYPE,
} from "@/shared/contracts/catalog-options.contract";
import {
  type UpdateCatalogOptionMutationVariables,
  useCatalogOptions,
  useCreateCatalogOption,
  useDeleteCatalogOption,
  useUpdateCatalogOption,
} from "@/ui/api/catalog-options.api";
import { getSettingsErrorMessage } from "@/ui/features/settings/utils";

export type CatalogOptionDialogState =
  | { readonly open: false }
  | {
      readonly open: true;
      readonly mode: "create";
      readonly catalogType: CatalogType;
    }
  | {
      readonly open: true;
      readonly mode: "edit";
      readonly option: CatalogOptionDto;
    };

export interface CatalogOptionFormPayload {
  readonly label: string;
  readonly shortLabel: string | null;
}

interface SwapOrderPair {
  readonly optionId: string;
  readonly originalOptionOrder: number;
  readonly nextOptionOrder: number;
  readonly neighborId: string;
  readonly nextNeighborOrder: number;
}

function sortOptions(options: readonly CatalogOptionDto[]): CatalogOptionDto[] {
  return [...options].sort((a, b) => a.sortOrder - b.sortOrder);
}

function computeSwapPair(
  list: readonly CatalogOptionDto[],
  option: CatalogOptionDto,
  direction: "up" | "down",
): SwapOrderPair | null {
  const currentIndex = list.findIndex((item) => item.id === option.id);
  const targetIndex =
    direction === "up" ? currentIndex - 1 : currentIndex + 1;
  const neighbor = list[targetIndex];
  if (currentIndex < 0 || neighbor === undefined) {
    return null;
  }

  const sameOrder = option.sortOrder === neighbor.sortOrder;
  return {
    optionId: option.id,
    originalOptionOrder: option.sortOrder,
    nextOptionOrder: sameOrder ? targetIndex : neighbor.sortOrder,
    neighborId: neighbor.id,
    nextNeighborOrder: sameOrder ? currentIndex : option.sortOrder,
  };
}

async function applyOrderSwapWithRollback(
  swap: SwapOrderPair,
  mutateAsync: (
    vars: UpdateCatalogOptionMutationVariables,
  ) => Promise<CatalogOptionDto>,
): Promise<void> {
  await mutateAsync({
    id: swap.optionId,
    input: { sortOrder: swap.nextOptionOrder },
  });

  try {
    await mutateAsync({
      id: swap.neighborId,
      input: { sortOrder: swap.nextNeighborOrder },
    });
  } catch (error) {
    await mutateAsync({
      id: swap.optionId,
      input: { sortOrder: swap.originalOptionOrder },
    }).catch(() => undefined);
    throw error;
  }
}

function useCatalogOptionDelete(
  setActionError: (message: string | null) => void,
) {
  const [deleteTarget, setDeleteTarget] = useState<CatalogOptionDto | null>(
    null,
  );
  const deleteMutation = useDeleteCatalogOption();

  async function confirmDelete(): Promise<void> {
    if (deleteTarget === null) {
      return;
    }
    setActionError(null);
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success(`Tipo "${deleteTarget.label}" eliminado`);
    } catch (error) {
      const message = getSettingsErrorMessage(
        error,
        "No se pudo eliminar el tipo seleccionado.",
      );
      setActionError(message);
      toast.error(message);
    } finally {
      setDeleteTarget(null);
    }
  }

  return {
    deleteTarget,
    setDeleteTarget,
    confirmDelete,
    isDeleting: deleteMutation.isPending,
  };
}

function useCatalogOptionRowActions(params: {
  accountOptions: readonly CatalogOptionDto[];
  vehicleOptions: readonly CatalogOptionDto[];
  setActionError: (message: string | null) => void;
}) {
  const [busyOptionId, setBusyOptionId] = useState<string | null>(null);
  const updateMutation = useUpdateCatalogOption();
  const deleteActions = useCatalogOptionDelete(params.setActionError);

  async function moveOption(
    option: CatalogOptionDto,
    direction: "up" | "down",
  ): Promise<void> {
    const list =
      option.catalogType === "account_type"
        ? params.accountOptions
        : params.vehicleOptions;
    const swap = computeSwapPair(list, option, direction);
    if (swap === null) {
      return;
    }

    params.setActionError(null);
    setBusyOptionId(option.id);
    try {
      await applyOrderSwapWithRollback(swap, updateMutation.mutateAsync);
    } catch (error) {
      const message = getSettingsErrorMessage(
        error,
        "No se pudo cambiar el orden del tipo.",
      );
      params.setActionError(message);
      toast.error(message);
    } finally {
      setBusyOptionId(null);
    }
  }

  async function toggleOptionActive(option: CatalogOptionDto): Promise<void> {
    params.setActionError(null);
    setBusyOptionId(option.id);
    try {
      await updateMutation.mutateAsync({
        id: option.id,
        input: { isActive: !option.isActive },
      });
      toast.success(
        option.isActive
          ? `"${option.label}" ocultado en selectores`
          : `"${option.label}" visible de nuevo`,
      );
    } catch (error) {
      const message = getSettingsErrorMessage(
        error,
        "No se pudo cambiar la visibilidad del tipo.",
      );
      params.setActionError(message);
      toast.error(message);
    } finally {
      setBusyOptionId(null);
    }
  }

  return {
    busyOptionId,
    moveOption,
    toggleOptionActive,
    ...deleteActions,
  };
}

export function useCatalogOptionsController() {
  const [activeTab, setActiveTab] = useState<CatalogType>("account_type");
  const [dialogState, setDialogState] = useState<CatalogOptionDialogState>({
    open: false,
  });
  const [actionError, setActionError] = useState<string | null>(null);

  const catalogQuery = useCatalogOptions();
  const createMutation = useCreateCatalogOption();
  const updateMutation = useUpdateCatalogOption();

  const accountOptions = useMemo(
    () => sortOptions(catalogQuery.data?.accountTypes ?? []),
    [catalogQuery.data?.accountTypes],
  );
  const vehicleOptions = useMemo(
    () => sortOptions(catalogQuery.data?.vehicleTypes ?? []),
    [catalogQuery.data?.vehicleTypes],
  );
  const currentOptions =
    activeTab === "account_type" ? accountOptions : vehicleOptions;

  const rowActions = useCatalogOptionRowActions({
    accountOptions,
    vehicleOptions,
    setActionError,
  });

  async function submitDialog(payload: CatalogOptionFormPayload): Promise<void> {
    if (!dialogState.open) {
      return;
    }
    if (dialogState.mode === "create") {
      await createMutation.mutateAsync({
        catalogType: dialogState.catalogType,
        label: payload.label,
        shortLabel: payload.shortLabel,
      });
      toast.success("Tipo creado correctamente");
      setDialogState({ open: false });
      return;
    }
    await updateMutation.mutateAsync({
      id: dialogState.option.id,
      input: { label: payload.label, shortLabel: payload.shortLabel },
    });
    toast.success("Tipo actualizado");
    setDialogState({ open: false });
  }

  return {
    activeTab,
    setActiveTab,
    catalogQuery,
    accountOptions,
    vehicleOptions,
    currentOptions,
    canCreate: currentOptions.length < MAX_CATALOG_OPTIONS_PER_TYPE,
    dialogState,
    openCreateDialog: () => {
      setActionError(null);
      setDialogState({ open: true, mode: "create", catalogType: activeTab });
    },
    openEditDialog: (option: CatalogOptionDto) => {
      setActionError(null);
      setDialogState({ open: true, mode: "edit", option });
    },
    closeDialog: () => setDialogState({ open: false }),
    submitDialog,
    isSubmittingDialog: createMutation.isPending || updateMutation.isPending,
    actionError,
    ...rowActions,
  };
}
