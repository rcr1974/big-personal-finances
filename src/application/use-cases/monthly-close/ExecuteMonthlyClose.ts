import {
  createMonthlyFlow,
  type MonthlyFlow,
} from "@/domain/entities/MonthlyFlow";
import { createValuation, type Valuation } from "@/domain/entities/Valuation";
import { updateVehicle } from "@/domain/entities/Vehicle";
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
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  MonthlyClosePayloadSchema,
  type ExecuteMonthlyCloseResponseDto,
  type MonthlyClosePayloadInput,
} from "@/shared/contracts/monthly-close.contract";
import {
  assertNoDuplicatePayloadIds,
  buildMonthlyCloseSummary,
  findVisibleAccountsInMonth,
} from "./monthly-close-helpers";

export interface ExecuteMonthlyCloseRepositories {
  readonly accounts: Pick<AccountRepository, "findAll">;
  readonly monthlyFlows: Pick<
    MonthlyFlowRepository,
    "findUpToMonth" | "upsert"
  >;
  readonly vehicles: Pick<VehicleRepository, "findAll" | "update">;
  readonly valuations: Pick<
    ValuationRepository,
    "findAll" | "findLatestByVehicle" | "upsert"
  >;
  readonly transactions: Pick<CapitalTransactionRepository, "findUpToMonth">;
  readonly appSettings: Pick<AppSettingsRepository, "findByUserId">;
}

export class ExecuteMonthlyCloseUseCase {
  private readonly unitOfWork: UnitOfWork<ExecuteMonthlyCloseRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ExecuteMonthlyCloseRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: MonthlyClosePayloadInput,
  ): Promise<ExecuteMonthlyCloseResponseDto> {
    const parsed = MonthlyClosePayloadSchema.parse(input);
    assertNoDuplicatePayloadIds(parsed);

    const targetMonth = YearMonth.parse(parsed.yearMonth);
    const targetMonthStr = targetMonth.toString();
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      // 1. Lectura y validación previa completa dentro de la transacción
      const [
        accounts,
        flowsUpToMonth,
        vehicles,
        allValuations,
        transactionsUpToMonth,
        settings,
      ] = await Promise.all([
        repos.accounts.findAll(userId, { includeArchived: true }),
        repos.monthlyFlows.findUpToMonth(userId, targetMonthStr),
        repos.vehicles.findAll(userId, { includeArchived: true }),
        repos.valuations.findAll(userId),
        repos.transactions.findUpToMonth(userId, targetMonthStr),
        repos.appSettings.findByUserId(userId),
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
            "No se puede cerrar un flujo anterior al mes de inicio de la cuenta.",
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
            "No se puede guardar una valoración anterior al mes de inicio del vehículo.",
            {
              vehicleId: vehicle.id,
              yearMonth: targetMonthStr,
              startMonth: vehicle.startMonth,
            },
          );
        }
      }

      // 2. Escritura 1: upsert de todas las cuentas del payload + cualquier otra cuenta visible del mes con isClosed = true
      const appliedFlowByKey = new Map<string, MonthlyFlow>();
      for (const flow of flowsUpToMonth) {
        appliedFlowByKey.set(`${flow.accountId}:${flow.yearMonth}`, flow);
      }

      const payloadAccountIds = new Set<string>();
      const flowsToClose: MonthlyFlow[] = [];

      for (const flowInput of parsed.flows) {
        payloadAccountIds.add(flowInput.accountId);
        const key = `${flowInput.accountId}:${targetMonthStr}`;
        const existing = appliedFlowByKey.get(key);
        const closedFlow = createMonthlyFlow({
          id: existing?.id ?? crypto.randomUUID(),
          userId,
          accountId: flowInput.accountId,
          yearMonth: targetMonthStr,
          incomeCents: flowInput.incomeCents,
          expenseCents: flowInput.expenseCents,
          adjustmentCents: flowInput.adjustmentCents,
          isClosed: true,
          nowIso,
        });
        flowsToClose.push(closedFlow);
        appliedFlowByKey.set(key, closedFlow);
      }

      const visibleAccounts = findVisibleAccountsInMonth(
        accounts,
        flowsUpToMonth,
        transactionsUpToMonth,
        targetMonth,
      );
      for (const account of visibleAccounts) {
        if (payloadAccountIds.has(account.id)) {
          continue;
        }
        const key = `${account.id}:${targetMonthStr}`;
        const existing = appliedFlowByKey.get(key);
        const closedFlow = createMonthlyFlow({
          id: existing?.id ?? crypto.randomUUID(),
          userId,
          accountId: account.id,
          yearMonth: targetMonthStr,
          incomeCents: existing?.incomeCents ?? 0,
          expenseCents: existing?.expenseCents ?? 0,
          adjustmentCents: existing?.adjustmentCents ?? 0,
          isClosed: true,
          nowIso,
        });
        flowsToClose.push(closedFlow);
        appliedFlowByKey.set(key, closedFlow);
      }

      for (const flow of flowsToClose) {
        await repos.monthlyFlows.upsert(userId, flow);
      }

      // 3. Escritura 2: upsert de valoraciones y sincronización condicional en vehicles
      const appliedValuationByKey = new Map<string, Valuation>();
      for (const val of allValuations) {
        appliedValuationByKey.set(`${val.vehicleId}:${val.yearMonth}`, val);
      }

      for (const valInput of parsed.valuations) {
        const vehicle = vehiclesById.get(valInput.vehicleId);
        if (vehicle === undefined) {
          continue;
        }

        const key = `${valInput.vehicleId}:${targetMonthStr}`;
        const existing = appliedValuationByKey.get(key);
        const valuation = createValuation({
          id: existing?.id ?? crypto.randomUUID(),
          userId,
          vehicleId: valInput.vehicleId,
          yearMonth: targetMonthStr,
          totalValueCents: valInput.totalValueCents,
          infoUnits: valInput.infoUnits,
          infoUnitPriceCents: valInput.infoUnitPriceCents,
          nowIso,
        });

        await repos.valuations.upsert(userId, valuation);
        appliedValuationByKey.set(key, valuation);

        const latest = await repos.valuations.findLatestByVehicle(
          userId,
          valInput.vehicleId,
        );
        if (latest !== null && latest.yearMonth === targetMonthStr) {
          const syncedVehicle = updateVehicle(
            vehicle,
            {
              infoUnits: valuation.infoUnits,
              infoUnitPriceCents: valuation.infoUnitPriceCents,
            },
            nowIso,
          );
          await repos.vehicles.update(userId, syncedVehicle);
        }
      }

      // 4. Resumen final del cierre (anomalías ±25% informativas, no bloqueantes)
      const summary = buildMonthlyCloseSummary({
        accounts,
        existingFlowsUpToMonth: flowsUpToMonth,
        appliedFlowsUpToMonth: Array.from(appliedFlowByKey.values()),
        vehicles,
        existingValuations: allValuations,
        appliedValuations: Array.from(appliedValuationByKey.values()),
        transactionsUpToMonth,
        settings,
        targetMonth,
      });

      return {
        yearMonth: targetMonthStr,
        closedAccountsCount: flowsToClose.length,
        savedValuationsCount: parsed.valuations.length,
        summary,
      };
    });
  }
}
