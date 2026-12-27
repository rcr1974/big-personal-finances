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
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  CloseEmptyMonthInputSchema,
  type CloseEmptyMonthInput,
  type CloseEmptyMonthResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import {
  assertMonthNotAlreadyClosed,
  assertNotFutureMonth,
  findLatestPriorValuation,
  findVisibleAccountsInMonth,
  groupValuationsByVehicle,
  isVehicleArchivedAtOrBeforeMonth,
  isVehicleVisibleInMonth,
  resolvePreviousVehicleValueCents,
} from "./monthly-close-helpers";

export interface CloseEmptyMonthRepositories {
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
}

async function closeVisibleAccountsForEmptyMonth(params: {
  readonly repos: CloseEmptyMonthRepositories;
  readonly userId: string;
  readonly targetMonth: YearMonth;
  readonly nowIso: string;
  readonly accounts: readonly Account[];
  readonly flowsUpToMonth: readonly MonthlyFlow[];
  readonly transactionsUpToMonth: readonly CapitalTransaction[];
}): Promise<number> {
  const {
    repos,
    userId,
    targetMonth,
    nowIso,
    accounts,
    flowsUpToMonth,
    transactionsUpToMonth,
  } = params;
  const targetMonthStr = targetMonth.toString();

  const existingFlowByAccount = new Map<string, MonthlyFlow>();
  for (const flow of flowsUpToMonth) {
    if (flow.yearMonth === targetMonthStr) {
      existingFlowByAccount.set(flow.accountId, flow);
    }
  }

  const visibleAccounts = findVisibleAccountsInMonth(
    accounts,
    flowsUpToMonth,
    transactionsUpToMonth,
    targetMonth,
  );

  for (const account of visibleAccounts) {
    const existing = existingFlowByAccount.get(account.id);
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
    await repos.monthlyFlows.upsert(userId, closedFlow);
  }

  return visibleAccounts.length;
}

async function carryForwardVehicleValuations(params: {
  readonly repos: CloseEmptyMonthRepositories;
  readonly userId: string;
  readonly targetMonth: YearMonth;
  readonly nowIso: string;
  readonly vehicles: readonly Vehicle[];
  readonly allValuations: readonly Valuation[];
}): Promise<number> {
  const { repos, userId, targetMonth, nowIso, vehicles, allValuations } =
    params;
  const targetMonthStr = targetMonth.toString();
  const valuationsByVehicle = groupValuationsByVehicle(allValuations);
  const visibleVehicles = vehicles.filter((vehicle) =>
    isVehicleVisibleInMonth(vehicle, targetMonth),
  );

  let carriedValuationsCount = 0;
  for (const vehicle of visibleVehicles) {
    if (isVehicleArchivedAtOrBeforeMonth(vehicle, targetMonth)) {
      continue;
    }

    const vehicleVals = valuationsByVehicle.get(vehicle.id) ?? [];
    if (vehicleVals.some((val) => val.yearMonth === targetMonthStr)) {
      continue;
    }

    const carriedValueCents = resolvePreviousVehicleValueCents(
      vehicle,
      vehicleVals,
      targetMonth,
    );
    const priorValuation = findLatestPriorValuation(
      vehicleVals,
      targetMonthStr,
    );

    const valuation = createValuation({
      id: crypto.randomUUID(),
      userId,
      vehicleId: vehicle.id,
      yearMonth: targetMonthStr,
      totalValueCents: carriedValueCents,
      infoUnits: priorValuation?.infoUnits ?? vehicle.infoUnits,
      infoUnitPriceCents:
        priorValuation?.infoUnitPriceCents ?? vehicle.infoUnitPriceCents,
      nowIso,
    });
    await repos.valuations.upsert(userId, valuation);

    const latest = await repos.valuations.findLatestByVehicle(
      userId,
      vehicle.id,
    );
    if (
      vehicle.archivedAt === null &&
      latest !== null &&
      latest.yearMonth === targetMonthStr
    ) {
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

    carriedValuationsCount += 1;
  }

  return carriedValuationsCount;
}

export class CloseEmptyMonthUseCase {
  private readonly unitOfWork: UnitOfWork<CloseEmptyMonthRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<CloseEmptyMonthRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: CloseEmptyMonthInput,
  ): Promise<CloseEmptyMonthResponseDto> {
    const parsed = CloseEmptyMonthInputSchema.parse(input);
    const targetMonth = YearMonth.parse(parsed.yearMonth);
    assertNotFutureMonth(targetMonth, this.clock.currentYearMonth());
    const targetMonthStr = targetMonth.toString();
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const [
        accounts,
        flowsUpToMonth,
        transactionsUpToMonth,
        vehicles,
        allValuations,
      ] = await Promise.all([
        repos.accounts.findAll(userId, { includeArchived: true }),
        repos.monthlyFlows.findUpToMonth(userId, targetMonthStr),
        repos.transactions.findUpToMonth(userId, targetMonthStr),
        repos.vehicles.findAll(userId, { includeArchived: true }),
        repos.valuations.findAll(userId),
      ]);

      assertMonthNotAlreadyClosed({
        targetMonthStr,
        flowsUpToMonth,
        allowReclose: parsed.allowReclose,
      });

      const closedAccountsCount = await closeVisibleAccountsForEmptyMonth({
        repos,
        userId,
        targetMonth,
        nowIso,
        accounts,
        flowsUpToMonth,
        transactionsUpToMonth,
      });

      const carriedValuationsCount = await carryForwardVehicleValuations({
        repos,
        userId,
        targetMonth,
        nowIso,
        vehicles,
        allValuations,
      });

      return {
        yearMonth: targetMonthStr,
        closedAccountsCount,
        carriedValuationsCount,
      };
    });
  }
}
