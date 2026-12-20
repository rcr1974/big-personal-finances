import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import {
  type GoalScope,
  GoalScopeSchema,
  type GoalType,
  GoalTypeSchema,
} from "@/shared/contracts/enums.contract";
import {
  type CreateGoalInput,
  CreateGoalInputSchema,
  type GoalDto,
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
import {
  getAllowedScopesForType,
  GOAL_SCOPE_LABELS,
  GOAL_TYPE_OPTIONS,
  GOAL_VEHICLE_TYPE_OPTIONS,
} from "@/ui/features/goals/utils";
import { cn } from "@/ui/lib/utils";

const FORM_ID = "goal-modal-form";

const GoalFormSchema = z
  .object({
    year: z
      .number({
        error: (issue) =>
          issue.input === undefined
            ? "El año es obligatorio"
            : "El año debe ser un número entero",
      })
      .int("El año debe ser un número entero")
      .min(2000, "Año mínimo 2000")
      .max(2100, "Año máximo 2100"),
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(100, "Máximo 100 caracteres"),
    type: GoalTypeSchema,
    scope: GoalScopeSchema,
    scopeIds: z.array(z.string()),
    targetCents: z.number().int().nullable(),
    priorAccumulatedCents: z
      .number()
      .int("El importe debe ser un entero en céntimos")
      .min(0, "El importe no puede ser negativo"),
  })
  .superRefine((data, ctx) => {
    if (data.targetCents === null || data.targetCents < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["targetCents"],
        message: "El importe objetivo debe ser mayor que 0,00 €",
      });
      return;
    }

    const parsed = CreateGoalInputSchema.safeParse({
      ...data,
      targetCents: data.targetCents,
      priorAccumulatedCents:
        data.type === "net_worth_target" ? 0 : data.priorAccumulatedCents,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          code: "custom",
          path: issue.path,
          message: issue.message,
        });
      }
    }
  });

type GoalFormValues = z.infer<typeof GoalFormSchema>;

function getDefaultValues(
  goal: GoalDto | null | undefined,
  defaultYear: number,
): GoalFormValues {
  if (goal !== null && goal !== undefined) {
    return {
      year: goal.year,
      name: goal.name,
      type: goal.type,
      scope: goal.scope,
      scopeIds: [...goal.scopeIds],
      targetCents: goal.targetCents,
      priorAccumulatedCents: goal.priorAccumulatedCents,
    };
  }

  return {
    year: defaultYear,
    name: "",
    type: "annual_savings",
    scope: "global",
    scopeIds: [],
    targetCents: null,
    priorAccumulatedCents: 0,
  };
}

export interface GoalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultYear: number;
  goal?: GoalDto | null;
  accounts: readonly AccountDto[];
  vehicles: readonly VehicleDto[];
  accountsError?: string | null;
  vehiclesError?: string | null;
  onRetryAccounts?: () => void;
  onRetryVehicles?: () => void;
  onSubmit: (values: CreateGoalInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function GoalModal({
  open,
  onOpenChange,
  defaultYear,
  goal = null,
  accounts,
  vehicles,
  accountsError = null,
  vehiclesError = null,
  onRetryAccounts,
  onRetryVehicles,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: GoalModalProps) {
  const isEditing = goal !== null;

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<GoalFormValues>({
    resolver: zodResolver(GoalFormSchema),
    defaultValues: getDefaultValues(goal, defaultYear),
  });

  useEffect(() => {
    if (open) {
      reset(getDefaultValues(goal, defaultYear));
    }
  }, [open, goal, defaultYear, reset]);

  const watchedType = watch("type");
  const watchedScope = watch("scope");
  const watchedScopeIds = watch("scopeIds");

  const allowedScopes = useMemo(
    () => getAllowedScopesForType(watchedType),
    [watchedType],
  );

  const selectableAccounts = useMemo(() => {
    const selectedSet = new Set(watchedScopeIds);
    return accounts.filter(
      (account) => account.archivedAt === null || selectedSet.has(account.id),
    );
  }, [accounts, watchedScopeIds]);

  const selectableVehicles = useMemo(() => {
    const selectedSet = new Set(watchedScopeIds);
    return vehicles.filter(
      (vehicle) => vehicle.archivedAt === null || selectedSet.has(vehicle.id),
    );
  }, [vehicles, watchedScopeIds]);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleTypeChange(nextType: GoalType) {
    setValue("type", nextType, { shouldDirty: true, shouldValidate: true });

    const nextAllowedScopes = getAllowedScopesForType(nextType);
    if (!nextAllowedScopes.includes(watchedScope)) {
      setValue("scope", "global", { shouldDirty: true, shouldValidate: true });
      setValue("scopeIds", [], { shouldDirty: true, shouldValidate: true });
      clearErrors(["scope", "scopeIds"]);
    }

    if (nextType === "net_worth_target") {
      setValue("priorAccumulatedCents", 0, {
        shouldDirty: true,
        shouldValidate: true,
      });
      clearErrors("priorAccumulatedCents");
    }
  }

  function handleScopeChange(nextScope: GoalScope) {
    setValue("scope", nextScope, { shouldDirty: true, shouldValidate: true });
    setValue("scopeIds", [], { shouldDirty: true, shouldValidate: false });
    clearErrors("scopeIds");
  }

  function toggleScopeId(id: string) {
    const exists = watchedScopeIds.includes(id);
    const nextIds = exists
      ? watchedScopeIds.filter((item) => item !== id)
      : [...watchedScopeIds, id];
    setValue("scopeIds", nextIds, { shouldDirty: true, shouldValidate: true });
  }

  async function handleFormSubmit(values: GoalFormValues) {
    const payload = CreateGoalInputSchema.parse({
      year: values.year,
      name: values.name,
      type: values.type,
      scope: values.scope,
      scopeIds: values.scope === "global" ? [] : values.scopeIds,
      targetCents: values.targetCents,
      priorAccumulatedCents:
        values.type === "net_worth_target" ? 0 : values.priorAccumulatedCents,
    });

    await onSubmit(payload);
  }

  const activeCatalogError =
    watchedScope === "accounts"
      ? accountsError
      : watchedScope === "vehicles"
        ? vehiclesError
        : null;

  const activeCatalogRetry =
    watchedScope === "accounts"
      ? onRetryAccounts
      : watchedScope === "vehicles"
        ? onRetryVehicles
        : undefined;

  const scopeOptions = useMemo(() => {
    if (watchedScope === "accounts") {
      const knownAccountIds = new Set(accounts.map((account) => account.id));
      const orphanOptions = watchedScopeIds
        .filter((id) => !knownAccountIds.has(id))
        .map((id) => ({
          id,
          label: "Cuenta eliminada",
          subtitle: "Ya no existe — desmárcala para poder guardar",
          isOrphan: true,
        }));

      return [
        ...orphanOptions,
        ...selectableAccounts.map((account) => ({
          id: account.id,
          label:
            account.archivedAt !== null
              ? `${account.name} (Archivada)`
              : account.name,
          subtitle: account.institution,
          isOrphan: false,
        })),
      ];
    }

    if (watchedScope === "vehicles") {
      const knownVehicleIds = new Set(vehicles.map((vehicle) => vehicle.id));
      const orphanOptions = watchedScopeIds
        .filter((id) => !knownVehicleIds.has(id))
        .map((id) => ({
          id,
          label: "Vehículo eliminado",
          subtitle: "Ya no existe — desmárcalo para poder guardar",
          isOrphan: true,
        }));

      return [
        ...orphanOptions,
        ...selectableVehicles.map((vehicle) => ({
          id: vehicle.id,
          label:
            vehicle.archivedAt !== null
              ? `${vehicle.name} (Archivado)`
              : vehicle.name,
          subtitle: vehicle.institution,
          isOrphan: false,
        })),
      ];
    }

    if (watchedScope === "vehicle_types") {
      return GOAL_VEHICLE_TYPE_OPTIONS.map((option) => ({
        id: option.value,
        label: option.label,
        subtitle: undefined,
        isOrphan: false,
      }));
    }

    return [];
  }, [
    watchedScope,
    watchedScopeIds,
    accounts,
    vehicles,
    selectableAccounts,
    selectableVehicles,
  ]);

  const emptyScopeMessage =
    watchedScope === "accounts"
      ? "No hay cuentas activas disponibles."
      : watchedScope === "vehicles"
        ? "No hay vehículos activos disponibles."
        : "No hay elementos disponibles.";

  const scopeFieldLabel =
    watchedScope === "accounts"
      ? "Cuentas incluidas"
      : watchedScope === "vehicles"
        ? "Vehículos incluidos"
        : "Tipos de vehículo incluidos";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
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
            void handleSubmit(handleFormSubmit)(event);
          }}
          className="space-y-4"
        >
          {submitError !== null && submitError.length > 0 && (
            <InlineBanner variant="error" message={submitError} />
          )}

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
                        handleTypeChange(parsed.data);
                      }
                    }}
                  >
                    <SelectTrigger
                      id="goal-type"
                      aria-invalid={
                        errors.type !== undefined ? "true" : undefined
                      }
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
                        handleScopeChange(parsed.data);
                      }
                    }}
                  >
                    <SelectTrigger
                      id="goal-scope"
                      aria-invalid={
                        errors.scope !== undefined ? "true" : undefined
                      }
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

          {watchedScope !== "global" && (
            <fieldset className="space-y-2">
              <legend className="text-[13px] font-medium text-ink-primary">
                {scopeFieldLabel}
              </legend>
              {activeCatalogError !== null && activeCatalogError.length > 0 ? (
                <InlineBanner
                  variant="error"
                  message={activeCatalogError}
                  {...(activeCatalogRetry !== undefined
                    ? { onRetry: activeCatalogRetry }
                    : {})}
                />
              ) : scopeOptions.length === 0 ? (
                <p className="rounded-control border border-dashed border-border bg-surface-subtle/40 px-3 py-3 text-xs text-ink-muted">
                  {emptyScopeMessage}
                </p>
              ) : (
                <div
                  className={cn(
                    "max-h-44 space-y-1.5 overflow-y-auto rounded-control border bg-surface p-2",
                    errors.scopeIds !== undefined
                      ? "border-negative"
                      : "border-border",
                  )}
                >
                  {scopeOptions.map((option) => {
                    const checked = watchedScopeIds.includes(option.id);
                    return (
                      <label
                        key={option.id}
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm transition-colors hover:bg-surface-hover",
                          checked &&
                            (option.isOrphan
                              ? "bg-warning-soft/70"
                              : "bg-brand-soft/60"),
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleScopeId(option.id)}
                          className="h-4 w-4 rounded border-border-strong accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30"
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "block truncate font-medium",
                              option.isOrphan
                                ? "text-warning-text"
                                : "text-ink-primary",
                            )}
                          >
                            {option.label}
                          </span>
                          {option.subtitle !== undefined && (
                            <span className="block truncate text-xs text-ink-muted">
                              {option.subtitle}
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {errors.scopeIds?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.scopeIds.message}
                </p>
              )}
            </fieldset>
          )}

          <div
            className={cn(
              "grid grid-cols-1 gap-4",
              watchedType !== "net_worth_target" && "sm:grid-cols-2",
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

            {watchedType !== "net_worth_target" && (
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
        </form>

        <DialogFooter>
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
                : "Crear objetivo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
