import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import type { TransactionType } from "@/shared/contracts/enums.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Textarea } from "@/ui/components/ui/textarea";
import {
  TRANSACTION_TYPE_OPTIONS,
  type TransactionFormValues,
} from "@/ui/components/domain/transaction-drawer/transaction-drawer.helpers";
import { TransactionParticipantsFields } from "@/ui/components/domain/transaction-drawer/TransactionParticipantsFields";
import { useTransactionDrawer } from "@/ui/components/domain/transaction-drawer/useTransactionDrawer";
import { cn } from "@/ui/lib/utils";

const FORM_ID = "transaction-drawer-form";

export interface TransactionDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction?: TransactionDto | null;
  defaultDate?: string;
  onSuccess?: () => void;
}

function TransactionTypeSelector({
  selectedType,
  disabled,
  onSelect,
}: {
  selectedType: TransactionType;
  disabled: boolean;
  onSelect: (type: TransactionType) => void;
}) {
  return (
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
              disabled={disabled}
              onClick={() => onSelect(option.value)}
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
  );
}

function TransactionDateAmountRow({
  register,
  control,
  errors,
}: {
  register: UseFormRegister<TransactionFormValues>;
  control: Control<TransactionFormValues>;
  errors: FieldErrors<TransactionFormValues>;
}) {
  return (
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
          <p id="tx-date-error" role="alert" className="text-xs text-negative">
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
  );
}

export function TransactionDrawer({
  open,
  onOpenChange,
  transaction = null,
  defaultDate,
  onSuccess,
}: TransactionDrawerProps) {
  const drawer = useTransactionDrawer({
    open,
    onOpenChange,
    transaction,
    defaultDate,
    onSuccess,
  });

  const {
    register,
    control,
    handleSubmit,
    clearErrors,
    formState: { errors },
  } = drawer.form;

  const submitLabel = drawer.isSubmitting
    ? "Guardando..."
    : drawer.isEditing
      ? "Guardar cambios"
      : "Guardar movimiento";

  return (
    <>
      <DrawerShell
        open={open}
        onOpenChange={drawer.handleOpenChange}
        title={drawer.isEditing ? "Editar movimiento" : "Nueva Transacción"}
        description={
          drawer.isEditing
            ? "Actualiza los detalles de la operación de capital registrada."
            : "Registra un movimiento entre cuentas o activos de tu cartera."
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={drawer.isSubmitting}
              onClick={() => drawer.handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              disabled={drawer.isSubmitting}
            >
              {submitLabel}
            </Button>
          </>
        }
      >
        <form
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            void handleSubmit(drawer.handleFormSubmit)(event);
          }}
          className="space-y-5"
        >
          {drawer.submitError !== null && drawer.submitError.length > 0 && (
            <InlineBanner variant="error" message={drawer.submitError} />
          )}

          <TransactionTypeSelector
            selectedType={drawer.selectedType}
            disabled={drawer.isSubmitting || drawer.isEditingFullLiquidation}
            onSelect={drawer.handleTypeChange}
          />

          <TransactionDateAmountRow
            register={register}
            control={control}
            errors={errors}
          />

          <TransactionParticipantsFields
            control={control}
            errors={errors}
            clearErrors={clearErrors}
            visibility={drawer.visibility}
            accountOptions={drawer.accountOptions}
            vehicleOptions={drawer.vehicleOptions}
            selectedType={drawer.selectedType}
            isEditing={drawer.isEditing}
            isFullLiquidation={drawer.isFullLiquidation}
            isEditingFullLiquidation={drawer.isEditingFullLiquidation}
          />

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
        open={drawer.pendingLiquidationPayload !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            drawer.setPendingLiquidationPayload(null);
          }
        }}
        title="¿Confirmar liquidación total?"
        description={
          drawer.pendingLiquidationPayload !== null
            ? `Se registrará la venta de «${drawer.pendingLiquidationVehicleLabel}» por ${formatCentsToEur(drawer.pendingLiquidationPayload.amountCents)} hacia «${drawer.pendingLiquidationAccountLabel}», se valorará el vehículo a 0,00 € en este mes y se archivará automáticamente.`
            : "Se valorará el vehículo a 0,00 € en este mes y se archivará automáticamente."
        }
        confirmLabel="Confirmar venta total"
        isLoading={drawer.isRecording}
        onConfirm={() => {
          if (drawer.pendingLiquidationPayload !== null) {
            return drawer.executeRecord(drawer.pendingLiquidationPayload);
          }
          return undefined;
        }}
      />
    </>
  );
}
