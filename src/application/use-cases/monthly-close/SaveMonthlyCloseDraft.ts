import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { createValuation } from "@/domain/entities/Valuation";
import { updateVehicle, type Vehicle } from "@/domain/entities/Vehicle";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  MonthlyClosePayloadSchema,
  type MonthlyClosePayloadInput,
  type SaveMonthlyCloseDraftResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import { assertNoDuplicatePayloadIds } from "./monthly-close-helpers";

export interface SaveMonthlyCloseDraftRepositories {
  readonly accounts: Pick<AccountRepository, "findById">;
  readonly monthlyFlows: Pick<
    MonthlyFlowRepository,
    "findByAccountAndMonth" | "upsert"
  >;
  readonly vehicles: Pick<VehicleRepository, "findById" | "update">;
  readonly valuations: Pick<
    ValuationRepository,
    "findByVehicleAndMonth" | "findLatestByVehicle" | "upsert"
  >;
}

export class SaveMonthlyCloseDraftUseCase {
  private readonly unitOfWork: UnitOfWork<SaveMonthlyCloseDraftRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<SaveMonthlyCloseDraftRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: MonthlyClosePayloadInput,
  ): Promise<SaveMonthlyCloseDraftResponseDto> {
    const parsed = MonthlyClosePayloadSchema.parse(input);
    assertNoDuplicatePayloadIds(parsed);

    const targetMonth = YearMonth.parse(parsed.yearMonth);
    const targetMonthStr = targetMonth.toString();
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      // Validación previa de cuentas
      for (const flowInput of parsed.flows) {
        const account = await repos.accounts.findById(
          userId,
          flowInput.accountId,
        );
        if (account === null) {
          throw new NotFoundError("Cuenta no encontrada.", {
            accountId: flowInput.accountId,
          });
        }
        if (targetMonth.isBefore(YearMonth.parse(account.startMonth))) {
          throw new ValidationError(
            "No se puede guardar un borrador anterior al mes de inicio de la cuenta.",
            {
              accountId: account.id,
              yearMonth: targetMonthStr,
              startMonth: account.startMonth,
            },
          );
        }
      }

      // Validación previa de vehículos
      const validatedVehicles = new Map<string, Vehicle>();
      for (const valInput of parsed.valuations) {
        const vehicle = await repos.vehicles.findById(
          userId,
          valInput.vehicleId,
        );
        if (vehicle === null) {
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
        validatedVehicles.set(vehicle.id, vehicle);
      }

      // Upsert de flujos preservando isClosed = true si ya estaba cerrado
      for (const flowInput of parsed.flows) {
        const existing = await repos.monthlyFlows.findByAccountAndMonth(
          userId,
          flowInput.accountId,
          targetMonthStr,
        );
        const flow = createMonthlyFlow({
          id: existing?.id ?? crypto.randomUUID(),
          userId,
          accountId: flowInput.accountId,
          yearMonth: targetMonthStr,
          incomeCents: flowInput.incomeCents,
          expenseCents: flowInput.expenseCents,
          adjustmentCents: flowInput.adjustmentCents,
          isClosed: existing?.isClosed ?? false,
          nowIso,
        });
        await repos.monthlyFlows.upsert(userId, flow);
      }

      // Upsert de valoraciones y sincronización condicional de campos informativos en vehicles
      for (const valInput of parsed.valuations) {
        const vehicle = validatedVehicles.get(valInput.vehicleId);
        if (vehicle === undefined) {
          continue;
        }
        const existing = await repos.valuations.findByVehicleAndMonth(
          userId,
          valInput.vehicleId,
          targetMonthStr,
        );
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

      return {
        yearMonth: targetMonthStr,
        savedFlowsCount: parsed.flows.length,
        savedValuationsCount: parsed.valuations.length,
      };
    });
  }
}
