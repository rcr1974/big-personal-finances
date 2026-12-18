import { updateCapitalTransaction } from "@/domain/entities/CapitalTransaction";
import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import {
  UpdateTransactionInputSchema,
  type TransactionDto,
  type UpdateTransactionInput,
} from "@/shared/contracts/transactions.contract";
import { toTransactionDto } from "@/application/use-cases/transactions/transaction-dto.mapper";

export class UpdateTransactionUseCase {
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findById" | "update"
  >;
  private readonly accountRepository: Pick<AccountRepository, "findById">;
  private readonly vehicleRepository: Pick<VehicleRepository, "findById">;

  constructor(
    transactionRepository: Pick<
      CapitalTransactionRepository,
      "findById" | "update"
    >,
    accountRepository: Pick<AccountRepository, "findById">,
    vehicleRepository: Pick<VehicleRepository, "findById">,
  ) {
    this.transactionRepository = transactionRepository;
    this.accountRepository = accountRepository;
    this.vehicleRepository = vehicleRepository;
  }

  async execute(
    userId: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ): Promise<TransactionDto> {
    const parsed = UpdateTransactionInputSchema.parse(input);
    const existing = await this.transactionRepository.findById(
      userId,
      transactionId,
    );

    if (existing === null) {
      throw new NotFoundError("Transacción no encontrada.", { transactionId });
    }

    const updated = updateCapitalTransaction(existing, parsed);

    let sourceAccountName: string | null = null;
    if (updated.sourceAccountId !== null) {
      const account = await this.accountRepository.findById(
        userId,
        updated.sourceAccountId,
      );
      if (account === null) {
        throw new NotFoundError("Cuenta origen no encontrada.", {
          accountId: updated.sourceAccountId,
        });
      }
      sourceAccountName = account.name;
    }

    let targetAccountName: string | null = null;
    if (updated.targetAccountId !== null) {
      const account = await this.accountRepository.findById(
        userId,
        updated.targetAccountId,
      );
      if (account === null) {
        throw new NotFoundError("Cuenta destino no encontrada.", {
          accountId: updated.targetAccountId,
        });
      }
      targetAccountName = account.name;
    }

    let sourceVehicleName: string | null = null;
    if (updated.sourceVehicleId !== null) {
      const vehicle = await this.vehicleRepository.findById(
        userId,
        updated.sourceVehicleId,
      );
      if (vehicle === null) {
        throw new NotFoundError("Vehículo origen no encontrado.", {
          vehicleId: updated.sourceVehicleId,
        });
      }
      sourceVehicleName = vehicle.name;
    }

    let targetVehicleName: string | null = null;
    if (updated.targetVehicleId !== null) {
      const vehicle = await this.vehicleRepository.findById(
        userId,
        updated.targetVehicleId,
      );
      if (vehicle === null) {
        throw new NotFoundError("Vehículo destino no encontrado.", {
          vehicleId: updated.targetVehicleId,
        });
      }
      targetVehicleName = vehicle.name;
    }

    await this.transactionRepository.update(userId, updated);

    return toTransactionDto(updated, {
      sourceAccountName,
      targetAccountName,
      sourceVehicleName,
      targetVehicleName,
    });
  }
}
