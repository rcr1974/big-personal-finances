import { validateAnnualGoalInvariants } from "@/domain/entities/AnnualGoal";
import {
  BUCKET_TOTAL_TARGET_BPS,
  MAX_BUCKET_BPS,
  MAX_KID_RISK_LEVEL,
  MIN_BUCKET_BPS,
  MIN_KID_RISK_LEVEL,
  PATRIMONIAL_BUCKET_ORDER,
} from "@/domain/entities/BucketTarget";
import { validateTransactionParticipants } from "@/domain/entities/CapitalTransaction";
import { MAX_WATCHLIST_LINKS } from "@/domain/entities/WatchlistLink";
import {
  MAX_WATCHLIST_TAGS,
  normalizeWatchlistTag,
} from "@/domain/entities/WatchlistTag";
import { ValidationError } from "@/domain/errors/DomainError";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import { YAHOO_TICKER_REGEX } from "@/shared/contracts/common.contract";
import { PatrimonialBucketSchema } from "@/shared/contracts/enums.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import { isSafeHttpsUrl } from "@/shared/contracts/watchlist.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;
const MIN_RETURN_BPS = -10_000;
const MAX_RETURN_BPS = 1_000_000;
const MIN_TER_BPS = 0;
const MAX_TER_BPS = 10_000;
const MAX_LINK_LABEL_LENGTH = 60;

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

function validateYahooTickerField(
  errors: string[],
  context: string,
  raw: string | null,
): void {
  if (raw === null) {
    return;
  }
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > 24 ||
    trimmed !== raw ||
    !YAHOO_TICKER_REGEX.test(trimmed.toUpperCase())
  ) {
    errors.push(
      `${context}: el ticker de Yahoo Finance ("${raw}") no tiene un formato válido.`,
    );
  }
}

export class BackupIntegrityValidator {
  static validate(backup: BackupFileDto): string[] {
    const errors: string[] = [];

    const version: number = backup.schemaVersion;
    if (
      version !== 1 &&
      version !== 2 &&
      version !== 3 &&
      version !== 4 &&
      version !== 5
    ) {
      errors.push(
        `schemaVersion no soportada (${String(backup.schemaVersion)}). Solo se admiten schemaVersion 1, 2, 3, 4 o 5.`,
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

    if (
      backup.schemaVersion === 2 ||
      backup.schemaVersion === 3 ||
      backup.schemaVersion === 4 ||
      backup.schemaVersion === 5
    ) {
      const {
        analysisInstruments,
        instrumentAnnualReturns,
        instrumentMonthlyReturns,
      } = backup.data;

      // 7. Instrumentos de análisis: unicidad ID, linkedVehicleId único/FK, tipo índice sin vehículo, benchmarkKey único y name no vacío
      const instrumentIds = new Set<string>();
      const benchmarkKeys = new Set<string>();
      const linkedAnalysisVehicleIds = new Set<string>();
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

        if (instrument.linkedVehicleId !== null) {
          if (instrument.type === "index") {
            errors.push(
              `Instrumento "${instrument.id}": un índice de referencia no puede tener linkedVehicleId.`,
            );
          }
          if (!vehicleIds.has(instrument.linkedVehicleId)) {
            errors.push(
              `Instrumento "${instrument.id}" referencia un vehículo vinculado inexistente ("${instrument.linkedVehicleId}").`,
            );
          }
          if (linkedAnalysisVehicleIds.has(instrument.linkedVehicleId)) {
            errors.push(
              `Vehículo vinculado duplicado ("${instrument.linkedVehicleId}") en el instrumento de análisis "${instrument.id}".`,
            );
          } else {
            linkedAnalysisVehicleIds.add(instrument.linkedVehicleId);
          }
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

    if (
      backup.schemaVersion === 3 ||
      backup.schemaVersion === 4 ||
      backup.schemaVersion === 5
    ) {
      const {
        watchlistInstruments,
        watchlistLinks,
        watchlistTags,
        watchlistAnnualReturns,
        watchlistMonthlyReturns,
      } = backup.data;

      // 10. Instrumentos Watchlist: unicidad ID, name, terBps, linkedVehicleId, benchmarkKey/isBenchmark y benchmarkInstrumentId
      const watchlistById = new Map<
        string,
        (typeof watchlistInstruments)[number]
      >();
      const watchlistBenchmarkKeys = new Set<string>();

      for (const instrument of watchlistInstruments) {
        if (watchlistById.has(instrument.id)) {
          errors.push(
            `Instrumento de Watchlist duplicado con id "${instrument.id}".`,
          );
        } else {
          watchlistById.set(instrument.id, instrument);
        }

        validateNonBlankText(
          errors,
          `Watchlist "${instrument.id}" (name)`,
          instrument.name,
        );

        if (
          instrument.terBps !== null &&
          (!Number.isSafeInteger(instrument.terBps) ||
            instrument.terBps < MIN_TER_BPS ||
            instrument.terBps > MAX_TER_BPS)
        ) {
          errors.push(
            `Watchlist "${instrument.id}" (terBps): el TER (${String(instrument.terBps)}) debe ser un entero entre ${MIN_TER_BPS} y ${MAX_TER_BPS}.`,
          );
        }

        if (instrument.linkedVehicleId !== null) {
          if (instrument.type === "index") {
            errors.push(
              `Watchlist "${instrument.id}": un índice de referencia no puede tener linkedVehicleId.`,
            );
          }
          if (!vehicleIds.has(instrument.linkedVehicleId)) {
            errors.push(
              `Watchlist "${instrument.id}" referencia un vehículo vinculado inexistente ("${instrument.linkedVehicleId}").`,
            );
          }
        }

        if (instrument.benchmarkKey !== null) {
          const normalizedKey = instrument.benchmarkKey.trim();
          if (normalizedKey.length === 0) {
            errors.push(
              `Watchlist "${instrument.id}" (benchmarkKey): no puede contener solo espacios.`,
            );
          } else {
            if (watchlistBenchmarkKeys.has(normalizedKey)) {
              errors.push(
                `Clave de benchmark Watchlist duplicada "${normalizedKey}" en el instrumento "${instrument.id}".`,
              );
            } else {
              watchlistBenchmarkKeys.add(normalizedKey);
            }
            if (
              normalizedKey === MSCI_WORLD_BENCHMARK_KEY &&
              !instrument.isBenchmark
            ) {
              errors.push(
                `Watchlist "${instrument.id}": el índice de referencia "${normalizedKey}" debe tener isBenchmark=true.`,
              );
            }
          }
        } else if (instrument.isBenchmark) {
          errors.push(
            `Watchlist "${instrument.id}": un índice con isBenchmark=true requiere un benchmarkKey válido.`,
          );
        }
      }

      // Segunda pasada Watchlist: validar FK benchmarkInstrumentId hacia tipo "index", no auto-referencia y ausencia de ciclos
      for (const instrument of watchlistInstruments) {
        if (instrument.benchmarkInstrumentId === null) {
          continue;
        }
        if (instrument.benchmarkInstrumentId === instrument.id) {
          errors.push(
            `Watchlist "${instrument.id}": un instrumento no puede referenciarse a sí mismo como benchmarkInstrumentId.`,
          );
          continue;
        }
        const target = watchlistById.get(instrument.benchmarkInstrumentId);
        if (target === undefined) {
          errors.push(
            `Watchlist "${instrument.id}" referencia un benchmarkInstrumentId inexistente ("${instrument.benchmarkInstrumentId}").`,
          );
          continue;
        }
        if (target.type !== "index") {
          errors.push(
            `Watchlist "${instrument.id}": benchmarkInstrumentId ("${instrument.benchmarkInstrumentId}") debe apuntar a un instrumento de tipo índice.`,
          );
          continue;
        }

        const visited = new Set<string>([instrument.id]);
        let cursor: string | null = target.id;
        while (cursor !== null) {
          if (visited.has(cursor)) {
            errors.push(
              `Watchlist "${instrument.id}": existe un ciclo de referencias en benchmarkInstrumentId.`,
            );
            break;
          }
          visited.add(cursor);
          cursor = watchlistById.get(cursor)?.benchmarkInstrumentId ?? null;
        }
      }

      // 11. Enlaces Watchlist: unicidad ID, FK instrumentId, label, SafeHttpsUrlSchema, sortOrder y tope 10 por instrumento
      const linkIds = new Set<string>();
      const linkCountByInstrument = new Map<string, number>();
      const linkLimitReported = new Set<string>();

      for (const link of watchlistLinks) {
        if (linkIds.has(link.id)) {
          errors.push(`Enlace de Watchlist duplicado con id "${link.id}".`);
        } else {
          linkIds.add(link.id);
        }

        if (!watchlistById.has(link.instrumentId)) {
          errors.push(
            `Enlace de Watchlist "${link.id}" referencia un instrumento inexistente ("${link.instrumentId}").`,
          );
        } else {
          const nextCount = (linkCountByInstrument.get(link.instrumentId) ?? 0) + 1;
          linkCountByInstrument.set(link.instrumentId, nextCount);
          if (
            nextCount > MAX_WATCHLIST_LINKS &&
            !linkLimitReported.has(link.instrumentId)
          ) {
            linkLimitReported.add(link.instrumentId);
            errors.push(
              `Watchlist "${link.instrumentId}": supera el máximo permitido de ${MAX_WATCHLIST_LINKS} enlaces por instrumento.`,
            );
          }
        }

        validateNonBlankText(
          errors,
          `Enlace de Watchlist "${link.id}" (label)`,
          link.label,
        );
        if (link.label.trim().length > MAX_LINK_LABEL_LENGTH) {
          errors.push(
            `Enlace de Watchlist "${link.id}" (label): supera el máximo de ${MAX_LINK_LABEL_LENGTH} caracteres.`,
          );
        }

        if (!isSafeHttpsUrl(link.url.trim())) {
          errors.push(
            `Enlace de Watchlist "${link.id}" (url): debe ser una URL https:// válida sin credenciales ni caracteres de control.`,
          );
        }

        if (!Number.isSafeInteger(link.sortOrder) || link.sortOrder < 0) {
          errors.push(
            `Enlace de Watchlist "${link.id}" (sortOrder): debe ser un entero mayor o igual que 0.`,
          );
        }
      }

      // 12. Etiquetas Watchlist: unicidad ID, FK instrumentId, normalización coherente, unicidad compuesta y tope 15 por instrumento
      const tagIds = new Set<string>();
      const tagCompositeKeys = new Set<string>();
      const tagCountByInstrument = new Map<string, number>();
      const tagLimitReported = new Set<string>();

      for (const tagEntry of watchlistTags) {
        if (tagIds.has(tagEntry.id)) {
          errors.push(
            `Etiqueta de Watchlist duplicada con id "${tagEntry.id}".`,
          );
        } else {
          tagIds.add(tagEntry.id);
        }

        if (!watchlistById.has(tagEntry.instrumentId)) {
          errors.push(
            `Etiqueta de Watchlist "${tagEntry.id}" referencia un instrumento inexistente ("${tagEntry.instrumentId}").`,
          );
        } else {
          const nextCount =
            (tagCountByInstrument.get(tagEntry.instrumentId) ?? 0) + 1;
          tagCountByInstrument.set(tagEntry.instrumentId, nextCount);
          if (
            nextCount > MAX_WATCHLIST_TAGS &&
            !tagLimitReported.has(tagEntry.instrumentId)
          ) {
            tagLimitReported.add(tagEntry.instrumentId);
            errors.push(
              `Watchlist "${tagEntry.instrumentId}": supera el máximo permitido de ${MAX_WATCHLIST_TAGS} etiquetas por instrumento.`,
            );
          }
        }

        let expectedNormalizedTag: string | null = null;
        try {
          expectedNormalizedTag = normalizeWatchlistTag(
            tagEntry.tag,
          ).normalizedTag;
        } catch (err) {
          if (err instanceof ValidationError) {
            errors.push(
              `Etiqueta de Watchlist "${tagEntry.id}" (tag): ${err.message}`,
            );
          } else {
            throw err;
          }
        }

        validateNonBlankText(
          errors,
          `Etiqueta de Watchlist "${tagEntry.id}" (normalizedTag)`,
          tagEntry.normalizedTag,
        );

        const declaredNormalized = tagEntry.normalizedTag.trim();
        if (
          expectedNormalizedTag !== null &&
          declaredNormalized !== expectedNormalizedTag
        ) {
          errors.push(
            `Etiqueta de Watchlist "${tagEntry.id}" (normalizedTag): "${tagEntry.normalizedTag}" no coincide con la forma normalizada esperada "${expectedNormalizedTag}".`,
          );
        }

        const effectiveNormalized =
          expectedNormalizedTag ?? declaredNormalized.toLocaleLowerCase("es-ES");
        const compositeKey = `${tagEntry.instrumentId}::${effectiveNormalized}`;
        if (tagCompositeKeys.has(compositeKey)) {
          errors.push(
            `Etiqueta de Watchlist duplicada "${effectiveNormalized}" para el instrumento "${tagEntry.instrumentId}".`,
          );
        } else {
          tagCompositeKeys.add(compositeKey);
        }
      }

      // 13. Rentabilidades anuales Watchlist: unicidad ID, FK instrumentId, clave única (instrumentId, year) y rangos
      const wlAnnualIds = new Set<string>();
      const wlAnnualCompositeKeys = new Set<string>();
      for (const annual of watchlistAnnualReturns) {
        if (wlAnnualIds.has(annual.id)) {
          errors.push(
            `Rentabilidad anual Watchlist duplicada con id "${annual.id}".`,
          );
        } else {
          wlAnnualIds.add(annual.id);
        }

        if (!watchlistById.has(annual.instrumentId)) {
          errors.push(
            `Rentabilidad anual Watchlist "${annual.id}" referencia un instrumento inexistente ("${annual.instrumentId}").`,
          );
        }

        const compositeKey = `${annual.instrumentId}::${String(annual.year)}`;
        if (wlAnnualCompositeKeys.has(compositeKey)) {
          errors.push(
            `Rentabilidad anual Watchlist duplicada para el instrumento "${annual.instrumentId}" en el año ${String(annual.year)}.`,
          );
        } else {
          wlAnnualCompositeKeys.add(compositeKey);
        }

        if (
          !Number.isSafeInteger(annual.year) ||
          annual.year < MIN_ANALYSIS_YEAR ||
          annual.year > MAX_ANALYSIS_YEAR
        ) {
          errors.push(
            `Rentabilidad anual Watchlist "${annual.id}" (year): el año ${String(annual.year)} debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
          );
        }

        validateReturnBpsField(
          errors,
          `Rentabilidad anual Watchlist "${annual.id}" (returnBps)`,
          annual.returnBps,
        );
      }

      // 14. Rentabilidades mensuales Watchlist: unicidad ID, FK instrumentId, clave única (instrumentId, yearMonth) e invariante
      const wlMonthlyIds = new Set<string>();
      const wlMonthlyCompositeKeys = new Set<string>();
      for (const monthly of watchlistMonthlyReturns) {
        if (wlMonthlyIds.has(monthly.id)) {
          errors.push(
            `Rentabilidad mensual Watchlist duplicada con id "${monthly.id}".`,
          );
        } else {
          wlMonthlyIds.add(monthly.id);
        }

        if (!watchlistById.has(monthly.instrumentId)) {
          errors.push(
            `Rentabilidad mensual Watchlist "${monthly.id}" referencia un instrumento inexistente ("${monthly.instrumentId}").`,
          );
        }

        const compositeKey = `${monthly.instrumentId}::${monthly.yearMonth}`;
        if (wlMonthlyCompositeKeys.has(compositeKey)) {
          errors.push(
            `Rentabilidad mensual Watchlist duplicada para el instrumento "${monthly.instrumentId}" en el mes "${monthly.yearMonth}".`,
          );
        } else {
          wlMonthlyCompositeKeys.add(compositeKey);
        }

        const parsedMonth = validateYearMonthField(
          errors,
          `Rentabilidad mensual Watchlist "${monthly.id}" (yearMonth)`,
          monthly.yearMonth,
        );
        if (
          parsedMonth !== null &&
          (parsedMonth.year < MIN_ANALYSIS_YEAR ||
            parsedMonth.year > MAX_ANALYSIS_YEAR)
        ) {
          errors.push(
            `Rentabilidad mensual Watchlist "${monthly.id}" (yearMonth): el año ${String(parsedMonth.year)} debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
          );
        }

        if (monthly.closePrice === null && monthly.returnBps === null) {
          errors.push(
            `Rentabilidad mensual Watchlist "${monthly.id}" (${monthly.yearMonth}): debe incluir al menos closePrice o returnBps.`,
          );
        }

        if (monthly.closePrice !== null) {
          const parsedPrice = ClosePriceTextSchema.safeParse(
            monthly.closePrice,
          );
          if (!parsedPrice.success) {
            errors.push(
              `Rentabilidad mensual Watchlist "${monthly.id}" (closePrice): precio decimal positivo inválido ("${monthly.closePrice}").`,
            );
          }
        }

        if (monthly.returnBps !== null) {
          validateReturnBpsField(
            errors,
            `Rentabilidad mensual Watchlist "${monthly.id}" (returnBps)`,
            monthly.returnBps,
          );
        }
      }
    }

    if (backup.schemaVersion === 4 || backup.schemaVersion === 5) {
      const { accounts, vehicles, bucketTargets } = backup.data;

      // 15. Clasificación de cubo patrimonial y nivel KID (0..7 | null) en cuentas y vehículos
      for (const account of accounts) {
        if (
          account.bucketKey !== null &&
          !PatrimonialBucketSchema.safeParse(account.bucketKey).success
        ) {
          errors.push(
            `Cuenta "${account.id}" (bucketKey): cubo patrimonial inválido ("${String(account.bucketKey)}").`,
          );
        }
        if (
          account.kidRiskLevel !== null &&
          (!Number.isSafeInteger(account.kidRiskLevel) ||
            account.kidRiskLevel < MIN_KID_RISK_LEVEL ||
            account.kidRiskLevel > MAX_KID_RISK_LEVEL)
        ) {
          errors.push(
            `Cuenta "${account.id}" (kidRiskLevel): el nivel KID (${String(account.kidRiskLevel)}) debe ser un entero entre ${MIN_KID_RISK_LEVEL} y ${MAX_KID_RISK_LEVEL}.`,
          );
        }
      }

      for (const vehicle of vehicles) {
        if (
          vehicle.bucketKey !== null &&
          !PatrimonialBucketSchema.safeParse(vehicle.bucketKey).success
        ) {
          errors.push(
            `Vehículo "${vehicle.id}" (bucketKey): cubo patrimonial inválido ("${String(vehicle.bucketKey)}").`,
          );
        }
        if (
          vehicle.kidRiskLevel !== null &&
          (!Number.isSafeInteger(vehicle.kidRiskLevel) ||
            vehicle.kidRiskLevel < MIN_KID_RISK_LEVEL ||
            vehicle.kidRiskLevel > MAX_KID_RISK_LEVEL)
        ) {
          errors.push(
            `Vehículo "${vehicle.id}" (kidRiskLevel): el nivel KID (${String(vehicle.kidRiskLevel)}) debe ser un entero entre ${MIN_KID_RISK_LEVEL} y ${MAX_KID_RISK_LEVEL}.`,
          );
        }
      }

      // 16. Objetivos de cubos (bucketTargets): 0 o 4 filas, unicidad de id y bucketKey, 0..10000 y suma exacta 10000
      const targetIds = new Set<string>();
      const seenBucketKeys = new Set<string>();
      let sumTargetBps = 0;

      for (const target of bucketTargets) {
        if (targetIds.has(target.id)) {
          errors.push(`Objetivo de cubo duplicado con id "${target.id}".`);
        } else {
          targetIds.add(target.id);
        }

        if (!PatrimonialBucketSchema.safeParse(target.bucketKey).success) {
          errors.push(
            `Objetivo de cubo "${target.id}" (bucketKey): cubo patrimonial inválido ("${String(target.bucketKey)}").`,
          );
        } else if (seenBucketKeys.has(target.bucketKey)) {
          errors.push(
            `Objetivo de cubo duplicado para el cubo "${target.bucketKey}".`,
          );
        } else {
          seenBucketKeys.add(target.bucketKey);
        }

        if (
          !Number.isSafeInteger(target.targetBps) ||
          target.targetBps < MIN_BUCKET_BPS ||
          target.targetBps > MAX_BUCKET_BPS
        ) {
          errors.push(
            `Objetivo de cubo "${target.id}" (targetBps): debe ser un entero entre ${MIN_BUCKET_BPS} y ${MAX_BUCKET_BPS}.`,
          );
        } else {
          sumTargetBps += target.targetBps;
        }

        if (
          !Number.isSafeInteger(target.toleranceBps) ||
          target.toleranceBps < MIN_BUCKET_BPS ||
          target.toleranceBps > MAX_BUCKET_BPS
        ) {
          errors.push(
            `Objetivo de cubo "${target.id}" (toleranceBps): debe ser un entero entre ${MIN_BUCKET_BPS} y ${MAX_BUCKET_BPS}.`,
          );
        }
      }

      if (bucketTargets.length > 0) {
        if (
          bucketTargets.length !== PATRIMONIAL_BUCKET_ORDER.length ||
          seenBucketKeys.size !== PATRIMONIAL_BUCKET_ORDER.length
        ) {
          errors.push(
            "bucketTargets debe estar vacío o incluir exactamente los 4 cubos patrimoniales sin duplicados.",
          );
        }
        if (sumTargetBps !== BUCKET_TOTAL_TARGET_BPS) {
          errors.push(
            `bucketTargets: la suma de targetBps (${String(sumTargetBps)}) debe ser exactamente ${BUCKET_TOTAL_TARGET_BPS} (100,00%).`,
          );
        }
      }
    }

    if (backup.schemaVersion === 5) {
      // 17. Validación estricta de yahooTicker en vehículos, Análisis y Watchlist
      for (const vehicle of backup.data.vehicles) {
        validateYahooTickerField(
          errors,
          `Vehículo "${vehicle.id}" (yahooTicker)`,
          vehicle.yahooTicker,
        );
      }
      for (const instrument of backup.data.analysisInstruments) {
        validateYahooTickerField(
          errors,
          `Instrumento "${instrument.id}" (yahooTicker)`,
          instrument.yahooTicker,
        );
      }
      for (const instrument of backup.data.watchlistInstruments) {
        validateYahooTickerField(
          errors,
          `Watchlist "${instrument.id}" (yahooTicker)`,
          instrument.yahooTicker,
        );
      }
    }

    return errors;
  }
}
