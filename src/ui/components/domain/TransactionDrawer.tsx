import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { IsoDateSchema } from "@/shared/contracts/common.contract";
import {
  type TransactionType,
  TransactionTypeSchema,
} from "@/shared/contracts/enums.contract";
import {
  PositiveCentsSchema,
  type RecordTransactionInput,
  RecordTransactionInputSchema,
  type TransactionDto,
  UpdateTransactionInputSchema,
} from "@/shared/contracts/transactions.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { useAccounts } from "@/ui/api/accounts.api";
import {
  useRecordTransaction,
  useUpdateTransaction,
} from "@/ui/api/transactions.api";
import { useVehicles } from "@/ui/api/vehicles.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Switch } from "@/ui/components/ui/switch";
import { Textarea } from "@/ui/components/ui/textarea";
import { cn } from "@/ui/lib/utils";

const FORM_ID = "transaction-drawer-form";

const TRANSACTION_TYPE_OPTIONS: ReadonlyArray<{
  value: TransactionType;
  label: string;
}> = [
  { value: "transfer", label: "Transferencia" },
  { value: "buy", label: "Compra" },
  { value: "sell", label: "Venta" },
  { value: "switch", label: "Traspaso" },
];

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

const TransactionFormSchema = z
  .object({
    date: IsoDateSchema,
    type: TransactionTypeSchema,
    sourceAccountId: z.string(),
    targetAccountId: z.string(),
    sourceVehicleId: z.string(),
    targetVehicleId: z.string(),
    amountCents: z.number().int().nullable(),
    isFullLiquidation: z.boolean(),
    notes: z.string().trim().max(500, "Máximo 500 caracteres"),
  })
  .superRefine((data, ctx) => {
    if (
      data.amountCents === null ||
      !PositiveCentsSchema.safeParse(data.amountCents).success
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amountCents"],
        message: "El importe debe ser mayor que 0,00 €",
      });
    }

    if (data.isFullLiquidation && data.type !== "sell") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isFullLiquidation"],
        message: "La liquidación total solo aplica a ventas/reembolsos",
      });
    }

    if (data.type === "transfer") {
      if (data.sourceAccountId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sourceAccountId"],
          message: "Selecciona la cuenta origen",
        });
      }
      if (data.targetAccountId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetAccountId"],
          message: "Selecciona la cuenta destino",
        });
      } else if (data.sourceAccountId === data.targetAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetAccountId"],
          message: "La cuenta destino debe ser distinta de la origen",
        });
      }
    }

    if (data.type === "buy") {
      if (data.sourceAccountId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sourceAccountId"],
          message: "Selecciona la cuenta origen",
        });
      }
      if (data.targetVehicleId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetVehicleId"],
          message: "Selecciona el vehículo destino",
        });
      }
    }

    if (data.type === "sell") {
      if (data.sourceVehicleId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sourceVehicleId"],
          message: "Selecciona el vehículo origen",
        });
      }
      if (data.targetAccountId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetAccountId"],
          message: "Selecciona la cuenta destino",
        });
      }
    }

    if (data.type === "switch") {
      if (data.sourceVehicleId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sourceVehicleId"],
          message: "Selecciona el vehículo origen",
        });
      }
      if (data.targetVehicleId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetVehicleId"],
          message: "Selecciona el vehículo destino",
        });
      } else if (data.sourceVehicleId === data.targetVehicleId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetVehicleId"],
          message: "El vehículo destino debe ser distinto del origen",
        });
      }
    }
  });

type TransactionFormValues = z.infer<typeof TransactionFormSchema>;

interface SelectOption {
  id: string;
  label: string;
}

function getDefaultValues(
  transaction: TransactionDto | null | undefined,
  defaultDate?: string,
): TransactionFormValues {
  if (transaction !== null && transaction !== undefined) {
    return {
      date: transaction.date,
      type: transaction.type,
      sourceAccountId: transaction.sourceAccountId ?? "",
      targetAccountId: transaction.targetAccountId ?? "",
      sourceVehicleId: transaction.sourceVehicleId ?? "",
      targetVehicleId: transaction.targetVehicleId ?? "",
      amountCents: transaction.amountCents,
      isFullLiquidation: transaction.isFullLiquidation,
      notes: transaction.notes ?? "",
    };
  }

  return {
    date: defaultDate ?? getTodayIsoDate(),
    type: "transfer",
    sourceAccountId: "",
    targetAccountId: "",
    sourceVehicleId: "",
    targetVehicleId: "",
    amountCents: null,
    isFullLiquidation: false,
    notes: "",
  };
}

function buildParticipantsPayload(values: TransactionFormValues) {
  return {
    sourceAccountId:
      values.type === "transfer" || values.type === "buy"
        ? values.sourceAccountId
        : null,
    targetAccountId:
      values.type === "transfer" || values.type === "sell"
        ? values.targetAccountId
        : null,
    sourceVehicleId:
      values.type === "sell" || values.type === "switch"
        ? values.sourceVehicleId
        : null,
    targetVehicleId:
      values.type === "buy" || values.type === "switch"
        ? values.targetVehicleId
        : null,
  };
}

export interface TransactionDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction?: TransactionDto | null;
  defaultDate?: string;
  onSuccess?: () => void;
}

export function TransactionDrawer({
  open,
  onOpenChange,
  transaction = null,
  defaultDate,
  onSuccess,
}: TransactionDrawerProps) {
  const isEditing = transaction !== null;
  const isEditingFullLiquidation =
    isEditing && transaction.isFullLiquidation === true;

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingLiquidationPayload, setPendingLiquidationPayload] =
    useState<RecordTransactionInput | null>(null);

  const accountsQuery = useAccounts(false, { enabled: open });
  const vehiclesQuery = useVehicles(
    { includeArchived: false },
    { enabled: open },
  );
  const recordMutation = useRecordTransaction();
  const updateMutation = useUpdateTransaction();

  const isSubmitting = recordMutation.isPending || updateMutation.isPending;

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(TransactionFormSchema),
    defaultValues: getDefaultValues(transaction, defaultDate),
  });

  useEffect(() => {
    if (open) {
      reset(getDefaultValues(transaction, defaultDate));
      setSubmitError(null);
      setPendingLiquidationPayload(null);
    }
  }, [open, transaction, defaultDate, reset]);

  const activeAccounts = accountsQuery.data?.accounts;
  const activeVehicles = vehiclesQuery.data?.vehicles;

  const accountOptions = useMemo<SelectOption[]>(() => {
    const options: SelectOption[] = (activeAccounts ?? []).map((acc) => ({
      id: acc.id,
      label: `${acc.name} — ${acc.institution}`,
    }));

    if (transaction !== null) {
      const refs: Array<{ id: string | null; name: string | null }> = [
        {
          id: transaction.sourceAccountId,
          name: transaction.sourceAccountName,
        },
        {
          id: transaction.targetAccountId,
          name: transaction.targetAccountName,
        },
      ];
      for (const ref of refs) {
        if (
          ref.id !== null &&
          !options.some((option) => option.id === ref.id)
        ) {
          options.push({
            id: ref.id,
            label: `${ref.name ?? "Cuenta"} (archivada)`,
          });
        }
      }
    }

    return options;
  }, [activeAccounts, transaction]);

  const vehicleOptions = useMemo<SelectOption[]>(() => {
    const options: SelectOption[] = (activeVehicles ?? []).map((veh) => ({
      id: veh.id,
      label: `${veh.name} — ${veh.institution}`,
    }));

    if (transaction !== null) {
      const refs: Array<{ id: string | null; name: string | null }> = [
        {
          id: transaction.sourceVehicleId,
          name: transaction.sourceVehicleName,
        },
        {
          id: transaction.targetVehicleId,
          name: transaction.targetVehicleName,
        },
      ];
      for (const ref of refs) {
        if (
          ref.id !== null &&
          !options.some((option) => option.id === ref.id)
        ) {
          options.push({
            id: ref.id,
            label: `${ref.name ?? "Vehículo"} (archivado)`,
          });
        }
      }
    }

    return options;
  }, [activeVehicles, transaction]);

  const selectedType = watch("type");
  const isFullLiquidation = watch("isFullLiquidation");

  const showSourceAccount =
    selectedType === "transfer" || selectedType === "buy";
  const showTargetAccount =
    selectedType === "transfer" || selectedType === "sell";
  const showSourceVehicle =
    selectedType === "sell" || selectedType === "switch";
  const showTargetVehicle =
    selectedType === "buy" || selectedType === "switch";

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleTypeChange(nextType: TransactionType) {
    if (isEditingFullLiquidation) {
      return;
    }
    setValue("type", nextType, { shouldDirty: true });

    if (nextType !== "transfer" && nextType !== "buy") {
      setValue("sourceAccountId", "");
    }
    if (nextType !== "transfer" && nextType !== "sell") {
      setValue("targetAccountId", "");
    }
    if (nextType !== "sell" && nextType !== "switch") {
      setValue("sourceVehicleId", "");
    }
    if (nextType !== "buy" && nextType !== "switch") {
      setValue("targetVehicleId", "");
    }
    if (nextType !== "sell") {
      setValue("isFullLiquidation", false);
    }

    clearErrors([
      "sourceAccountId",
      "targetAccountId",
      "sourceVehicleId",
      "targetVehicleId",
      "isFullLiquidation",
    ]);
  }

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
      const message = getErrorMessage(
        err,
        "No se pudo registrar el movimiento. Inténtalo de nuevo.",
      );
      setPendingLiquidationPayload(null);
      setSubmitError(message);
      toast.error(message);
    }
  }

  async function handleFormSubmit(values: TransactionFormValues) {
    setSubmitError(null);

    const participants = buildParticipantsPayload(values);

    if (isEditing && transaction !== null) {
      try {
        const updatePayload = UpdateTransactionInputSchema.parse({
          date: values.date,
          type: values.type,
          sourceAccountId: participants.sourceAccountId,
          targetAccountId: participants.targetAccountId,
          sourceVehicleId: participants.sourceVehicleId,
          targetVehicleId: participants.targetVehicleId,
          amountCents: values.amountCents ?? undefined,
          notes: values.notes.length > 0 ? values.notes : null,
        });

        await updateMutation.mutateAsync({
          id: transaction.id,
          input: updatePayload,
        });
        toast.success("Movimiento actualizado correctamente.");
        onSuccess?.();
        onOpenChange(false);
      } catch (err) {
        const message = getErrorMessage(
          err,
          "No se pudo actualizar el movimiento. Inténtalo de nuevo.",
        );
        setSubmitError(message);
        toast.error(message);
      }
      return;
    }

    let recordPayload: RecordTransactionInput;
    try {
      recordPayload = RecordTransactionInputSchema.parse({
        date: values.date,
        type: values.type,
        sourceAccountId: participants.sourceAccountId,
        targetAccountId: participants.targetAccountId,
        sourceVehicleId: participants.sourceVehicleId,
        targetVehicleId: participants.targetVehicleId,
        amountCents: values.amountCents,
        isFullLiquidation:
          values.type === "sell" ? values.isFullLiquidation : false,
        notes: values.notes.length > 0 ? values.notes : null,
      });
    } catch (err) {
      const message = getErrorMessage(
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

  const pendingLiquidationVehicleLabel =
    pendingLiquidationPayload?.sourceVehicleId != null
      ? (vehicleOptions.find(
          (v) => v.id === pendingLiquidationPayload.sourceVehicleId,
        )?.label ?? "vehículo seleccionado")
      : "vehículo seleccionado";

  const pendingLiquidationAccountLabel =
    pendingLiquidationPayload?.targetAccountId != null
      ? (accountOptions.find(
          (a) => a.id === pendingLiquidationPayload.targetAccountId,
        )?.label ?? "cuenta destino")
      : "cuenta destino";

  return (
    <>
      <DrawerShell
        open={open}
        onOpenChange={handleOpenChange}
        title={isEditing ? "Editar movimiento" : "Nueva Transacción"}
        description={
          isEditing
            ? "Actualiza los detalles de la operación de capital registrada."
            : "Registra un movimiento entre cuentas o activos de tu cartera."
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
              {isSubmitting
                ? "Guardando..."
                : isEditing
                  ? "Guardar cambios"
                  : "Guardar movimiento"}
            </Button>
          </>
        }
      >
        <form
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            void handleSubmit(handleFormSubmit)(event);
          }}
          className="space-y-5"
        >
          {submitError !== null && submitError.length > 0 && (
            <InlineBanner variant="error" message={submitError} />
          )}

          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-ink-primary">
              Tipo de operación
            </span>
            <div
              role="group"
              aria-label="Tipo de operación"
              className="grid grid-cols-4 gap-1 rounded-control border border-border bg-surface-subtle p-1"
            >
              {TRANSACTION_TYPE_OPTIONS.map((option) => {
                const isSelected = selectedType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={isSubmitting || isEditingFullLiquidation}
                    onClick={() => handleTypeChange(option.value)}
                    className={cn(
                      "cursor-pointer rounded-sm px-2 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30 disabled:cursor-not-allowed disabled:opacity-50",
                      isSelected
                        ? "bg-brand text-white shadow-card"
                        : "text-ink-secondary hover:bg-surface hover:text-ink-primary",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="tx-date"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Fecha
              </label>
              <Input
                id="tx-date"
                type="date"
                className="tabular-nums"
                aria-invalid={errors.date !== undefined ? "true" : undefined}
                aria-describedby={
                  errors.date !== undefined ? "tx-date-error" : undefined
                }
                {...register("date")}
              />
              {errors.date?.message !== undefined && (
                <p
                  id="tx-date-error"
                  role="alert"
                  className="text-xs text-negative"
                >
                  {errors.date.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tx-amount"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Importe (€)
              </label>
              <Controller
                name="amountCents"
                control={control}
                render={({ field }) => (
                  <MoneyInput
                    id="tx-amount"
                    valueCents={field.value}
                    onChangeCents={(cents) => field.onChange(cents)}
                    onBlur={field.onBlur}
                    allowNegative={false}
                    placeholder="0,00"
                    {...(errors.amountCents?.message !== undefined
                      ? { error: errors.amountCents.message }
                      : {})}
                  />
                )}
              />
            </div>
          </div>

          {showSourceAccount && (
            <div className="space-y-1.5">
              <label
                htmlFor="tx-source-account"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Cuenta origen
              </label>
              <Controller
                name="sourceAccountId"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                      clearErrors("sourceAccountId");
                    }}
                  >
                    <SelectTrigger
                      id="tx-source-account"
                      aria-invalid={
                        errors.sourceAccountId !== undefined
                          ? "true"
                          : undefined
                      }
                    >
                      <SelectValue placeholder="Selecciona una cuenta activa" />
                    </SelectTrigger>
                    <SelectContent>
                      {accountOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.sourceAccountId?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.sourceAccountId.message}
                </p>
              )}
            </div>
          )}

          {showSourceVehicle && (
            <div className="space-y-1.5">
              <label
                htmlFor="tx-source-vehicle"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Vehículo origen
              </label>
              <Controller
                name="sourceVehicleId"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                      clearErrors("sourceVehicleId");
                    }}
                  >
                    <SelectTrigger
                      id="tx-source-vehicle"
                      aria-invalid={
                        errors.sourceVehicleId !== undefined
                          ? "true"
                          : undefined
                      }
                    >
                      <SelectValue placeholder="Selecciona un vehículo activo" />
                    </SelectTrigger>
                    <SelectContent>
                      {vehicleOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.sourceVehicleId?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.sourceVehicleId.message}
                </p>
              )}
            </div>
          )}

          {showTargetAccount && (
            <div className="space-y-1.5">
              <label
                htmlFor="tx-target-account"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Cuenta destino
              </label>
              <Controller
                name="targetAccountId"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                      clearErrors("targetAccountId");
                    }}
                  >
                    <SelectTrigger
                      id="tx-target-account"
                      aria-invalid={
                        errors.targetAccountId !== undefined
                          ? "true"
                          : undefined
                      }
                    >
                      <SelectValue placeholder="Selecciona una cuenta activa" />
                    </SelectTrigger>
                    <SelectContent>
                      {accountOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.targetAccountId?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.targetAccountId.message}
                </p>
              )}
            </div>
          )}

          {showTargetVehicle && (
            <div className="space-y-1.5">
              <label
                htmlFor="tx-target-vehicle"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Vehículo destino
              </label>
              <Controller
                name="targetVehicleId"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                      clearErrors("targetVehicleId");
                    }}
                  >
                    <SelectTrigger
                      id="tx-target-vehicle"
                      aria-invalid={
                        errors.targetVehicleId !== undefined
                          ? "true"
                          : undefined
                      }
                    >
                      <SelectValue placeholder="Selecciona un vehículo activo" />
                    </SelectTrigger>
                    <SelectContent>
                      {vehicleOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.targetVehicleId?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.targetVehicleId.message}
                </p>
              )}
            </div>
          )}

          {!isEditing && selectedType === "sell" && (
            <div className="space-y-3 rounded-card border border-border bg-surface-subtle/40 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <label
                    htmlFor="tx-full-liquidation"
                    className="cursor-pointer text-[13px] font-semibold text-ink-primary"
                  >
                    Liquidación total
                  </label>
                  <p className="text-xs text-ink-secondary">
                    Marca esta opción si vendes toda la posición del vehículo.
                  </p>
                </div>
                <Controller
                  name="isFullLiquidation"
                  control={control}
                  render={({ field }) => (
                    <Switch
                      id="tx-full-liquidation"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      aria-label="Liquidación total"
                    />
                  )}
                />
              </div>

              {isFullLiquidation && (
                <InlineBanner
                  variant="info"
                  message="Al guardar, se valorará el vehículo a 0,00 € en este mes y se archivará automáticamente"
                />
              )}
            </div>
          )}

          {isEditing && transaction?.isFullLiquidation === true && (
            <InlineBanner
              variant="info"
              message="Esta operación se registró como liquidación total. El indicador de liquidación total no se puede modificar al editar."
            />
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="tx-notes"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Notas opcionales
            </label>
            <Textarea
              id="tx-notes"
              placeholder="Ej. Aportación periódica de diciembre"
              maxLength={500}
              aria-invalid={errors.notes !== undefined ? "true" : undefined}
              aria-describedby={
                errors.notes !== undefined ? "tx-notes-error" : undefined
              }
              {...register("notes")}
            />
            {errors.notes?.message !== undefined && (
              <p
                id="tx-notes-error"
                role="alert"
                className="text-xs text-negative"
              >
                {errors.notes.message}
              </p>
            )}
          </div>
        </form>
      </DrawerShell>

      <ConfirmDialog
        open={pendingLiquidationPayload !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPendingLiquidationPayload(null);
          }
        }}
        title="¿Confirmar liquidación total?"
        description={
          pendingLiquidationPayload !== null
            ? `Se registrará la venta de «${pendingLiquidationVehicleLabel}» por ${formatCentsToEur(pendingLiquidationPayload.amountCents)} hacia «${pendingLiquidationAccountLabel}», se valorará el vehículo a 0,00 € en este mes y se archivará automáticamente.`
            : "Se valorará el vehículo a 0,00 € en este mes y se archivará automáticamente."
        }
        confirmLabel="Confirmar venta total"
        isLoading={recordMutation.isPending}
        onConfirm={() => {
          if (pendingLiquidationPayload !== null) {
            return executeRecord(pendingLiquidationPayload);
          }
          return undefined;
        }}
      />
    </>
  );
}
