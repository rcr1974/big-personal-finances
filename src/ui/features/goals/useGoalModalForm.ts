import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import type { CatalogOptionDto } from "@/shared/contracts/catalog-options.contract";
import type { GoalScope, GoalType } from "@/shared/contracts/enums.contract";
import type {
  CreateGoalInput,
  GoalDto,
} from "@/shared/contracts/goals.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import {
  buildCreateGoalPayload,
  buildGoalScopeOptions,
  getGoalFormDefaults,
  getGoalScopeFieldMeta,
  GoalFormSchema,
  type GoalFormValues,
} from "@/ui/features/goals/goal-modal.helpers";
import { getAllowedScopesForType } from "@/ui/features/goals/utils";

export interface UseGoalModalFormParams {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultYear: number;
  goal: GoalDto | null;
  accounts: readonly AccountDto[];
  vehicles: readonly VehicleDto[];
  vehicleTypes?: readonly CatalogOptionDto[] | undefined;
  onSubmit: (values: CreateGoalInput) => Promise<void> | void;
  isSubmitting: boolean;
}

export function useGoalModalForm({
  open,
  onOpenChange,
  defaultYear,
  goal,
  accounts,
  vehicles,
  vehicleTypes,
  onSubmit,
  isSubmitting,
}: UseGoalModalFormParams) {
  const form = useForm<GoalFormValues>({
    resolver: zodResolver(GoalFormSchema),
    defaultValues: getGoalFormDefaults(goal, defaultYear),
  });
  const { reset, watch, setValue, clearErrors } = form;

  useEffect(() => {
    if (open) {
      reset(getGoalFormDefaults(goal, defaultYear));
    }
  }, [open, goal, defaultYear, reset]);

  const watchedType = watch("type");
  const watchedScope = watch("scope");
  const watchedScopeIds = watch("scopeIds");

  const allowedScopes = useMemo(
    () => getAllowedScopesForType(watchedType),
    [watchedType],
  );

  const scopeOptions = useMemo(
    () =>
      buildGoalScopeOptions({
        scope: watchedScope,
        scopeIds: watchedScopeIds,
        accounts,
        vehicles,
        vehicleTypes,
      }),
    [watchedScope, watchedScopeIds, accounts, vehicles, vehicleTypes],
  );

  const scopeMeta = getGoalScopeFieldMeta(watchedScope);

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
    await onSubmit(buildCreateGoalPayload(values));
  }

  return {
    form,
    watchedType,
    watchedScope,
    watchedScopeIds,
    allowedScopes,
    scopeOptions,
    scopeMeta,
    handleOpenChange,
    handleTypeChange,
    handleScopeChange,
    toggleScopeId,
    handleFormSubmit,
  };
}
