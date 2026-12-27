import { HistoryExistsError, NotFoundError } from "@/domain/errors/DomainError";
import type { AccountRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";

export interface DeleteAccountRepositories {
  readonly accounts: Pick<
    AccountRepository,
    "findById" | "hasHistory" | "delete"
  >;
}

export class DeleteAccountUseCase {
  private readonly unitOfWork: UnitOfWork<DeleteAccountRepositories>;

  constructor(unitOfWork: UnitOfWork<DeleteAccountRepositories>) {
    this.unitOfWork = unitOfWork;
  }

  async execute(userId: string, accountId: string): Promise<void> {
    await this.unitOfWork.run(async (repos) => {
      const existing = await repos.accounts.findById(userId, accountId);

      if (existing === null) {
        throw new NotFoundError("Cuenta no encontrada.", { accountId });
      }

      const hasHistory = await repos.accounts.hasHistory(userId, accountId);

      if (hasHistory) {
        throw new HistoryExistsError(
          "No se puede eliminar una cuenta con historial. Lleva su saldo a 0,00 € y archívala.",
          { accountId },
        );
      }

      await repos.accounts.delete(userId, accountId);
    });
  }
}
