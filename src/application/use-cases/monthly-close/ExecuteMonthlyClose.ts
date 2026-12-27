import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import {
  createMonthlyFlow,
  type MonthlyFlow,
} from "@/domain/entities/MonthlyFlow";
import { createValuation, type Valuation } from "@/domain/entities/Valuation";
import { updateVehicle, type Vehicle } from "@/domain/entities/Vehicle";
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
  type MonthlyClosePayload,
  type MonthlyClosePayloadInput,
} from "@/shared/contracts/monthly-close.contract";
import {
  assertMonthNotAlreadyClosed,
  assertNoDuplicatePayloadIds,
  assertNotFutureMonth,
  buildMonthlyCloseSummary,
  findVisibleAccountsInMonth,
  validateMonthlyClosePayloadTargets,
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

async function persistClosedFlows(params: {
  readonly repos: ExecuteMonthlyCloseRepositories;
  readonly userId: string;
  readonly targetMonth: YearMonth;
  readonly nowIso: string;
  readonly accounts: readonly Account[];
  readonly flowsUpToMonth: readonly MonthlyFlow[];
  readonly transactionsUpToMonth: readonly CapitalTransaction[];
  readonly payloadFlows: MonthlyClosePayload["flows"];
}): Promise<{
  readonly closedAccountsCount: number;
  readonly appliedFlowsUpToMonth: MonthlyFlow[];
}> {
  const {
    repos,
    userId,
    targetMonth,
    nowIso,
    accounts,
    flowsUpToMonth,
    transactionsUpToMonth,
    payloadFlows,
  } = params;
  const targetMonthStr = targetMonth.toString();

  const appliedFlowByKey = new Map<string, MonthlyFlow>(
    flowsUpToMonth.map((flow) => [`${flow.accountId}:${flow.yearMonth}`, flow]),
  );
  const payloadAccountIds = new Set<string>();
  const flowsToClose: MonthlyFlow[] = [];

  for (const flowInput of payloadFlows) {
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

  return {
    closedAccountsCount: flowsToClose.length,
    appliedFlowsUpToMonth: Array.from(appliedFlowByKey.values()),
  };
}

async function persistCloseValuations(params: {
  readonly repos: ExecuteMonthlyCloseRepositories;
  readonly userId: string;
  readonly targetMonthStr: string;
  readonly nowIso: string;
  readonly vehiclesById: ReadonlyMap<string, Vehicle>;
  readonly allValuations: readonly Valuation[];
  readonly payloadValuations: MonthlyClosePayload["valuations"];
}): Promise<Valuation[]> {
  const {
    repos,
    userId,
    targetMonthStr,
    nowIso,
    vehiclesById,
    allValuations,
    payloadValuations,
  } = params;

  const appliedValuationByKey = new Map<string, Valuation>(
    allValuations.map((val) => [`${val.vehicleId}:${val.yearMonth}`, val]),
  );

  for (const valInput of payloadValuations) {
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

  return Array.from(appliedValuationByKey.values());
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
    assertNotFutureMonth(targetMonth, this.clock.currentYearMonth());
    const targetMonthStr = targetMonth.toString();
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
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

      assertMonthNotAlreadyClosed({
        targetMonthStr,
        flowsUpToMonth,
        allowReclose: parsed.allowReclose,
      });

      const { vehiclesById } = validateMonthlyClosePayloadTargets({
        payload: parsed,
        accounts,
        vehicles,
        targetMonth,
        beforeStartFlowMessage:
          "No se puede cerrar un flujo anterior al mes de inicio de la cuenta.",
        beforeStartValuationMessage:
          "No se puede guardar una valoración anterior al mes de inicio del vehículo.",
      });

      const { closedAccountsCount, appliedFlowsUpToMonth } =
        await persistClosedFlows({
          repos,
          userId,
          targetMonth,
          nowIso,
          accounts,
          flowsUpToMonth,
          transactionsUpToMonth,
          payloadFlows: parsed.flows,
        });

      const appliedValuations = await persistCloseValuations({
        repos,
        userId,
        targetMonthStr,
        nowIso,
        vehiclesById,
        allValuations,
        payloadValuations: parsed.valuations,
      });

      const summary = buildMonthlyCloseSummary({
        accounts,
        existingFlowsUpToMonth: flowsUpToMonth,
        appliedFlowsUpToMonth,
        vehicles,
        existingValuations: allValuations,
        appliedValuations,
        transactionsUpToMonth,
        settings,
        targetMonth,
      });

      return {
        yearMonth: targetMonthStr,
        closedAccountsCount,
        savedValuationsCount: parsed.valuations.length,
        summary,
      };
    });
  }
}
