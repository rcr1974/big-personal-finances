import { createMonthlyFlow, type MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { createValuation, type Valuation } from "@/domain/entities/Valuation";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AppSettingsRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import {
  AnomalyDetector,
  DEFAULT_ANOMALY_CONFIG,
  calculateNetVehicleFlowsInMonthCents,
  type VehicleAnomalyInput,
} from "@/domain/services/AnomalyDetector";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  MonthlyClosePayloadSchema,
  type MonthlyClosePayloadInput,
  type PreviewMonthlyCloseResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import {
  assertNoDuplicatePayloadIds,
  groupValuationsByVehicle,
  isVehicleVisibleInMonth,
  resolvePreviousVehicleValueCents,
} from "./monthly-close-helpers";

export class PreviewMonthlyCloseUseCase {
  private readonly accountRepository: Pick<AccountRepository, "findAll">;
  private readonly monthlyFlowRepository: Pick<
    MonthlyFlowRepository,
    "findUpToMonth"
  >;
  private readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  private readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  private readonly appSettingsRepository: Pick<
    AppSettingsRepository,
    "findByUserId"
  >;
  private readonly clock: Clock;

  constructor(
    accountRepository: Pick<AccountRepository, "findAll">,
    monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">,
    vehicleRepository: Pick<VehicleRepository, "findAll">,
    valuationRepository: Pick<ValuationRepository, "findAll">,
    transactionRepository: Pick<CapitalTransactionRepository, "findUpToMonth">,
    appSettingsRepository: Pick<AppSettingsRepository, "findByUserId">,
    clock: Clock,
  ) {
    this.accountRepository = accountRepository;
    this.monthlyFlowRepository = monthlyFlowRepository;
    this.vehicleRepository = vehicleRepository;
    this.valuationRepository = valuationRepository;
    this.transactionRepository = transactionRepository;
    this.appSettingsRepository = appSettingsRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: MonthlyClosePayloadInput,
  ): Promise<PreviewMonthlyCloseResponseDto> {
    const parsed = MonthlyClosePayloadSchema.parse(input);
    assertNoDuplicatePayloadIds(parsed);

    const targetMonth = YearMonth.parse(parsed.yearMonth);
    const targetMonthStr = targetMonth.toString();
    const prevMonth = targetMonth.previous();
    const nowIso = this.clock.nowIso();

    const [
      accounts,
      flowsUpToMonth,
      vehicles,
      valuations,
      transactionsUpToMonth,
      settings,
    ] = await Promise.all([
      this.accountRepository.findAll(userId, { includeArchived: true }),
      this.monthlyFlowRepository.findUpToMonth(userId, targetMonthStr),
      this.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.valuationRepository.findAll(userId),
      this.transactionRepository.findUpToMonth(userId, targetMonthStr),
      this.appSettingsRepository.findByUserId(userId),
    ]);

    const accountsById = new Map(accounts.map((acc) => [acc.id, acc]));
    for (const flowInput of parsed.flows) {
      const account = accountsById.get(flowInput.accountId);
      if (account === undefined) {
        throw new NotFoundError("Cuenta no encontrada.", {
          accountId: flowInput.accountId,
        });
      }
      if (targetMonth.isBefore(YearMonth.parse(account.startMonth))) {
        throw new ValidationError(
          "No se puede previsualizar un flujo anterior al mes de inicio de la cuenta.",
          {
            accountId: account.id,
            yearMonth: targetMonthStr,
            startMonth: account.startMonth,
          },
        );
      }
    }

    const vehiclesById = new Map(vehicles.map((veh) => [veh.id, veh]));
    for (const valInput of parsed.valuations) {
      const vehicle = vehiclesById.get(valInput.vehicleId);
      if (vehicle === undefined) {
        throw new NotFoundError("Vehículo no encontrado.", {
          vehicleId: valInput.vehicleId,
        });
      }
      if (targetMonth.isBefore(YearMonth.parse(vehicle.startMonth))) {
        throw new ValidationError(
          "No se puede previsualizar una valoración anterior al mes de inicio del vehículo.",
          {
            vehicleId: vehicle.id,
            yearMonth: targetMonthStr,
            startMonth: vehicle.startMonth,
          },
        );
      }
    }

    // Snapshot ANTES (mes inmediatamente anterior: targetMonth.previous())
    const beforeFlows = BalanceCalculator.calculateAllAccountsForMonth(
      accounts,
      flowsUpToMonth,
      transactionsUpToMonth,
      prevMonth,
    );
    const beforeLiquidity = Money.fromCents(
      beforeFlows.totals.closingBalanceCents,
    );
    const beforePortfolio = Money.fromCents(
      PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
        vehicles,
        valuations,
        prevMonth,
      ),
    );
    const beforeNetWorth = beforeLiquidity.add(beforePortfolio);

    // Simulación en memoria de flujos para targetMonth (cero escrituras en SQLite)
    const simulatedFlowByKey = new Map<string, MonthlyFlow>();
    for (const flow of flowsUpToMonth) {
      simulatedFlowByKey.set(`${flow.accountId}:${flow.yearMonth}`, flow);
    }
    for (const flowInput of parsed.flows) {
      const key = `${flowInput.accountId}:${targetMonthStr}`;
      const existing = simulatedFlowByKey.get(key);
      simulatedFlowByKey.set(
        key,
        createMonthlyFlow({
          id: existing?.id ?? `preview-${flowInput.accountId}-${targetMonthStr}`,
          userId,
          accountId: flowInput.accountId,
          yearMonth: targetMonthStr,
          incomeCents: flowInput.incomeCents,
          expenseCents: flowInput.expenseCents,
          adjustmentCents: flowInput.adjustmentCents,
          isClosed: existing?.isClosed ?? false,
          nowIso,
        }),
      );
    }
    const simulatedFlows = Array.from(simulatedFlowByKey.values());

    // Simulación en memoria de valoraciones para targetMonth (cero escrituras en SQLite)
    const simulatedValuationByKey = new Map<string, Valuation>();
    for (const val of valuations) {
      simulatedValuationByKey.set(`${val.vehicleId}:${val.yearMonth}`, val);
    }
    for (const valInput of parsed.valuations) {
      const key = `${valInput.vehicleId}:${targetMonthStr}`;
      const existing = simulatedValuationByKey.get(key);
      simulatedValuationByKey.set(
        key,
        createValuation({
          id: existing?.id ?? `preview-${valInput.vehicleId}-${targetMonthStr}`,
          userId,
          vehicleId: valInput.vehicleId,
          yearMonth: targetMonthStr,
          totalValueCents: valInput.totalValueCents,
          infoUnits: valInput.infoUnits,
          infoUnitPriceCents: valInput.infoUnitPriceCents,
          nowIso,
        }),
      );
    }
    const simulatedValuations = Array.from(simulatedValuationByKey.values());

    // Snapshot DESPUÉS (targetMonth simulado)
    const afterFlows = BalanceCalculator.calculateAllAccountsForMonth(
      accounts,
      simulatedFlows,
      transactionsUpToMonth,
      targetMonth,
    );
    const afterLiquidity = Money.fromCents(
      afterFlows.totals.closingBalanceCents,
    );
    const afterPortfolio = Money.fromCents(
      PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
        vehicles,
        simulatedValuations,
        targetMonth,
      ),
    );
    const afterNetWorth = afterLiquidity.add(afterPortfolio);

    const netWorthDelta = afterNetWorth.subtract(beforeNetWorth);
    const netWorthDeltaRatio = beforeNetWorth.isPositive()
      ? netWorthDelta.ratioTo(beforeNetWorth)
      : null;

    // Detección de anomalías (no bloqueante)
    const anomalyConfig =
      settings !== null
        ? {
            enabled: settings.anomalyAlertsEnabled,
            thresholdPct: settings.anomalyThresholdPct,
          }
        : DEFAULT_ANOMALY_CONFIG;

    const existingValuationsByVehicle = groupValuationsByVehicle(valuations);
    const simulatedValuationsByVehicle =
      groupValuationsByVehicle(simulatedValuations);

    const vehicleAnomalyInputs: VehicleAnomalyInput[] = [];
    for (const vehicle of vehicles) {
      if (!isVehicleVisibleInMonth(vehicle, targetMonth)) {
        continue;
      }
      const existingVehicleVals =
        existingValuationsByVehicle.get(vehicle.id) ?? [];
      const simulatedVehicleVals =
        simulatedValuationsByVehicle.get(vehicle.id) ?? [];

      const previousValueCents = resolvePreviousVehicleValueCents(
        vehicle,
        existingVehicleVals,
        targetMonth,
      );
      const netVehicleFlowsInMonthCents = calculateNetVehicleFlowsInMonthCents(
        vehicle.id,
        transactionsUpToMonth,
        targetMonthStr,
      );
      const proposedValueCents = PortfolioCalculator.resolveVehicleValueAtMonth(
        vehicle,
        simulatedVehicleVals,
        targetMonth,
      ).valueCents;

      vehicleAnomalyInputs.push({
        vehicleId: vehicle.id,
        vehicleName: vehicle.name,
        previousValueCents,
        netVehicleFlowsInMonthCents,
        proposedValueCents,
      });
    }

    const anomalies = AnomalyDetector.detect({
      config: anomalyConfig,
      accounts: afterFlows.rows.map((row) => ({
        accountId: row.accountId,
        accountName: row.accountName,
        openingBalanceCents: row.openingBalanceCents,
        closingBalanceCents: row.closingBalanceCents,
      })),
      vehicles: vehicleAnomalyInputs,
    });

    return {
      yearMonth: targetMonthStr,
      before: {
        liquidityCents: beforeLiquidity.cents,
        portfolioCents: beforePortfolio.cents,
        netWorthCents: beforeNetWorth.cents,
      },
      after: {
        liquidityCents: afterLiquidity.cents,
        portfolioCents: afterPortfolio.cents,
        netWorthCents: afterNetWorth.cents,
      },
      netWorthDeltaCents: netWorthDelta.cents,
      netWorthDeltaRatio,
      monthlySavingsCents: afterFlows.totals.netSavingsCents,
      savingsRateRatio: afterFlows.totals.savingsRateRatio,
      anomalies,
    };
  }
}
