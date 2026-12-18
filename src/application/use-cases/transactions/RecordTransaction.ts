import { createCapitalTransaction } from "@/domain/entities/CapitalTransaction";
import { createValuation } from "@/domain/entities/Valuation";
import {
  liquidateAndArchiveVehicle,
  type Vehicle,
} from "@/domain/entities/Vehicle";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { Money } from "@/domain/value-objects/Money";
import {
  RecordTransactionInputSchema,
  type RecordTransactionInput,
  type TransactionDto,
} from "@/shared/contracts/transactions.contract";
import { toTransactionDto } from "@/application/use-cases/transactions/transaction-dto.mapper";

export interface RecordTransactionRepositories {
  readonly accounts: Pick<AccountRepository, "findById">;
  readonly vehicles: Pick<VehicleRepository, "findById" | "update">;
  readonly transactions: Pick<CapitalTransactionRepository, "save" | "findById">;
  readonly valuations: Pick<ValuationRepository, "upsert">;
}

export class RecordTransactionUseCase {
  private readonly unitOfWork: UnitOfWork<RecordTransactionRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<RecordTransactionRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: RecordTransactionInput,
  ): Promise<TransactionDto> {
    const parsed = RecordTransactionInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    const transaction = createCapitalTransaction({
      id: crypto.randomUUID(),
      userId,
      date: parsed.date,
      type: parsed.type,
      sourceAccountId: parsed.sourceAccountId,
      targetAccountId: parsed.targetAccountId,
      sourceVehicleId: parsed.sourceVehicleId,
      targetVehicleId: parsed.targetVehicleId,
      amountCents: parsed.amountCents,
      isFullLiquidation: parsed.isFullLiquidation,
      notes: parsed.notes,
      nowIso,
    });

    return this.unitOfWork.run(async (repos) => {
      let sourceAccountName: string | null = null;
      if (transaction.sourceAccountId !== null) {
        const account = await repos.accounts.findById(
          userId,
          transaction.sourceAccountId,
        );
        if (account === null) {
          throw new NotFoundError("Cuenta origen no encontrada.", {
            accountId: transaction.sourceAccountId,
          });
        }
        if (account.archivedAt !== null) {
          throw new ConflictError(
            "La cuenta origen está archivada; debe reactivarse antes de registrar un movimiento.",
            { accountId: account.id },
          );
        }
        sourceAccountName = account.name;
      }

      let targetAccountName: string | null = null;
      if (transaction.targetAccountId !== null) {
        const account = await repos.accounts.findById(
          userId,
          transaction.targetAccountId,
        );
        if (account === null) {
          throw new NotFoundError("Cuenta destino no encontrada.", {
            accountId: transaction.targetAccountId,
          });
        }
        if (account.archivedAt !== null) {
          throw new ConflictError(
            "La cuenta destino está archivada; debe reactivarse antes de registrar un movimiento.",
            { accountId: account.id },
          );
        }
        targetAccountName = account.name;
      }

      let sourceVehicle: Vehicle | null = null;
      if (transaction.sourceVehicleId !== null) {
        const vehicle = await repos.vehicles.findById(
          userId,
          transaction.sourceVehicleId,
        );
        if (vehicle === null) {
          throw new NotFoundError("Vehículo origen no encontrado.", {
            vehicleId: transaction.sourceVehicleId,
          });
        }
        if (vehicle.archivedAt !== null) {
          throw new ConflictError(
            "El vehículo origen está archivado; debe reactivarse antes de registrar un movimiento.",
            { vehicleId: vehicle.id },
          );
        }
        sourceVehicle = vehicle;
      }

      let targetVehicleName: string | null = null;
      if (transaction.targetVehicleId !== null) {
        const vehicle = await repos.vehicles.findById(
          userId,
          transaction.targetVehicleId,
        );
        if (vehicle === null) {
          throw new NotFoundError("Vehículo destino no encontrado.", {
            vehicleId: transaction.targetVehicleId,
          });
        }
        if (vehicle.archivedAt !== null) {
          throw new ConflictError(
            "El vehículo destino está archivado; debe reactivarse antes de registrar un movimiento.",
            { vehicleId: vehicle.id },
          );
        }
        targetVehicleName = vehicle.name;
      }

      await repos.transactions.save(userId, transaction);

      if (
        transaction.type === "sell" &&
        transaction.isFullLiquidation &&
        sourceVehicle !== null
      ) {
        const zeroValuation = createValuation({
          id: crypto.randomUUID(),
          userId,
          vehicleId: sourceVehicle.id,
          yearMonth: transaction.yearMonth,
          totalValueCents: Money.zero().cents,
          infoUnits: null,
          infoUnitPriceCents: null,
          nowIso,
        });
        await repos.valuations.upsert(userId, zeroValuation);

        const archivedVehicle = liquidateAndArchiveVehicle(
          sourceVehicle,
          nowIso,
        );
        await repos.vehicles.update(userId, archivedVehicle);
      }

      return toTransactionDto(transaction, {
        sourceAccountName,
        targetAccountName,
        sourceVehicleName: sourceVehicle?.name ?? null,
        targetVehicleName,
      });
    });
  }
}
