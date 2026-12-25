import type { YearMonthString } from "@/shared/contracts/common.contract";
import type { Account, MonthlyFlow } from "@/domain/entities";

export interface AccountRepository {
  findAll(
    userId: string,
    options?: { includeArchived?: boolean },
  ): Promise<Account[]>;
  findById(userId: string, id: string): Promise<Account | null>;
  save(userId: string, account: Account): Promise<void>;
  update(userId: string, account: Account): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  hasHistory(userId: string, id: string): Promise<boolean>;
  getHistoryAccountIds(userId: string): Promise<Set<string>>;
  getCurrentBalanceCents(userId: string, id: string): Promise<number>;
  getCurrentBalancesByAccount(userId: string): Promise<Map<string, number>>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly Account[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface MonthlyFlowRepository {
  findAll(userId: string): Promise<MonthlyFlow[]>;
  findUpToMonth(userId: string, yearMonth: string): Promise<MonthlyFlow[]>;
  findByMonth(userId: string, yearMonth: string): Promise<MonthlyFlow[]>;
  findByAccount(userId: string, accountId: string): Promise<MonthlyFlow[]>;
  findByAccountAndMonth(
    userId: string,
    accountId: string,
    yearMonth: string,
  ): Promise<MonthlyFlow | null>;
  findByAccountUpToMonth(
    userId: string,
    accountId: string,
    yearMonth: string,
  ): Promise<MonthlyFlow[]>;
  findLaterAdjustedMonths(
    userId: string,
    accountId: string,
    afterYearMonth: string,
  ): Promise<YearMonthString[]>;
  upsert(userId: string, flow: MonthlyFlow): Promise<void>;
  deleteByAccount(userId: string, accountId: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly MonthlyFlow[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
