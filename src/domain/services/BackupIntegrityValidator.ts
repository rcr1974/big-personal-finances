import { validateAnnualGoalInvariants } from "@/domain/entities/AnnualGoal";
import { validateTransactionParticipants } from "@/domain/entities/CapitalTransaction";
import { ValidationError } from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

function validateMoneyField(
  errors: string[],
  context: string,
  cents: number,
  constraint: "any" | "non_negative" | "positive",
): void {
  try {
    const money = Money.fromCents(cents);
    if (constraint === "non_negative" && money.isNegative()) {
      errors.push(`${context}: el importe no puede ser negativo.`);
    } else if (constraint === "positive" && !money.isPositive()) {
      errors.push(`${context}: el importe debe ser mayor que 0,00 €.`);
    }
  } catch (err) {
    if (err instanceof ValidationError) {
      errors.push(`${context}: ${err.message}`);
      return;
    }
    throw err;
  }
}

function validateYearMonthField(
  errors: string[],
  context: string,
  raw: string,
): YearMonth | null {
  try {
    return YearMonth.parse(raw);
  } catch (err) {
    if (err instanceof ValidationError) {
      errors.push(`${context}: ${err.message}`);
      return null;
    }
    throw err;
  }
}

function validateNonBlankText(
  errors: string[],
  context: string,
  value: string,
): void {
  if (value.trim().length === 0) {
    errors.push(`${context}: no puede estar vacío ni contener solo espacios.`);
  }
}

export class BackupIntegrityValidator {
  static validate(backup: BackupFileDto): string[] {
    const errors: string[] = [];

    if ((backup.schemaVersion as number) !== 1) {
      errors.push(
        `schemaVersion no soportada (${String(backup.schemaVersion)}). Solo se admite schemaVersion = 1.`,
      );
    }

    const { data } = backup;

    // 1. Cuentas: unicidad de IDs, Money y startMonth
    const accountIds = new Set<string>();
    for (const account of data.accounts) {
      if (accountIds.has(account.id)) {
        errors.push(`Cuenta duplicada con id "${account.id}".`);
      } else {
        accountIds.add(account.id);
      }

      validateNonBlankText(errors, `Cuenta "${account.id}" (name)`, account.name);
      validateNonBlankText(
        errors,
        `Cuenta "${account.id}" (institution)`,
        account.institution,
      );
      validateMoneyField(
        errors,
        `Cuenta "${account.id}" (initialBalanceCents)`,
        account.initialBalanceCents,
        "any",
      );
      validateYearMonthField(
        errors,
        `Cuenta "${account.id}" (startMonth)`,
        account.startMonth,
      );
    }

    // 2. Vehículos: unicidad de IDs, Money y startMonth
    const vehicleIds = new Set<string>();
    for (const vehicle of data.vehicles) {
      if (vehicleIds.has(vehicle.id)) {
        errors.push(`Vehículo duplicado con id "${vehicle.id}".`);
      } else {
        vehicleIds.add(vehicle.id);
      }

      validateNonBlankText(errors, `Vehículo "${vehicle.id}" (name)`, vehicle.name);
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

    // 3. Flujos mensuales: unicidad ID, clave única (accountId, yearMonth), FK accountId y Money
    const flowIds = new Set<string>();
    const flowCompositeKeys = new Set<string>();
    for (const flow of data.monthlyFlows) {
      if (flowIds.has(flow.id)) {
        errors.push(`Flujo mensual duplicado con id "${flow.id}".`);
      } else {
        flowIds.add(flow.id);
      }

      const compositeKey = `${flow.accountId}::${flow.yearMonth}`;
      if (flowCompositeKeys.has(compositeKey)) {
        errors.push(
          `Flujo mensual duplicado para la cuenta "${flow.accountId}" en el mes "${flow.yearMonth}".`,
        );
      } else {
        flowCompositeKeys.add(compositeKey);
      }

      if (!accountIds.has(flow.accountId)) {
        errors.push(
          `Flujo mensual "${flow.id}" referencia una cuenta inexistente ("${flow.accountId}").`,
        );
      }

      validateYearMonthField(
        errors,
        `Flujo mensual "${flow.id}" (yearMonth)`,
        flow.yearMonth,
      );
      validateMoneyField(
        errors,
        `Flujo mensual "${flow.id}" (incomeCents)`,
        flow.incomeCents,
        "non_negative",
      );
      validateMoneyField(
        errors,
        `Flujo mensual "${flow.id}" (expenseCents)`,
        flow.expenseCents,
        "non_negative",
      );
      validateMoneyField(
        errors,
        `Flujo mensual "${flow.id}" (adjustmentCents)`,
        flow.adjustmentCents,
        "any",
      );
    }

    // 4. Valoraciones: unicidad ID, clave única (vehicleId, yearMonth), FK vehicleId y Money
    const valuationIds = new Set<string>();
    const valuationCompositeKeys = new Set<string>();
    for (const valuation of data.valuations) {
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

    // 5. Movimientos de capital: unicidad ID, FKs, matriz de participantes, coherencia date/yearMonth y Money
    const transactionIds = new Set<string>();
    for (const tx of data.transactions) {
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

      if (tx.sourceAccountId !== null && !accountIds.has(tx.sourceAccountId)) {
        errors.push(
          `Movimiento "${tx.id}" referencia una cuenta origen inexistente ("${tx.sourceAccountId}").`,
        );
      }
      if (tx.targetAccountId !== null && !accountIds.has(tx.targetAccountId)) {
        errors.push(
          `Movimiento "${tx.id}" referencia una cuenta destino inexistente ("${tx.targetAccountId}").`,
        );
      }
      if (tx.sourceVehicleId !== null && !vehicleIds.has(tx.sourceVehicleId)) {
        errors.push(
          `Movimiento "${tx.id}" referencia un vehículo origen inexistente ("${tx.sourceVehicleId}").`,
        );
      }
      if (tx.targetVehicleId !== null && !vehicleIds.has(tx.targetVehicleId)) {
        errors.push(
          `Movimiento "${tx.id}" referencia un vehículo destino inexistente ("${tx.targetVehicleId}").`,
        );
      }
    }

    // 6. Objetivos anuales: unicidad ID, matriz type x scope, Money y FKs de scopeIds
    const goalIds = new Set<string>();
    for (const goal of data.goals) {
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

      if (goal.scope === "accounts") {
        for (const scopeAccountId of goal.scopeIds) {
          if (!accountIds.has(scopeAccountId)) {
            errors.push(
              `Objetivo "${goal.id}" referencia una cuenta inexistente en scopeIds ("${scopeAccountId}").`,
            );
          }
        }
      } else if (goal.scope === "vehicles") {
        for (const scopeVehicleId of goal.scopeIds) {
          if (!vehicleIds.has(scopeVehicleId)) {
            errors.push(
              `Objetivo "${goal.id}" referencia un vehículo inexistente en scopeIds ("${scopeVehicleId}").`,
            );
          }
        }
      }
    }

    return errors;
  }
}
