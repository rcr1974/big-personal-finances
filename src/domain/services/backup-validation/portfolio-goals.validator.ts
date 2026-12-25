import { validateAnnualGoalInvariants } from "@/domain/entities/AnnualGoal";
import { validateTransactionParticipants } from "@/domain/entities/CapitalTransaction";
import { ValidationError } from "@/domain/errors/DomainError";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BackupFileV1Dto } from "@/shared/contracts/backup.contract";
import {
  validateMoneyField,
  validateNonBlankText,
  validateYearMonthField,
} from "./field-validators";

type BackupVehicle = BackupFileV1Dto["data"]["vehicles"][number];
type BackupValuation = BackupFileV1Dto["data"]["valuations"][number];
type BackupTransaction = BackupFileV1Dto["data"]["transactions"][number];
type BackupGoal = BackupFileV1Dto["data"]["goals"][number];

export interface PortfolioEntityRefs {
  readonly accountIds: ReadonlySet<string>;
  readonly vehicleIds: ReadonlySet<string>;
}

export function validateVehicles(
  errors: string[],
  vehicles: readonly BackupVehicle[],
): Set<string> {
  const vehicleIds = new Set<string>();

  for (const vehicle of vehicles) {
    if (vehicleIds.has(vehicle.id)) {
      errors.push(`Vehículo duplicado con id "${vehicle.id}".`);
    } else {
      vehicleIds.add(vehicle.id);
    }

    validateNonBlankText(
      errors,
      `Vehículo "${vehicle.id}" (name)`,
      vehicle.name,
    );
    validateNonBlankText(
      errors,
      `Vehículo "${vehicle.id}" (institution)`,
      vehicle.institution,
    );
    validateMoneyField(
      errors,
      `Vehículo "${vehicle.id}" (initialValueCents)`,
      vehicle.initialValueCents,
      "non_negative",
    );
    if (vehicle.infoUnitPriceCents !== null) {
      validateMoneyField(
        errors,
        `Vehículo "${vehicle.id}" (infoUnitPriceCents)`,
        vehicle.infoUnitPriceCents,
        "non_negative",
      );
    }
    validateYearMonthField(
      errors,
      `Vehículo "${vehicle.id}" (startMonth)`,
      vehicle.startMonth,
    );
  }

  return vehicleIds;
}

export function validateValuations(
  errors: string[],
  valuations: readonly BackupValuation[],
  vehicleIds: ReadonlySet<string>,
): void {
  const valuationIds = new Set<string>();
  const valuationCompositeKeys = new Set<string>();

  for (const valuation of valuations) {
    if (valuationIds.has(valuation.id)) {
      errors.push(`Valoración duplicada con id "${valuation.id}".`);
    } else {
      valuationIds.add(valuation.id);
    }

    const compositeKey = `${valuation.vehicleId}::${valuation.yearMonth}`;
    if (valuationCompositeKeys.has(compositeKey)) {
      errors.push(
        `Valoración duplicada para el vehículo "${valuation.vehicleId}" en el mes "${valuation.yearMonth}".`,
      );
    } else {
      valuationCompositeKeys.add(compositeKey);
    }

    if (!vehicleIds.has(valuation.vehicleId)) {
      errors.push(
        `Valoración "${valuation.id}" referencia un vehículo inexistente ("${valuation.vehicleId}").`,
      );
    }

    validateYearMonthField(
      errors,
      `Valoración "${valuation.id}" (yearMonth)`,
      valuation.yearMonth,
    );
    validateMoneyField(
      errors,
      `Valoración "${valuation.id}" (totalValueCents)`,
      valuation.totalValueCents,
      "non_negative",
    );
    if (valuation.infoUnitPriceCents !== null) {
      validateMoneyField(
        errors,
        `Valoración "${valuation.id}" (infoUnitPriceCents)`,
        valuation.infoUnitPriceCents,
        "non_negative",
      );
    }
  }
}

function validateTransactionDateAndMonth(
  errors: string[],
  tx: BackupTransaction,
): void {
  let derivedMonth: YearMonth | null = null;
  try {
    derivedMonth = YearMonth.fromIsoDate(tx.date);
  } catch (err) {
    if (err instanceof ValidationError) {
      errors.push(`Movimiento "${tx.id}" (date): ${err.message}`);
    } else {
      throw err;
    }
  }

  const declaredMonth = validateYearMonthField(
    errors,
    `Movimiento "${tx.id}" (yearMonth)`,
    tx.yearMonth,
  );
  if (
    derivedMonth !== null &&
    declaredMonth !== null &&
    !derivedMonth.equals(declaredMonth)
  ) {
    errors.push(
      `Movimiento "${tx.id}": el campo yearMonth ("${tx.yearMonth}") no coincide con la fecha "${tx.date}" (esperado "${derivedMonth.toString()}").`,
    );
  }
}

function validateTransactionReferences(
  errors: string[],
  tx: BackupTransaction,
  refs: PortfolioEntityRefs,
): void {
  if (tx.sourceAccountId !== null && !refs.accountIds.has(tx.sourceAccountId)) {
    errors.push(
      `Movimiento "${tx.id}" referencia una cuenta origen inexistente ("${tx.sourceAccountId}").`,
    );
  }
  if (tx.targetAccountId !== null && !refs.accountIds.has(tx.targetAccountId)) {
    errors.push(
      `Movimiento "${tx.id}" referencia una cuenta destino inexistente ("${tx.targetAccountId}").`,
    );
  }
  if (tx.sourceVehicleId !== null && !refs.vehicleIds.has(tx.sourceVehicleId)) {
    errors.push(
      `Movimiento "${tx.id}" referencia un vehículo origen inexistente ("${tx.sourceVehicleId}").`,
    );
  }
  if (tx.targetVehicleId !== null && !refs.vehicleIds.has(tx.targetVehicleId)) {
    errors.push(
      `Movimiento "${tx.id}" referencia un vehículo destino inexistente ("${tx.targetVehicleId}").`,
    );
  }
}

export function validateTransactions(
  errors: string[],
  transactions: readonly BackupTransaction[],
  refs: PortfolioEntityRefs,
): void {
  const transactionIds = new Set<string>();

  for (const tx of transactions) {
    if (transactionIds.has(tx.id)) {
      errors.push(`Movimiento de capital duplicado con id "${tx.id}".`);
    } else {
      transactionIds.add(tx.id);
    }

    validateMoneyField(
      errors,
      `Movimiento "${tx.id}" (amountCents)`,
      tx.amountCents,
      "positive",
    );
    validateTransactionDateAndMonth(errors, tx);

    try {
      validateTransactionParticipants({
        type: tx.type,
        sourceAccountId: tx.sourceAccountId,
        targetAccountId: tx.targetAccountId,
        sourceVehicleId: tx.sourceVehicleId,
        targetVehicleId: tx.targetVehicleId,
        isFullLiquidation: tx.isFullLiquidation,
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        errors.push(`Movimiento "${tx.id}": ${err.message}`);
      } else {
        throw err;
      }
    }

    validateTransactionReferences(errors, tx, refs);
  }
}

function validateGoalScopeReferences(
  errors: string[],
  goal: BackupGoal,
  refs: PortfolioEntityRefs,
): void {
  if (goal.scope === "accounts") {
    for (const scopeAccountId of goal.scopeIds) {
      if (!refs.accountIds.has(scopeAccountId)) {
        errors.push(
          `Objetivo "${goal.id}" referencia una cuenta inexistente en scopeIds ("${scopeAccountId}").`,
        );
      }
    }
    return;
  }

  if (goal.scope === "vehicles") {
    for (const scopeVehicleId of goal.scopeIds) {
      if (!refs.vehicleIds.has(scopeVehicleId)) {
        errors.push(
          `Objetivo "${goal.id}" referencia un vehículo inexistente en scopeIds ("${scopeVehicleId}").`,
        );
      }
    }
  }
}

export function validateGoals(
  errors: string[],
  goals: readonly BackupGoal[],
  refs: PortfolioEntityRefs,
): void {
  const goalIds = new Set<string>();

  for (const goal of goals) {
    if (goalIds.has(goal.id)) {
      errors.push(`Objetivo anual duplicado con id "${goal.id}".`);
    } else {
      goalIds.add(goal.id);
    }

    try {
      validateAnnualGoalInvariants({
        year: goal.year,
        name: goal.name,
        type: goal.type,
        scope: goal.scope,
        scopeIds: goal.scopeIds,
        targetCents: goal.targetCents,
        priorAccumulatedCents: goal.priorAccumulatedCents,
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        errors.push(`Objetivo "${goal.id}": ${err.message}`);
      } else {
        throw err;
      }
    }

    validateGoalScopeReferences(errors, goal, refs);
  }
}
