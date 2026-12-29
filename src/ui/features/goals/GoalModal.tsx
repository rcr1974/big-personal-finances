import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import type { CatalogOptionDto } from "@/shared/contracts/catalog-options.contract";
import {
  type GoalScope,
  GoalScopeSchema,
  type GoalType,
  GoalTypeSchema,
} from "@/shared/contracts/enums.contract";
import type {
  CreateGoalInput,
  GoalDto,
} from "@/shared/contracts/goals.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import type { GoalFormValues } from "@/ui/features/goals/goal-modal.helpers";
import { GoalScopeSelector } from "@/ui/features/goals/GoalScopeSelector";
import { useGoalModalForm } from "@/ui/features/goals/useGoalModalForm";
import {
  GOAL_SCOPE_LABELS,
  GOAL_TYPE_OPTIONS,
} from "@/ui/features/goals/utils";
import { cn } from "@/ui/lib/utils";

const FORM_ID = "goal-modal-form";

export interface GoalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultYear: number;
  goal?: GoalDto | null;
  accounts: readonly AccountDto[];
  vehicles: readonly VehicleDto[];
  vehicleTypes?: readonly CatalogOptionDto[] | undefined;
  accountsError?: string | null;
  vehiclesError?: string | null;
  onRetryAccounts?: () => void;
  onRetryVehicles?: () => void;
  onSubmit: (values: CreateGoalInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

interface GoalBasicFieldsProps {
  register: UseFormRegister<GoalFormValues>;
  control: Control<GoalFormValues>;
  errors: FieldErrors<GoalFormValues>;
  allowedScopes: readonly GoalScope[];
  onTypeChange: (nextType: GoalType) => void;
  onScopeChange: (nextScope: GoalScope) => void;
}

function GoalBasicFields({
  register,
  control,
  errors,
  allowedScopes,
  onTypeChange,
  onScopeChange,
}: GoalBasicFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <label
            htmlFor="goal-name"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Nombre del objetivo
          </label>
          <Input
            id="goal-name"
            placeholder="Ej. Aportar 12.000 € a Fondos y ETFs"
            maxLength={100}
            aria-invalid={errors.name !== undefined ? "true" : undefined}
            aria-describedby={
              errors.name !== undefined ? "goal-name-error" : undefined
            }
            {...register("name")}
          />
          {errors.name?.message !== undefined && (
            <p
              id="goal-name-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="goal-year"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Año
          </label>
          <Input
            id="goal-year"
            type="number"
            min={2000}
            max={2100}
            step={1}
            className="tabular-nums"
            aria-invalid={errors.year !== undefined ? "true" : undefined}
            aria-describedby={
              errors.year !== undefined ? "goal-year-error" : undefined
            }
            {...register("year", { valueAsNumber: true })}
          />
          {errors.year?.message !== undefined && (
            <p
              id="goal-year-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.year.message}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="goal-type"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Tipo de objetivo
          </label>
          <Controller
            name="type"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(value) => {
                  const parsed = GoalTypeSchema.safeParse(value);
                  if (parsed.success) {
                    onTypeChange(parsed.data);
                  }
                }}
              >
                <SelectTrigger
                  id="goal-type"
                  aria-invalid={errors.type !== undefined ? "true" : undefined}
                >
                  <SelectValue placeholder="Selecciona un tipo" />
                </SelectTrigger>
                <SelectContent>
                  {GOAL_TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.type?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.type.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="goal-scope"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Ámbito
          </label>
          <Controller
            name="scope"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(value) => {
                  const parsed = GoalScopeSchema.safeParse(value);
                  if (parsed.success) {
                    onScopeChange(parsed.data);
                  }
                }}
              >
                <SelectTrigger
                  id="goal-scope"
                  aria-invalid={errors.scope !== undefined ? "true" : undefined}
                >
                  <SelectValue placeholder="Selecciona un ámbito" />
                </SelectTrigger>
                <SelectContent>
                  {allowedScopes.map((scopeKey) => (
                    <SelectItem key={scopeKey} value={scopeKey}>
                      {GOAL_SCOPE_LABELS[scopeKey]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.scope?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.scope.message}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function GoalAmountsFields({
  control,
  errors,
  showPriorAccumulated,
}: {
  control: Control<GoalFormValues>;
  errors: FieldErrors<GoalFormValues>;
  showPriorAccumulated: boolean;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4",
        showPriorAccumulated && "sm:grid-cols-2",
      )}
    >
      <div className="space-y-1.5">
        <label
          htmlFor="goal-target"
          className="block text-[13px] font-medium text-ink-primary"
        >
          Importe objetivo
        </label>
        <Controller
          name="targetCents"
          control={control}
          render={({ field }) => (
            <MoneyInput
              id="goal-target"
              valueCents={field.value}
              onChangeCents={(cents) => field.onChange(cents)}
              onBlur={field.onBlur}
              allowNegative={false}
              placeholder="0,00"
              {...(errors.targetCents?.message !== undefined
                ? { error: errors.targetCents.message }
                : {})}
            />
          )}
        />
      </div>

      {showPriorAccumulated && (
        <div className="space-y-1.5">
          <label
            htmlFor="goal-prior"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Acumulado previo a la app
          </label>
          <Controller
            name="priorAccumulatedCents"
            control={control}
            render={({ field }) => (
              <MoneyInput
                id="goal-prior"
                valueCents={field.value}
                onChangeCents={(cents) => field.onChange(cents ?? 0)}
                onBlur={field.onBlur}
                allowNegative={false}
                placeholder="0,00"
                {...(errors.priorAccumulatedCents?.message !== undefined
                  ? { error: errors.priorAccumulatedCents.message }
                  : {})}
              />
            )}
          />
          <p className="text-[11px] text-ink-muted">
            Opcional: ahorro o gasto previo dentro del mismo año.
          </p>
        </div>
      )}
    </div>
  );
}

export function GoalModal({
  open,
  onOpenChange,
  defaultYear,
  goal = null,
  accounts,
  vehicles,
  vehicleTypes,
  accountsError = null,
  vehiclesError = null,
  onRetryAccounts,
  onRetryVehicles,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: GoalModalProps) {
  const isEditing = goal !== null;
  const modal = useGoalModalForm({
    open,
    onOpenChange,
    defaultYear,
    goal,
    accounts,
    vehicles,
    vehicleTypes,
    onSubmit,
    isSubmitting,
  });

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = modal.form;

  const activeCatalogError =
    modal.watchedScope === "accounts"
      ? accountsError
      : modal.watchedScope === "vehicles"
        ? vehiclesError
        : null;

  const activeCatalogRetry =
    modal.watchedScope === "accounts"
      ? onRetryAccounts
      : modal.watchedScope === "vehicles"
        ? onRetryVehicles
        : undefined;

  return (
    <Dialog open={open} onOpenChange={modal.handleOpenChange}>
      <DialogContent
        showCloseButton={!isSubmitting}
        className="max-h-[90vh] max-w-lg overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Editar objetivo" : "Nuevo objetivo anual"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Actualiza la meta, el ámbito de cálculo o el importe objetivo."
              : "Define una meta de ahorro, patrimonio o techo de gasto para seguir su ritmo durante el año."}
          </DialogDescription>
        </DialogHeader>

        <form
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            void handleSubmit(modal.handleFormSubmit)(event);
          }}
          className="space-y-4"
        >
          {submitError !== null && submitError.length > 0 && (
            <InlineBanner variant="error" message={submitError} />
          )}

          <GoalBasicFields
            register={register}
            control={control}
            errors={errors}
            allowedScopes={modal.allowedScopes}
            onTypeChange={modal.handleTypeChange}
            onScopeChange={modal.handleScopeChange}
          />

          {modal.watchedScope !== "global" && (
            <GoalScopeSelector
              fieldLabel={modal.scopeMeta.fieldLabel}
              emptyMessage={modal.scopeMeta.emptyMessage}
              options={modal.scopeOptions}
              selectedIds={modal.watchedScopeIds}
              onToggleId={modal.toggleScopeId}
              catalogError={activeCatalogError}
              onRetryCatalog={activeCatalogRetry}
              validationError={errors.scopeIds?.message}
            />
          )}

          <GoalAmountsFields
            control={control}
            errors={errors}
            showPriorAccumulated={modal.watchedType !== "net_worth_target"}
          />
        </form>

        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => modal.handleOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
            {isSubmitting
              ? "Guardando..."
              : isEditing
                ? "Guardar cambios"
                : "Crear objetivo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
