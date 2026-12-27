import {
  updateCapitalTransaction,
  type CapitalTransaction,
} from "@/domain/entities/CapitalTransaction";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  UpdateTransactionInputSchema,
  type TransactionDto,
  type UpdateTransactionInput,
} from "@/shared/contracts/transactions.contract";
import {
  toTransactionDto,
  type TransactionParticipantNames,
} from "@/application/use-cases/transactions/transaction-dto.mapper";

export interface UpdateTransactionRepositories {
  readonly transactions: Pick<
    CapitalTransactionRepository,
    "findById" | "update"
  >;
  readonly accounts: Pick<AccountRepository, "findById">;
  readonly vehicles: Pick<VehicleRepository, "findById">;
}

async function resolveAccountName(
  repos: UpdateTransactionRepositories,
  userId: string,
  accountId: string | null,
  previousAccountId: string | null,
  roleLabel: "origen" | "destino",
): Promise<string | null> {
  if (accountId === null) {
    return null;
  }
  const account = await repos.accounts.findById(userId, accountId);
  if (account === null) {
    throw new NotFoundError(`Cuenta ${roleLabel} no encontrada.`, {
      accountId,
    });
  }
  if (accountId !== previousAccountId && account.archivedAt !== null) {
    throw new ConflictError(
      `La cuenta ${roleLabel} está archivada; debe reactivarse antes de asignarla a un movimiento.`,
      { accountId: account.id },
    );
  }
  return account.name;
}

async function resolveVehicleName(
  repos: UpdateTransactionRepositories,
  userId: string,
  vehicleId: string | null,
  previousVehicleId: string | null,
  roleLabel: "origen" | "destino",
): Promise<string | null> {
  if (vehicleId === null) {
    return null;
  }
  const vehicle = await repos.vehicles.findById(userId, vehicleId);
  if (vehicle === null) {
    throw new NotFoundError(`Vehículo ${roleLabel} no encontrado.`, {
      vehicleId,
    });
  }
  if (vehicleId !== previousVehicleId && vehicle.archivedAt !== null) {
    throw new ConflictError(
      `El vehículo ${roleLabel} está archivado; debe reactivarse antes de asignarlo a un movimiento.`,
      { vehicleId: vehicle.id },
    );
  }
  return vehicle.name;
}

async function resolveParticipantNames(
  repos: UpdateTransactionRepositories,
  userId: string,
  existing: CapitalTransaction,
  updated: CapitalTransaction,
): Promise<TransactionParticipantNames> {
  const sourceAccountName = await resolveAccountName(
    repos,
    userId,
    updated.sourceAccountId,
    existing.sourceAccountId,
    "origen",
  );
  const targetAccountName = await resolveAccountName(
    repos,
    userId,
    updated.targetAccountId,
    existing.targetAccountId,
    "destino",
  );
  const sourceVehicleName = await resolveVehicleName(
    repos,
    userId,
    updated.sourceVehicleId,
    existing.sourceVehicleId,
    "origen",
  );
  const targetVehicleName = await resolveVehicleName(
    repos,
    userId,
    updated.targetVehicleId,
    existing.targetVehicleId,
    "destino",
  );

  return {
    sourceAccountName,
    targetAccountName,
    sourceVehicleName,
    targetVehicleName,
  };
}

export class UpdateTransactionUseCase {
  private readonly unitOfWork: UnitOfWork<UpdateTransactionRepositories>;

  constructor(unitOfWork: UnitOfWork<UpdateTransactionRepositories>) {
    this.unitOfWork = unitOfWork;
  }

  async execute(
    userId: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ): Promise<TransactionDto> {
    const parsed = UpdateTransactionInputSchema.parse(input);

    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.transactions.findById(userId, transactionId);

      if (existing === null) {
        throw new NotFoundError("Transacción no encontrada.", {
          transactionId,
        });
      }

      const updated = updateCapitalTransaction(existing, parsed);
      const participants = await resolveParticipantNames(
        repos,
        userId,
        existing,
        updated,
      );

      await repos.transactions.update(userId, updated);

      return toTransactionDto(updated, participants);
    });
  }
}
