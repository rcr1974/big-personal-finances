import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { monthlyFlows } from "@/infrastructure/persistence/drizzle/schema";

export type MonthlyFlowRow = typeof monthlyFlows.$inferSelect;
export type NewMonthlyFlowRow = typeof monthlyFlows.$inferInsert;

export function mapRowToMonthlyFlow(row: MonthlyFlowRow): MonthlyFlow {
  return {
    id: row.id,
    userId: row.userId,
    accountId: row.accountId,
    yearMonth: row.yearMonth,
    incomeCents: row.incomeCents,
    expenseCents: row.expenseCents,
    adjustmentCents: row.adjustmentCents,
    isClosed: row.isClosed,
    updatedAt: row.updatedAt,
  };
}

export function mapMonthlyFlowToRow(
  userId: string,
  flow: MonthlyFlow,
): NewMonthlyFlowRow {
  return {
    id: flow.id,
    userId,
    accountId: flow.accountId,
    yearMonth: flow.yearMonth,
    incomeCents: flow.incomeCents,
    expenseCents: flow.expenseCents,
    adjustmentCents: flow.adjustmentCents,
    isClosed: flow.isClosed,
    updatedAt: flow.updatedAt,
  };
}
