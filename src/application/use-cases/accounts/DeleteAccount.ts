import { HistoryExistsError, NotFoundError } from "@/domain/errors/DomainError";
import type { AccountRepository } from "@/domain/ports/repositories";

export class DeleteAccountUseCase {
  private readonly accountRepository: AccountRepository;

  constructor(accountRepository: AccountRepository) {
    this.accountRepository = accountRepository;
  }

  async execute(userId: string, accountId: string): Promise<void> {
    const existing = await this.accountRepository.findById(userId, accountId);

    if (existing === null) {
      throw new NotFoundError("Cuenta no encontrada.", { accountId });
    }

    const hasHistory = await this.accountRepository.hasHistory(
      userId,
      accountId,
    );

    if (hasHistory) {
      throw new HistoryExistsError(
        "No se puede eliminar una cuenta con historial. Lleva su saldo a 0,00 € y archívala.",
        { accountId },
      );
    }

    await this.accountRepository.delete(userId, accountId);
  }
}
