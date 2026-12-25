import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { TransactionType } from "@/shared/contracts/enums.contract";
import type {
  RecordTransactionInput,
  TransactionDto,
} from "@/shared/contracts/transactions.contract";
import { useAccounts } from "@/ui/api/accounts.api";
import {
  useRecordTransaction,
  useUpdateTransaction,
} from "@/ui/api/transactions.api";
import { useVehicles } from "@/ui/api/vehicles.api";
import {
  buildAccountSelectOptions,
  buildRecordTransactionPayload,
  buildUpdateTransactionPayload,
  buildVehicleSelectOptions,
  getDefaultTransactionFormValues,
  getParticipantVisibility,
  getTransactionDrawerErrorMessage,
  TransactionFormSchema,
  type TransactionFormValues,
} from "@/ui/components/domain/transaction-drawer/transaction-drawer.helpers";

interface UseTransactionSubmitParams {
  transaction: TransactionDto | null;
  onSuccess: (() => void) | undefined;
  onOpenChange: (open: boolean) => void;
}

function useTransactionSubmitActions({
  transaction,
  onSuccess,
  onOpenChange,
}: UseTransactionSubmitParams) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingLiquidationPayload, setPendingLiquidationPayload] =
    useState<RecordTransactionInput | null>(null);

  const recordMutation = useRecordTransaction();
  const updateMutation = useUpdateTransaction();

  async function executeRecord(payload: RecordTransactionInput) {
    setSubmitError(null);
    try {
      await recordMutation.mutateAsync(payload);
      toast.success(
        payload.isFullLiquidation === true
          ? "Venta registrada y vehículo archivado a 0,00 €"
          : "Movimiento registrado correctamente.",
      );
      setPendingLiquidationPayload(null);
      onSuccess?.();
      onOpenChange(false);
    } catch (err) {
      const message = getTransactionDrawerErrorMessage(
        err,
        "No se pudo registrar el movimiento. Inténtalo de nuevo.",
      );
      setPendingLiquidationPayload(null);
      setSubmitError(message);
      toast.error(message);
    }
  }

  async function executeUpdate(
    target: TransactionDto,
    values: TransactionFormValues,
  ) {
    try {
      const updatePayload = buildUpdateTransactionPayload(values);
      await updateMutation.mutateAsync({
        id: target.id,
        input: updatePayload,
      });
      toast.success("Movimiento actualizado correctamente.");
      onSuccess?.();
      onOpenChange(false);
    } catch (err) {
      const message = getTransactionDrawerErrorMessage(
        err,
        "No se pudo actualizar el movimiento. Inténtalo de nuevo.",
      );
      setSubmitError(message);
      toast.error(message);
    }
  }

  async function handleFormSubmit(values: TransactionFormValues) {
    setSubmitError(null);

    if (transaction !== null) {
      await executeUpdate(transaction, values);
      return;
    }

    let recordPayload: RecordTransactionInput;
    try {
      recordPayload = buildRecordTransactionPayload(values);
    } catch (err) {
      const message = getTransactionDrawerErrorMessage(
        err,
        "Los datos del movimiento no son válidos.",
      );
      setSubmitError(message);
      toast.error(message);
      return;
    }

    if (recordPayload.type === "sell" && recordPayload.isFullLiquidation) {
      setPendingLiquidationPayload(recordPayload);
      return;
    }

    await executeRecord(recordPayload);
  }

  return {
    submitError,
    setSubmitError,
    pendingLiquidationPayload,
    setPendingLiquidationPayload,
    isSubmitting: recordMutation.isPending || updateMutation.isPending,
    isRecording: recordMutation.isPending,
    executeRecord,
    handleFormSubmit,
  };
}

export interface UseTransactionDrawerParams {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: TransactionDto | null;
  defaultDate: string | undefined;
  onSuccess: (() => void) | undefined;
}

export function useTransactionDrawer({
  open,
  onOpenChange,
  transaction,
  defaultDate,
  onSuccess,
}: UseTransactionDrawerParams) {
  const isEditing = transaction !== null;
  const isEditingFullLiquidation =
    isEditing && transaction.isFullLiquidation === true;

  const accountsQuery = useAccounts(false, { enabled: open });
  const vehiclesQuery = useVehicles(
    { includeArchived: false },
    { enabled: open },
  );

  const submitActions = useTransactionSubmitActions({
    transaction,
    onSuccess,
    onOpenChange,
  });
  const { setSubmitError, setPendingLiquidationPayload } = submitActions;

  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(TransactionFormSchema),
    defaultValues: getDefaultTransactionFormValues(transaction, defaultDate),
  });
  const { reset, watch, setValue, clearErrors } = form;

  useEffect(() => {
    if (open) {
      reset(getDefaultTransactionFormValues(transaction, defaultDate));
      setSubmitError(null);
      setPendingLiquidationPayload(null);
    }
  }, [
    open,
    transaction,
    defaultDate,
    reset,
    setSubmitError,
    setPendingLiquidationPayload,
  ]);

  const activeAccounts = accountsQuery.data?.accounts;
  const activeVehicles = vehiclesQuery.data?.vehicles;

  const accountOptions = useMemo(
    () => buildAccountSelectOptions(activeAccounts, transaction),
    [activeAccounts, transaction],
  );
  const vehicleOptions = useMemo(
    () => buildVehicleSelectOptions(activeVehicles, transaction),
    [activeVehicles, transaction],
  );

  const selectedType = watch("type");
  const isFullLiquidation = watch("isFullLiquidation");
  const visibility = getParticipantVisibility(selectedType);

  function handleOpenChange(nextOpen: boolean) {
    if (submitActions.isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleTypeChange(nextType: TransactionType) {
    if (isEditingFullLiquidation) {
      return;
    }
    const nextVis = getParticipantVisibility(nextType);
    setValue("type", nextType, { shouldDirty: true });
    if (!nextVis.showSourceAccount) setValue("sourceAccountId", "");
    if (!nextVis.showTargetAccount) setValue("targetAccountId", "");
    if (!nextVis.showSourceVehicle) setValue("sourceVehicleId", "");
    if (!nextVis.showTargetVehicle) setValue("targetVehicleId", "");
    if (nextType !== "sell") setValue("isFullLiquidation", false);

    clearErrors([
      "sourceAccountId",
      "targetAccountId",
      "sourceVehicleId",
      "targetVehicleId",
      "isFullLiquidation",
    ]);
  }

  const pendingPayload = submitActions.pendingLiquidationPayload;
  const pendingLiquidationVehicleLabel =
    vehicleOptions.find((v) => v.id === pendingPayload?.sourceVehicleId)
      ?.label ?? "vehículo seleccionado";
  const pendingLiquidationAccountLabel =
    accountOptions.find((a) => a.id === pendingPayload?.targetAccountId)
      ?.label ?? "cuenta destino";

  return {
    isEditing,
    isEditingFullLiquidation,
    form,
    accountOptions,
    vehicleOptions,
    selectedType,
    isFullLiquidation,
    visibility,
    pendingLiquidationVehicleLabel,
    pendingLiquidationAccountLabel,
    handleOpenChange,
    handleTypeChange,
    ...submitActions,
  };
}
