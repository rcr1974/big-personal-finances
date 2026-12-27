import { describe, expect, it } from "vitest";
import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";

const USER_ID = "user-1";
const ACC_1_ID = "11111111-1111-4111-8111-111111111111";
const ACC_2_ID = "22222222-2222-4222-8222-222222222222";
const ACC_ARCH_ID = "33333333-3333-4333-8333-333333333333";

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: ACC_1_ID,
    userId: USER_ID,
    name: "Cuenta Principal",
    institution: "BBVA",
    type: "checking",
    initialBalanceCents: 100_000,
    startMonth: "2026-01",
    bucketKey: null,
    kidRiskLevel: null,
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("BalanceCalculator.calculateAllAccountsUpToMonth (cascada O(M))", () => {
  it("produce resultados idénticos mes a mes a calculateAllAccountsForMonth con cuentas activas, tardías y archivadas", () => {
    const accounts: Account[] = [
      makeAccount({
        id: ACC_1_ID,
        name: "Principal",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      }),
      makeAccount({
        id: ACC_2_ID,
        name: "Ahorro tardía",
        type: "savings",
        initialBalanceCents: 50_000,
        startMonth: "2026-03",
      }),
      makeAccount({
        id: ACC_ARCH_ID,
        name: "Archivada en febrero",
        initialBalanceCents: 20_000,
        startMonth: "2026-01",
        archivedAt: "2026-02-15T10:00:00.000Z",
      }),
    ];

    const flows: MonthlyFlow[] = [
      {
        id: "f1",
        userId: USER_ID,
        accountId: ACC_1_ID,
        yearMonth: "2026-01",
        incomeCents: 300_000,
        expenseCents: 150_000,
        adjustmentCents: -500,
        isClosed: true,
        updatedAt: "2026-01-31T00:00:00.000Z",
      },
      {
        id: "f2",
        userId: USER_ID,
        accountId: ACC_ARCH_ID,
        yearMonth: "2026-01",
        incomeCents: 0,
        expenseCents: 20_000,
        adjustmentCents: 0,
        isClosed: true,
        updatedAt: "2026-01-31T00:00:00.000Z",
      },
      {
        id: "f3",
        userId: USER_ID,
        accountId: ACC_1_ID,
        yearMonth: "2026-03",
        incomeCents: 250_000,
        expenseCents: 100_000,
        adjustmentCents: 0,
        isClosed: false,
        updatedAt: "2026-03-15T00:00:00.000Z",
      },
    ];

    const transactions: CapitalTransaction[] = [
      {
        id: "t1",
        userId: USER_ID,
        date: "2026-03-10",
        yearMonth: "2026-03",
        type: "transfer",
        sourceAccountId: ACC_1_ID,
        targetAccountId: ACC_2_ID,
        sourceVehicleId: null,
        targetVehicleId: null,
        amountCents: 40_000,
        isFullLiquidation: false,
        notes: null,
        createdAt: "2026-03-10T00:00:00.000Z",
      },
    ];

    const upTo = YearMonth.of(2026, 4);
    const cascade = BalanceCalculator.calculateAllAccountsUpToMonth(
      accounts,
      flows,
      transactions,
      upTo,
    );

    for (const month of YearMonth.of(2026, 1).rangeTo(upTo)) {
      const expected = BalanceCalculator.calculateAllAccountsForMonth(
        accounts,
        flows,
        transactions,
        month,
      );
      expect(cascade.get(month.toString())).toEqual(expected);
    }
  });

  it("calcula 600 meses (50 años) en una sola pasada en menos de 150ms", () => {
    const accounts: Account[] = Array.from({ length: 5 }, (_, index) =>
      makeAccount({
        id: `11111111-1111-4111-8111-11111111111${index}`,
        name: `Cuenta ${index}`,
        startMonth: "1976-01",
      }),
    );

    const startedAt = performance.now();
    const cascade = BalanceCalculator.calculateAllAccountsUpToMonth(
      accounts,
      [],
      [],
      YearMonth.of(2025, 12),
    );
    const elapsedMs = performance.now() - startedAt;

    expect(cascade.size).toBe(600);
    expect(elapsedMs).toBeLessThan(150);
  });
});
