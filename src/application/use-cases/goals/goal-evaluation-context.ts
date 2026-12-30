import {
  assertCatalogKeyAllowed,
  loadCatalogLabelMaps,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import {
  GoalCalculator,
  type GoalCalculationContext,
} from "@/domain/services/GoalCalculator";

export interface GoalContextDependencies {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  readonly catalogOptionRepository?: CatalogOptionSeedRepo | undefined;
  readonly clock: Clock;
}

export async function loadGoalCalculationContext(
  deps: GoalContextDependencies,
  userId: string,
  year: number,
): Promise<GoalCalculationContext> {
  const currentYearMonth = deps.clock.currentYearMonth();
  const { cutoffMonth } = GoalCalculator.resolveTemporalContext(
    year,
    currentYearMonth,
  );
  const cutoffStr = cutoffMonth.toString();

  const [accounts, flows, vehicles, valuations, transactions, labelMaps] =
    await Promise.all([
      deps.accountRepository.findAll(userId, { includeArchived: true }),
      deps.monthlyFlowRepository.findUpToMonth(userId, cutoffStr),
      deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      deps.valuationRepository.findAll(userId),
      deps.transactionRepository.findUpToMonth(userId, cutoffStr),
      loadCatalogLabelMaps(deps.catalogOptionRepository, userId),
    ]);

  return {
    accounts,
    flows,
    vehicles,
    valuations,
    transactions,
    currentYearMonth,
    ...(labelMaps !== undefined
      ? { vehicleTypeLabels: labelMaps.vehicleTypeLabels }
      : {}),
  };
}

export function assertGoalScopeIdsExist(
  goal: Pick<AnnualGoal, "scope" | "scopeIds">,
  context: Pick<GoalCalculationContext, "accounts" | "vehicles">,
): void {
  if (goal.scope === "accounts") {
    const existingIds = new Set(context.accounts.map((acc) => acc.id));
    const missingId = goal.scopeIds.find((id) => !existingIds.has(id));
    if (missingId !== undefined) {
      throw new NotFoundError(
        "Una o más cuentas seleccionadas no existen o no pertenecen al usuario.",
        { accountId: missingId },
      );
    }
    return;
  }

  if (goal.scope === "vehicles") {
    const existingIds = new Set(context.vehicles.map((veh) => veh.id));
    const missingId = goal.scopeIds.find((id) => !existingIds.has(id));
    if (missingId !== undefined) {
      throw new NotFoundError(
        "Uno o más vehículos seleccionados no existen o no pertenecen al usuario.",
        { vehicleId: missingId },
      );
    }
  }
}

export async function assertGoalVehicleTypesAllowed(params: {
  readonly deps: Pick<GoalContextDependencies, "catalogOptionRepository">;
  readonly userId: string;
  readonly goal: Pick<AnnualGoal, "scope" | "scopeIds">;
  readonly nowIso: string;
  readonly allowedInactiveKeys?: ReadonlySet<string> | undefined;
}): Promise<void> {
  const { deps, userId, goal, nowIso, allowedInactiveKeys } = params;
  if (goal.scope !== "vehicle_types") {
    return;
  }

  for (const key of goal.scopeIds) {
    await assertCatalogKeyAllowed({
      repo: deps.catalogOptionRepository,
      userId,
      catalogType: "vehicle_type",
      key,
      nowIso,
      allowedInactiveKeys,
      field: "scopeIds",
    });
  }
}
