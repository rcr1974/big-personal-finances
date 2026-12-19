import {
  createMonthlyFlow,
  type MonthlyFlow,
} from "@/domain/entities/MonthlyFlow";
import { createValuation } from "@/domain/entities/Valuation";
import { updateVehicle } from "@/domain/entities/Vehicle";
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
    const targetMonthStr = targetMonth.toString();
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      // 1. Lectura de estado actual dentro de la transacción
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

      // 2. Escritura 1: cerrar todas las cuentas visibles en targetMonth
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

      // 3. Escritura 2: arrastrar valoraciones carry-forward para vehículos visibles sin valoración explícita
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
        const hasExplicit = vehicleVals.some(
          (val) => val.yearMonth === targetMonthStr,
        );
        if (hasExplicit) {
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
        const infoUnits = priorValuation?.infoUnits ?? vehicle.infoUnits;
        const infoUnitPriceCents =
          priorValuation?.infoUnitPriceCents ?? vehicle.infoUnitPriceCents;

        const valuation = createValuation({
          id: crypto.randomUUID(),
          userId,
          vehicleId: vehicle.id,
          yearMonth: targetMonthStr,
          totalValueCents: carriedValueCents,
          infoUnits,
          infoUnitPriceCents,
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

      return {
        yearMonth: targetMonthStr,
        closedAccountsCount: visibleAccounts.length,
        carriedValuationsCount,
      };
    });
  }
}
