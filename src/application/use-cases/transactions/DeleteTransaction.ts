import { NotFoundError } from "@/domain/errors/DomainError";
import type { CapitalTransactionRepository } from "@/domain/ports/repositories";

export class DeleteTransactionUseCase {
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findById" | "delete"
  >;

  constructor(
    transactionRepository: Pick<
      CapitalTransactionRepository,
      "findById" | "delete"
    >,
  ) {
    this.transactionRepository = transactionRepository;
  }

  async execute(userId: string, transactionId: string): Promise<void> {
    const existing = await this.transactionRepository.findById(
      userId,
      transactionId,
    );

    if (existing === null) {
      throw new NotFoundError("Transacción no encontrada.", { transactionId });
    }

    await this.transactionRepository.delete(userId, transactionId);
  }
}
