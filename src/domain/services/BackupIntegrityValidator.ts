import { validateAnnualGoalInvariants } from "@/domain/entities/AnnualGoal";
import { validateTransactionParticipants } from "@/domain/entities/CapitalTransaction";
import { ValidationError } from "@/domain/errors/DomainError";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;
const MIN_RETURN_BPS = -10_000;
const MAX_RETURN_BPS = 1_000_000;

function validateReturnBpsField(
  errors: string[],
  context: string,
  bps: number,
): void {
  if (
    !Number.isSafeInteger(bps) ||
    bps < MIN_RETURN_BPS ||
    bps > MAX_RETURN_BPS
  ) {
    errors.push(
      `${context}: la rentabilidad en puntos básicos (${String(bps)}) debe ser un entero entre ${MIN_RETURN_BPS} y ${MAX_RETURN_BPS}.`,
    );
  }
}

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

    const version: number = backup.schemaVersion;
    if (version !== 1 && version !== 2) {
      errors.push(
        `schemaVersion no soportada (${String(backup.schemaVersion)}). Solo se admiten schemaVersion 1 o 2.`,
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

    if (backup.schemaVersion === 2) {
      const {
        analysisInstruments,
        instrumentAnnualReturns,
        instrumentMonthlyReturns,
      } = backup.data;

      // 7. Instrumentos de análisis: unicidad ID, linkedVehicleId FK, benchmarkKey único y name no vacío
      const instrumentIds = new Set<string>();
      const benchmarkKeys = new Set<string>();
      for (const instrument of analysisInstruments) {
        if (instrumentIds.has(instrument.id)) {
          errors.push(
            `Instrumento de análisis duplicado con id "${instrument.id}".`,
          );
        } else {
          instrumentIds.add(instrument.id);
        }

        validateNonBlankText(
          errors,
          `Instrumento "${instrument.id}" (name)`,
          instrument.name,
        );

        if (
          instrument.linkedVehicleId !== null &&
          !vehicleIds.has(instrument.linkedVehicleId)
        ) {
          errors.push(
            `Instrumento "${instrument.id}" referencia un vehículo vinculado inexistente ("${instrument.linkedVehicleId}").`,
          );
        }

        if (instrument.benchmarkKey !== null) {
          const normalizedKey = instrument.benchmarkKey.trim();
          if (normalizedKey.length === 0) {
            errors.push(
              `Instrumento "${instrument.id}" (benchmarkKey): no puede contener solo espacios.`,
            );
          } else {
            if (benchmarkKeys.has(normalizedKey)) {
              errors.push(
                `Clave de benchmark duplicada "${normalizedKey}" en el instrumento "${instrument.id}".`,
              );
            } else {
              benchmarkKeys.add(normalizedKey);
            }
            if (
              normalizedKey === MSCI_WORLD_BENCHMARK_KEY &&
              !instrument.isBenchmark
            ) {
              errors.push(
                `Instrumento "${instrument.id}": el índice de referencia "${normalizedKey}" debe tener isBenchmark=true.`,
              );
            }
          }
        } else if (instrument.isBenchmark) {
          errors.push(
            `Instrumento "${instrument.id}": un índice con isBenchmark=true requiere un benchmarkKey válido.`,
          );
        }
      }

      // 8. Rentabilidades anuales: unicidad ID, FK instrumentId, clave única (instrumentId, year) y rangos
      const annualIds = new Set<string>();
      const annualCompositeKeys = new Set<string>();
      for (const annual of instrumentAnnualReturns) {
        if (annualIds.has(annual.id)) {
          errors.push(
            `Rentabilidad anual duplicada con id "${annual.id}".`,
          );
        } else {
          annualIds.add(annual.id);
        }

        if (!instrumentIds.has(annual.instrumentId)) {
          errors.push(
            `Rentabilidad anual "${annual.id}" referencia un instrumento inexistente ("${annual.instrumentId}").`,
          );
        }

        const compositeKey = `${annual.instrumentId}::${String(annual.year)}`;
        if (annualCompositeKeys.has(compositeKey)) {
          errors.push(
            `Rentabilidad anual duplicada para el instrumento "${annual.instrumentId}" en el año ${String(annual.year)}.`,
          );
        } else {
          annualCompositeKeys.add(compositeKey);
        }

        if (
          !Number.isSafeInteger(annual.year) ||
          annual.year < MIN_ANALYSIS_YEAR ||
          annual.year > MAX_ANALYSIS_YEAR
        ) {
          errors.push(
            `Rentabilidad anual "${annual.id}" (year): el año ${String(annual.year)} debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
          );
        }

        validateReturnBpsField(
          errors,
          `Rentabilidad anual "${annual.id}" (returnBps)`,
          annual.returnBps,
        );
      }

      // 9. Rentabilidades mensuales: unicidad ID, FK instrumentId, clave única (instrumentId, yearMonth) e invariante
      const monthlyIds = new Set<string>();
      const monthlyCompositeKeys = new Set<string>();
      for (const monthly of instrumentMonthlyReturns) {
        if (monthlyIds.has(monthly.id)) {
          errors.push(
            `Rentabilidad mensual duplicada con id "${monthly.id}".`,
          );
        } else {
          monthlyIds.add(monthly.id);
        }

        if (!instrumentIds.has(monthly.instrumentId)) {
          errors.push(
            `Rentabilidad mensual "${monthly.id}" referencia un instrumento inexistente ("${monthly.instrumentId}").`,
          );
        }

        const compositeKey = `${monthly.instrumentId}::${monthly.yearMonth}`;
        if (monthlyCompositeKeys.has(compositeKey)) {
          errors.push(
            `Rentabilidad mensual duplicada para el instrumento "${monthly.instrumentId}" en el mes "${monthly.yearMonth}".`,
          );
        } else {
          monthlyCompositeKeys.add(compositeKey);
        }

        const parsedMonth = validateYearMonthField(
          errors,
          `Rentabilidad mensual "${monthly.id}" (yearMonth)`,
          monthly.yearMonth,
        );
        if (
          parsedMonth !== null &&
          (parsedMonth.year < MIN_ANALYSIS_YEAR ||
            parsedMonth.year > MAX_ANALYSIS_YEAR)
        ) {
          errors.push(
            `Rentabilidad mensual "${monthly.id}" (yearMonth): el año ${String(parsedMonth.year)} debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
          );
        }

        if (monthly.closePrice === null && monthly.returnBps === null) {
          errors.push(
            `Rentabilidad mensual "${monthly.id}" (${monthly.yearMonth}): debe incluir al menos closePrice o returnBps.`,
          );
        }

        if (monthly.closePrice !== null) {
          const parsedPrice = ClosePriceTextSchema.safeParse(
            monthly.closePrice,
          );
          if (!parsedPrice.success) {
            errors.push(
              `Rentabilidad mensual "${monthly.id}" (closePrice): precio decimal positivo inválido ("${monthly.closePrice}").`,
            );
          }
        }

        if (monthly.returnBps !== null) {
          validateReturnBpsField(
            errors,
            `Rentabilidad mensual "${monthly.id}" (returnBps)`,
            monthly.returnBps,
          );
        }
      }
    }

    return errors;
  }
}
