import { z } from "zod";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import type { CatalogOptionDto } from "@/shared/contracts/catalog-options.contract";
import {
  type GoalScope,
  GoalScopeSchema,
  GoalTypeSchema,
} from "@/shared/contracts/enums.contract";
import {
  type CreateGoalInput,
  CreateGoalInputSchema,
  type GoalDto,
} from "@/shared/contracts/goals.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import {
  getSelectableCatalogOptions,
  resolveVehicleTypeLabel,
} from "@/shared/formatters";

export const GoalFormSchema = z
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

export type GoalFormValues = z.infer<typeof GoalFormSchema>;

export interface GoalScopeOption {
  id: string;
  label: string;
  subtitle: string | undefined;
  isOrphan: boolean;
}

export interface GoalScopeFieldMeta {
  fieldLabel: string;
  emptyMessage: string;
}

export function getGoalFormDefaults(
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

export function buildCreateGoalPayload(
  values: GoalFormValues,
): CreateGoalInput {
  return CreateGoalInputSchema.parse({
    year: values.year,
    name: values.name,
    type: values.type,
    scope: values.scope,
    scopeIds: values.scope === "global" ? [] : values.scopeIds,
    targetCents: values.targetCents,
    priorAccumulatedCents:
      values.type === "net_worth_target" ? 0 : values.priorAccumulatedCents,
  });
}

function buildAccountScopeOptions(
  accounts: readonly AccountDto[],
  selectedIds: readonly string[],
): GoalScopeOption[] {
  const selectedSet = new Set(selectedIds);
  const knownIds = new Set(accounts.map((account) => account.id));
  const orphanOptions: GoalScopeOption[] = selectedIds
    .filter((id) => !knownIds.has(id))
    .map((id) => ({
      id,
      label: "Cuenta eliminada",
      subtitle: "Ya no existe — desmárcala para poder guardar",
      isOrphan: true,
    }));

  const selectable = accounts
    .filter(
      (account) => account.archivedAt === null || selectedSet.has(account.id),
    )
    .map((account) => ({
      id: account.id,
      label:
        account.archivedAt !== null
          ? `${account.name} (Archivada)`
          : account.name,
      subtitle: account.institution,
      isOrphan: false,
    }));

  return [...orphanOptions, ...selectable];
}

function buildVehicleScopeOptions(
  vehicles: readonly VehicleDto[],
  selectedIds: readonly string[],
): GoalScopeOption[] {
  const selectedSet = new Set(selectedIds);
  const knownIds = new Set(vehicles.map((vehicle) => vehicle.id));
  const orphanOptions: GoalScopeOption[] = selectedIds
    .filter((id) => !knownIds.has(id))
    .map((id) => ({
      id,
      label: "Vehículo eliminado",
      subtitle: "Ya no existe — desmárcalo para poder guardar",
      isOrphan: true,
    }));

  const selectable = vehicles
    .filter(
      (vehicle) => vehicle.archivedAt === null || selectedSet.has(vehicle.id),
    )
    .map((vehicle) => ({
      id: vehicle.id,
      label:
        vehicle.archivedAt !== null
          ? `${vehicle.name} (Archivado)`
          : vehicle.name,
      subtitle: vehicle.institution,
      isOrphan: false,
    }));

  return [...orphanOptions, ...selectable];
}

function buildVehicleTypeScopeOptions(
  vehicleTypes: readonly CatalogOptionDto[] | undefined,
  selectedIds: readonly string[],
): GoalScopeOption[] {
  const baseOptions = getSelectableCatalogOptions("vehicle_type", vehicleTypes);
  const options: GoalScopeOption[] = baseOptions.map((option) => ({
    id: option.value,
    label: option.label,
    subtitle: undefined,
    isOrphan: false,
  }));

  const seen = new Set(options.map((option) => option.id));
  for (const id of selectedIds) {
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    const hiddenOption = vehicleTypes?.find((item) => item.key === id);
    if (hiddenOption !== undefined) {
      options.push({
        id,
        label: `${hiddenOption.label} (Oculto)`,
        subtitle: "Tipo oculto en Ajustes",
        isOrphan: false,
      });
    } else {
      options.push({
        id,
        label: `${resolveVehicleTypeLabel(id)} (Oculto)`,
        subtitle: "Tipo no disponible en el catálogo activo",
        isOrphan: false,
      });
    }
  }

  return options;
}

export interface BuildGoalScopeOptionsParams {
  scope: GoalScope;
  scopeIds: readonly string[];
  accounts: readonly AccountDto[];
  vehicles: readonly VehicleDto[];
  vehicleTypes?: readonly CatalogOptionDto[] | undefined;
}

export function buildGoalScopeOptions({
  scope,
  scopeIds,
  accounts,
  vehicles,
  vehicleTypes,
}: BuildGoalScopeOptionsParams): GoalScopeOption[] {
  if (scope === "accounts") {
    return buildAccountScopeOptions(accounts, scopeIds);
  }
  if (scope === "vehicles") {
    return buildVehicleScopeOptions(vehicles, scopeIds);
  }
  if (scope === "vehicle_types") {
    return buildVehicleTypeScopeOptions(vehicleTypes, scopeIds);
  }
  return [];
}

export function getGoalScopeFieldMeta(scope: GoalScope): GoalScopeFieldMeta {
  if (scope === "accounts") {
    return {
      fieldLabel: "Cuentas incluidas",
      emptyMessage: "No hay cuentas activas disponibles.",
    };
  }
  if (scope === "vehicles") {
    return {
      fieldLabel: "Vehículos incluidos",
      emptyMessage: "No hay vehículos activos disponibles.",
    };
  }
  return {
    fieldLabel: "Tipos de vehículo incluidos",
    emptyMessage: "No hay elementos disponibles.",
  };
}
