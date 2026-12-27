import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  UpsertMonthlyFlowInputSchema,
  type RetroactiveWarningDto,
  type UpsertMonthlyFlowInput,
  type UpsertMonthlyFlowResponseDto,
} from "@/shared/contracts/monthly-flows.contract";
import { formatYearMonthLong } from "@/shared/formatters/date";

export interface UpsertMonthlyFlowRepositories {
  readonly accounts: Pick<AccountRepository, "findById">;
  readonly monthlyFlows: Pick<
    MonthlyFlowRepository,
    | "findByAccountAndMonth"
    | "findByAccountUpToMonth"
    | "findLaterAdjustedMonths"
    | "upsert"
  >;
  readonly transactions: Pick<
    CapitalTransactionRepository,
    "findByAccountUpToMonth"
  >;
}

export class UpsertMonthlyFlowUseCase {
  private readonly unitOfWork: UnitOfWork<UpsertMonthlyFlowRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpsertMonthlyFlowRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    accountId: string,
    yearMonth: string,
    input: UpsertMonthlyFlowInput,
  ): Promise<UpsertMonthlyFlowResponseDto> {
    const targetMonth = YearMonth.parse(yearMonth);
    const targetMonthStr = targetMonth.toString();
    const parsed = UpsertMonthlyFlowInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const account = await repos.accounts.findById(userId, accountId);
      if (account === null) {
        throw new NotFoundError("Cuenta no encontrada.", { accountId });
      }
      if (account.archivedAt !== null) {
        throw new ConflictError(
          "La cuenta está archivada; debe reactivarse antes de registrar o editar flujos mensuales.",
          { accountId: account.id, archivedAt: account.archivedAt },
        );
      }

      const startMonth = YearMonth.parse(account.startMonth);
      if (targetMonth.isBefore(startMonth)) {
        throw new ValidationError(
          "No se puede registrar un flujo mensual anterior al mes de inicio de la cuenta.",
          {
            accountId,
            yearMonth: targetMonthStr,
            startMonth: account.startMonth,
          },
        );
      }

      const existing = await repos.monthlyFlows.findByAccountAndMonth(
        userId,
        accountId,
        targetMonthStr,
      );

      const flow = createMonthlyFlow({
        id: existing?.id ?? crypto.randomUUID(),
        userId,
        accountId,
        yearMonth: targetMonthStr,
        incomeCents: parsed.incomeCents,
        expenseCents: parsed.expenseCents,
        adjustmentCents: parsed.adjustmentCents,
        isClosed: existing?.isClosed ?? false,
        nowIso,
      });

      await repos.monthlyFlows.upsert(userId, flow);

      const [laterAdjustedMonths, flowsUpToMonth, transactionsUpToMonth] =
        await Promise.all([
          repos.monthlyFlows.findLaterAdjustedMonths(
            userId,
            accountId,
            targetMonthStr,
          ),
          repos.monthlyFlows.findByAccountUpToMonth(
            userId,
            accountId,
            targetMonthStr,
          ),
          repos.transactions.findByAccountUpToMonth(
            userId,
            accountId,
            targetMonthStr,
          ),
        ]);

      const warnings: RetroactiveWarningDto[] = laterAdjustedMonths.map(
        (affectedMonth) => ({
          code: "LATER_ADJUSTMENTS_AFFECTED",
          yearMonth: affectedMonth,
          message: `El mes ${formatYearMonthLong(affectedMonth)} tiene un ajuste de cuadre previo que podría quedar desfasado por el arrastre del saldo.`,
        }),
      );

      const row = BalanceCalculator.calculateAccountMonth(
        account,
        flowsUpToMonth,
        transactionsUpToMonth,
        targetMonth,
      );

      return { row, warnings };
    });
  }
}
