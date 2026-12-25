import { toTransactionDto } from "@/application/use-cases/transactions/transaction-dto.mapper";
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

export interface RecordTransactionRepositories {
  readonly accounts: Pick<AccountRepository, "findById">;
  readonly vehicles: Pick<VehicleRepository, "findById" | "update">;
  readonly transactions: Pick<CapitalTransactionRepository, "save" | "findById">;
  readonly valuations: Pick<ValuationRepository, "upsert">;
}

async function resolveActiveAccountName(
  accountRepo: RecordTransactionRepositories["accounts"],
  userId: string,
  accountId: string | null,
  roleLabel: "origen" | "destino",
): Promise<string | null> {
  if (accountId === null) {
    return null;
  }
  const account = await accountRepo.findById(userId, accountId);
  if (account === null) {
    throw new NotFoundError(`Cuenta ${roleLabel} no encontrada.`, {
      accountId,
    });
  }
  if (account.archivedAt !== null) {
    throw new ConflictError(
      `La cuenta ${roleLabel} está archivada; debe reactivarse antes de registrar un movimiento.`,
      { accountId: account.id },
    );
  }
  return account.name;
}

async function resolveActiveVehicle(
  vehicleRepo: RecordTransactionRepositories["vehicles"],
  userId: string,
  vehicleId: string | null,
  roleLabel: "origen" | "destino",
): Promise<Vehicle | null> {
  if (vehicleId === null) {
    return null;
  }
  const vehicle = await vehicleRepo.findById(userId, vehicleId);
  if (vehicle === null) {
    throw new NotFoundError(`Vehículo ${roleLabel} no encontrado.`, {
      vehicleId,
    });
  }
  if (vehicle.archivedAt !== null) {
    throw new ConflictError(
      `El vehículo ${roleLabel} está archivado; debe reactivarse antes de registrar un movimiento.`,
      { vehicleId: vehicle.id },
    );
  }
  return vehicle;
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
      const sourceAccountName = await resolveActiveAccountName(
        repos.accounts,
        userId,
        transaction.sourceAccountId,
        "origen",
      );
      const targetAccountName = await resolveActiveAccountName(
        repos.accounts,
        userId,
        transaction.targetAccountId,
        "destino",
      );
      const sourceVehicle = await resolveActiveVehicle(
        repos.vehicles,
        userId,
        transaction.sourceVehicleId,
        "origen",
      );
      const targetVehicle = await resolveActiveVehicle(
        repos.vehicles,
        userId,
        transaction.targetVehicleId,
        "destino",
      );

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
        targetVehicleName: targetVehicle?.name ?? null,
      });
    });
  }
}
