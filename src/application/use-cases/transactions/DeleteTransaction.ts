import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type {
  AccountRepository,
  CapitalTransactionRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";

export interface DeleteTransactionRepositories {
  readonly transactions: Pick<
    CapitalTransactionRepository,
    "findById" | "delete"
  >;
  readonly accounts: Pick<AccountRepository, "findById">;
}

export class DeleteTransactionUseCase {
  private readonly unitOfWork: UnitOfWork<DeleteTransactionRepositories>;

  constructor(unitOfWork: UnitOfWork<DeleteTransactionRepositories>) {
    this.unitOfWork = unitOfWork;
  }

  async execute(userId: string, transactionId: string): Promise<void> {
    await this.unitOfWork.run(async (repos) => {
      const existing = await repos.transactions.findById(userId, transactionId);

      if (existing === null) {
        throw new NotFoundError("Transacción no encontrada.", {
          transactionId,
        });
      }

      const accountIds = [existing.sourceAccountId, existing.targetAccountId];
      for (const accountId of accountIds) {
        if (accountId === null) {
          continue;
        }
        const account = await repos.accounts.findById(userId, accountId);
        if (account !== null && account.archivedAt !== null) {
          throw new ConflictError(
            "No se puede eliminar un movimiento vinculado a una cuenta archivada. Reactívala primero.",
            { accountId: account.id },
          );
        }
      }

      await repos.transactions.delete(userId, transactionId);
    });
  }
}
