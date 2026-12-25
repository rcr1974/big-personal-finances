import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormClearErrors,
} from "react-hook-form";
import type { TransactionType } from "@/shared/contracts/enums.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Switch } from "@/ui/components/ui/switch";
import type {
  ParticipantVisibility,
  SelectOption,
  TransactionFormValues,
} from "@/ui/components/domain/transaction-drawer/transaction-drawer.helpers";

type ParticipantFieldName =
  | "sourceAccountId"
  | "targetAccountId"
  | "sourceVehicleId"
  | "targetVehicleId";

interface ParticipantSelectFieldProps {
  name: ParticipantFieldName;
  id: string;
  label: string;
  placeholder: string;
  options: readonly SelectOption[];
  control: Control<TransactionFormValues>;
  errorMessage: string | undefined;
  clearErrors: UseFormClearErrors<TransactionFormValues>;
}

function ParticipantSelectField({
  name,
  id,
  label,
  placeholder,
  options,
  control,
  errorMessage,
  clearErrors,
}: ParticipantSelectFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-[13px] font-medium text-ink-primary"
      >
        {label}
      </label>
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <Select
            value={field.value}
            onValueChange={(value) => {
              field.onChange(value);
              clearErrors(name);
            }}
          >
            <SelectTrigger
              id={id}
              aria-invalid={errorMessage !== undefined ? "true" : undefined}
            >
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
      {errorMessage !== undefined && (
        <p role="alert" className="text-xs text-negative">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

export interface TransactionParticipantsFieldsProps {
  control: Control<TransactionFormValues>;
  errors: FieldErrors<TransactionFormValues>;
  clearErrors: UseFormClearErrors<TransactionFormValues>;
  visibility: ParticipantVisibility;
  accountOptions: readonly SelectOption[];
  vehicleOptions: readonly SelectOption[];
  selectedType: TransactionType;
  isEditing: boolean;
  isFullLiquidation: boolean;
  isEditingFullLiquidation: boolean;
}

export function TransactionParticipantsFields({
  control,
  errors,
  clearErrors,
  visibility,
  accountOptions,
  vehicleOptions,
  selectedType,
  isEditing,
  isFullLiquidation,
  isEditingFullLiquidation,
}: TransactionParticipantsFieldsProps) {
  return (
    <>
      {visibility.showSourceAccount && (
        <ParticipantSelectField
          name="sourceAccountId"
          id="tx-source-account"
          label="Cuenta origen"
          placeholder="Selecciona una cuenta activa"
          options={accountOptions}
          control={control}
          errorMessage={errors.sourceAccountId?.message}
          clearErrors={clearErrors}
        />
      )}

      {visibility.showSourceVehicle && (
        <ParticipantSelectField
          name="sourceVehicleId"
          id="tx-source-vehicle"
          label="Vehículo origen"
          placeholder="Selecciona un vehículo activo"
          options={vehicleOptions}
          control={control}
          errorMessage={errors.sourceVehicleId?.message}
          clearErrors={clearErrors}
        />
      )}

      {visibility.showTargetAccount && (
        <ParticipantSelectField
          name="targetAccountId"
          id="tx-target-account"
          label="Cuenta destino"
          placeholder="Selecciona una cuenta activa"
          options={accountOptions}
          control={control}
          errorMessage={errors.targetAccountId?.message}
          clearErrors={clearErrors}
        />
      )}

      {visibility.showTargetVehicle && (
        <ParticipantSelectField
          name="targetVehicleId"
          id="tx-target-vehicle"
          label="Vehículo destino"
          placeholder="Selecciona un vehículo activo"
          options={vehicleOptions}
          control={control}
          errorMessage={errors.targetVehicleId?.message}
          clearErrors={clearErrors}
        />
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

      {isEditingFullLiquidation && (
        <InlineBanner
          variant="info"
          message="Esta operación se registró como liquidación total. El indicador de liquidación total no se puede modificar al editar."
        />
      )}
    </>
  );
}
