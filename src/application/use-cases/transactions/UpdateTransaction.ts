import {
  toTransactionDto,
  type TransactionParticipantNames,
} from "@/application/use-cases/transactions/transaction-dto.mapper";
import {
  updateCapitalTransaction,
  type CapitalTransaction,
} from "@/domain/entities/CapitalTransaction";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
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

export interface UpdateTransactionRepositories {
  readonly transactions: Pick<
    CapitalTransactionRepository,
    "findById" | "update"
  >;
  readonly accounts: Pick<AccountRepository, "findById">;
  readonly vehicles: Pick<VehicleRepository, "findById">;
}

async function assertExistingAccountsNotArchived(
  repos: UpdateTransactionRepositories,
  userId: string,
  existing: CapitalTransaction,
): Promise<void> {
  const accountIds = [existing.sourceAccountId, existing.targetAccountId];
  for (const accountId of accountIds) {
    if (accountId === null) {
      continue;
    }
    const account = await repos.accounts.findById(userId, accountId);
    if (account !== null && account.archivedAt !== null) {
      throw new ConflictError(
        "No se puede editar un movimiento vinculado a una cuenta archivada. Reactívala primero.",
        { accountId: account.id },
      );
    }
  }
}

async function resolveAccountName(params: {
  readonly repos: UpdateTransactionRepositories;
  readonly userId: string;
  readonly accountId: string | null;
  readonly transactionYearMonth: string;
  readonly roleLabel: "origen" | "destino";
}): Promise<string | null> {
  const { repos, userId, accountId, transactionYearMonth, roleLabel } = params;
  if (accountId === null) {
    return null;
  }
  const account = await repos.accounts.findById(userId, accountId);
  if (account === null) {
    throw new NotFoundError(`Cuenta ${roleLabel} no encontrada.`, {
      accountId,
    });
  }
  if (account.archivedAt !== null) {
    throw new ConflictError(
      `La cuenta ${roleLabel} está archivada; debe reactivarse antes de modificar el movimiento.`,
      { accountId: account.id },
    );
  }
  if (transactionYearMonth < account.startMonth) {
    throw new ValidationError(
      `La fecha del movimiento no puede ser anterior al mes de inicio de la cuenta ${roleLabel}.`,
      {
        accountId: account.id,
        yearMonth: transactionYearMonth,
        startMonth: account.startMonth,
      },
    );
  }
  return account.name;
}

async function resolveVehicleName(params: {
  readonly repos: UpdateTransactionRepositories;
  readonly userId: string;
  readonly vehicleId: string | null;
  readonly previousVehicleId: string | null;
  readonly transactionYearMonth: string;
  readonly roleLabel: "origen" | "destino";
}): Promise<string | null> {
  const {
    repos,
    userId,
    vehicleId,
    previousVehicleId,
    transactionYearMonth,
    roleLabel,
  } = params;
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
  if (transactionYearMonth < vehicle.startMonth) {
    throw new ValidationError(
      `La fecha del movimiento no puede ser anterior al mes de inicio del vehículo ${roleLabel}.`,
      {
        vehicleId: vehicle.id,
        yearMonth: transactionYearMonth,
        startMonth: vehicle.startMonth,
      },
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
  const sourceAccountName = await resolveAccountName({
    repos,
    userId,
    accountId: updated.sourceAccountId,
    transactionYearMonth: updated.yearMonth,
    roleLabel: "origen",
  });
  const targetAccountName = await resolveAccountName({
    repos,
    userId,
    accountId: updated.targetAccountId,
    transactionYearMonth: updated.yearMonth,
    roleLabel: "destino",
  });
  const sourceVehicleName = await resolveVehicleName({
    repos,
    userId,
    vehicleId: updated.sourceVehicleId,
    previousVehicleId: existing.sourceVehicleId,
    transactionYearMonth: updated.yearMonth,
    roleLabel: "origen",
  });
  const targetVehicleName = await resolveVehicleName({
    repos,
    userId,
    vehicleId: updated.targetVehicleId,
    previousVehicleId: existing.targetVehicleId,
    transactionYearMonth: updated.yearMonth,
    roleLabel: "destino",
  });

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

      await assertExistingAccountsNotArchived(repos, userId, existing);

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
