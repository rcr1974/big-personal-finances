import { describe, expect, it } from "vitest";
import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import {
  createMonthlyFlow,
  type MonthlyFlow,
} from "@/domain/entities/MonthlyFlow";
import { ValidationError } from "@/domain/errors/DomainError";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";

const USER_ID = "user-1";
const ACC_MAIN_ID = "11111111-1111-4111-8111-111111111111";
const ACC_SAVINGS_ID = "22222222-2222-4222-8222-222222222222";
const ACC_ARCHIVED_ID = "33333333-3333-4333-8333-333333333333";
const ACC_LATE_ID = "44444444-4444-4444-8444-444444444444";
const VEH_A_ID = "55555555-5555-4555-8555-555555555555";
const VEH_B_ID = "66666666-6666-4666-8666-666666666666";

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: ACC_MAIN_ID,
    userId: USER_ID,
    name: "Cuenta Nómina",
    institution: "BBVA",
    type: "checking",
    initialBalanceCents: 100_000,
    startMonth: "2026-09",
    bucketKey: null,
    kidRiskLevel: null,
    archivedAt: null,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeFlow(overrides: Partial<MonthlyFlow> = {}): MonthlyFlow {
  return {
    id: "flow-1",
    userId: USER_ID,
    accountId: ACC_MAIN_ID,
    yearMonth: "2026-09",
    incomeCents: 0,
    expenseCents: 0,
    adjustmentCents: 0,
    isClosed: false,
    updatedAt: "2026-09-30T00:00:00.000Z",
    ...overrides,
  };
}

function makeTx(
  overrides: Partial<CapitalTransaction> = {},
): CapitalTransaction {
  return {
    id: "tx-1",
    userId: USER_ID,
    date: "2026-09-15",
    yearMonth: "2026-09",
    type: "transfer",
    sourceAccountId: ACC_MAIN_ID,
    targetAccountId: ACC_SAVINGS_ID,
    sourceVehicleId: null,
    targetVehicleId: null,
    amountCents: 10_000,
    isFullLiquidation: false,
    notes: null,
    createdAt: "2026-09-15T10:00:00.000Z",
    ...overrides,
  };
}

describe("createMonthlyFlow (invariantes de entidad)", () => {
  it("crea una entidad válida y permite adjustmentCents negativo", () => {
    const flow = createMonthlyFlow({
      id: "flow-valid",
      userId: USER_ID,
      accountId: ACC_MAIN_ID,
      yearMonth: "2026-11",
      incomeCents: 250_000,
      expenseCents: 120_000,
      adjustmentCents: -1_250,
      isClosed: true,
      nowIso: "2026-11-30T10:00:00.000Z",
    });

    expect(flow).toEqual({
      id: "flow-valid",
      userId: USER_ID,
      accountId: ACC_MAIN_ID,
      yearMonth: "2026-11",
      incomeCents: 250_000,
      expenseCents: 120_000,
      adjustmentCents: -1_250,
      isClosed: true,
      updatedAt: "2026-11-30T10:00:00.000Z",
    });
  });

  it("rechaza ingresos o gastos negativos, decimales o yearMonth inválido", () => {
    expect(() =>
      createMonthlyFlow({
        id: "f1",
        userId: USER_ID,
        accountId: ACC_MAIN_ID,
        yearMonth: "2026-11",
        incomeCents: -1,
        expenseCents: 0,
        adjustmentCents: 0,
        nowIso: "2026-11-30T10:00:00.000Z",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMonthlyFlow({
        id: "f2",
        userId: USER_ID,
        accountId: ACC_MAIN_ID,
        yearMonth: "2026-11",
        incomeCents: 0,
        expenseCents: -50,
        adjustmentCents: 0,
        nowIso: "2026-11-30T10:00:00.000Z",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMonthlyFlow({
        id: "f3",
        userId: USER_ID,
        accountId: ACC_MAIN_ID,
        yearMonth: "2026-11",
        incomeCents: 100.5,
        expenseCents: 0,
        adjustmentCents: 0,
        nowIso: "2026-11-30T10:00:00.000Z",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMonthlyFlow({
        id: "f4",
        userId: USER_ID,
        accountId: ACC_MAIN_ID,
        yearMonth: "2026-13",
        incomeCents: 0,
        expenseCents: 0,
        adjustmentCents: 0,
        nowIso: "2026-11-30T10:00:00.000Z",
      }),
    ).toThrow(ValidationError);
  });
});

describe("BalanceCalculator", () => {
  describe("calculateAccountMonth — cascada de 3 meses exacta al céntimo", () => {
    it("calcula cascada 2026-09 -> 2026-10 -> 2026-11 con ingresos, gastos, transferencias, compra, venta, switch y ajuste negativo", () => {
      const mainAccount = makeAccount({
        id: ACC_MAIN_ID,
        initialBalanceCents: 100_000, // 1.000,00 €
        startMonth: "2026-09",
      });

      const flows: MonthlyFlow[] = [
        // 2026-09: +2500.00 - 1200.00 + 0 = +1300.00
        makeFlow({
          id: "f-sep",
          accountId: ACC_MAIN_ID,
          yearMonth: "2026-09",
          incomeCents: 250_000,
          expenseCents: 120_000,
          adjustmentCents: 0,
          isClosed: true,
        }),
        // 2026-10: +2600.00 - 1500.00 - 14.50 (ajuste negativo)
        makeFlow({
          id: "f-oct",
          accountId: ACC_MAIN_ID,
          yearMonth: "2026-10",
          incomeCents: 260_000,
          expenseCents: 150_000,
          adjustmentCents: -1_450,
          isClosed: true,
        }),
        // 2026-11: +2550.00 - 1100.33 + 5.17
        makeFlow({
          id: "f-nov",
          accountId: ACC_MAIN_ID,
          yearMonth: "2026-11",
          incomeCents: 255_000,
          expenseCents: 110_033,
          adjustmentCents: 517,
          isClosed: false,
        }),
        // Flujo de otra cuenta (debe ignorarse)
        makeFlow({
          id: "f-other",
          accountId: ACC_SAVINGS_ID,
          yearMonth: "2026-09",
          incomeCents: 999_999,
          expenseCents: 0,
          adjustmentCents: 0,
        }),
        // Flujo futuro de la misma cuenta (debe ignorarse al calcular 2026-11)
        makeFlow({
          id: "f-dec",
          accountId: ACC_MAIN_ID,
          yearMonth: "2026-12",
          incomeCents: 500_000,
          expenseCents: 0,
          adjustmentCents: 0,
        }),
      ];

      const transactions: CapitalTransaction[] = [
        // 2026-09: Transferencia saliente -300.00 €, transferencia entrante +50.25 € -> neto -249.75 € (-24_975)
        makeTx({
          id: "tx-sep-out",
          date: "2026-09-10",
          yearMonth: "2026-09",
          type: "transfer",
          sourceAccountId: ACC_MAIN_ID,
          targetAccountId: ACC_SAVINGS_ID,
          amountCents: 30_000,
        }),
        makeTx({
          id: "tx-sep-in",
          date: "2026-09-20",
          yearMonth: "2026-09",
          type: "transfer",
          sourceAccountId: ACC_SAVINGS_ID,
          targetAccountId: ACC_MAIN_ID,
          amountCents: 5_025,
        }),
        // 2026-10: Compra a vehículo -500.00 € (-50_000) + switch entre vehículos (0 efecto)
        makeTx({
          id: "tx-oct-buy",
          date: "2026-10-05",
          yearMonth: "2026-10",
          type: "buy",
          sourceAccountId: ACC_MAIN_ID,
          targetAccountId: null,
          sourceVehicleId: null,
          targetVehicleId: VEH_A_ID,
          amountCents: 50_000,
        }),
        makeTx({
          id: "tx-oct-switch",
          date: "2026-10-12",
          yearMonth: "2026-10",
          type: "switch",
          sourceAccountId: null,
          targetAccountId: null,
          sourceVehicleId: VEH_A_ID,
          targetVehicleId: VEH_B_ID,
          amountCents: 20_000,
        }),
        // 2026-11: Venta de vehículo hacia cuenta +750.16 € (+75_016)
        makeTx({
          id: "tx-nov-sell",
          date: "2026-11-08",
          yearMonth: "2026-11",
          type: "sell",
          sourceAccountId: null,
          targetAccountId: ACC_MAIN_ID,
          sourceVehicleId: VEH_B_ID,
          targetVehicleId: null,
          amountCents: 75_016,
        }),
      ];

      // 2026-09: 100_000 + 250_000 - 120_000 - 24_975 + 0 = 205_025
      const sep = BalanceCalculator.calculateAccountMonth(
        mainAccount,
        flows,
        transactions,
        YearMonth.parse("2026-09"),
      );
      expect(sep.openingBalanceCents).toBe(100_000);
      expect(sep.incomeCents).toBe(250_000);
      expect(sep.expenseCents).toBe(120_000);
      expect(sep.netCapitalMovementsCents).toBe(-24_975);
      expect(sep.adjustmentCents).toBe(0);
      expect(sep.closingBalanceCents).toBe(205_025);
      expect(sep.isClosed).toBe(true);

      // 2026-10: 205_025 + 260_000 - 150_000 - 50_000 - 1_450 = 263_575
      const oct = BalanceCalculator.calculateAccountMonth(
        mainAccount,
        flows,
        transactions,
        YearMonth.parse("2026-10"),
      );
      expect(oct.openingBalanceCents).toBe(205_025);
      expect(oct.netCapitalMovementsCents).toBe(-50_000);
      expect(oct.adjustmentCents).toBe(-1_450);
      expect(oct.closingBalanceCents).toBe(263_575);
      expect(oct.isClosed).toBe(true);

      // 2026-11: 263_575 + 255_000 - 110_033 + 75_016 + 517 = 484_075
      const nov = BalanceCalculator.calculateAccountMonth(
        mainAccount,
        flows,
        transactions,
        YearMonth.parse("2026-11"),
      );
      expect(nov.openingBalanceCents).toBe(263_575);
      expect(nov.incomeCents).toBe(255_000);
      expect(nov.expenseCents).toBe(110_033);
      expect(nov.netCapitalMovementsCents).toBe(75_016);
      expect(nov.adjustmentCents).toBe(517);
      expect(nov.closingBalanceCents).toBe(484_075);
      expect(nov.isClosed).toBe(false);
    });

    it("arrastra saldo sin cambios en meses intermedios sin registros y soporta saldos negativos", () => {
      const account = makeAccount({
        initialBalanceCents: 10_000,
        startMonth: "2026-08",
      });
      const flows: MonthlyFlow[] = [
        makeFlow({
          id: "f-aug",
          yearMonth: "2026-08",
          incomeCents: 0,
          expenseCents: 25_000, // closing = -15_000
          adjustmentCents: 0,
        }),
      ];

      // 2026-09 sin flujo -> arrastra -15_000
      // 2026-10 sin flujo -> arrastra -15_000
      const oct = BalanceCalculator.calculateAccountMonth(
        account,
        flows,
        [],
        YearMonth.parse("2026-10"),
      );
      expect(oct.openingBalanceCents).toBe(-15_000);
      expect(oct.closingBalanceCents).toBe(-15_000);
      expect(oct.isClosed).toBe(false);
    });

    it("lanza ValidationError si targetMonth es anterior a account.startMonth", () => {
      const account = makeAccount({ startMonth: "2026-11" });
      expect(() =>
        BalanceCalculator.calculateAccountMonth(
          account,
          [],
          [],
          YearMonth.parse("2026-10"),
        ),
      ).toThrow(ValidationError);
    });
  });

  describe("calculateAllAccountsForMonth — visibilidad, totales e isMonthClosed", () => {
    it("aplica reglas de visibilidad: oculta cuentas con startMonth posterior y gestiona archivadas según mes y actividad", () => {
      const activeAcc = makeAccount({
        id: ACC_MAIN_ID,
        name: "Activa",
        startMonth: "2026-09",
        initialBalanceCents: 50_000,
        archivedAt: null,
      });
      const archivedOctAcc = makeAccount({
        id: ACC_ARCHIVED_ID,
        name: "Archivada Octubre",
        startMonth: "2026-09",
        initialBalanceCents: 0,
        archivedAt: "2026-10-18T12:00:00.000Z",
      });
      const lateStartAcc = makeAccount({
        id: ACC_LATE_ID,
        name: "Alta Noviembre",
        startMonth: "2026-11",
        initialBalanceCents: 20_000,
        archivedAt: null,
      });

      const accounts = [activeAcc, archivedOctAcc, lateStartAcc];

      // En 2026-10: activeAcc visible, archivedOctAcc visible (archivada en 2026-10 >= 2026-10), lateStartAcc oculta
      const octResult = BalanceCalculator.calculateAllAccountsForMonth(
        accounts,
        [],
        [],
        YearMonth.parse("2026-10"),
      );
      expect(octResult.rows.map((r) => r.accountId)).toEqual([
        ACC_MAIN_ID,
        ACC_ARCHIVED_ID,
      ]);
      expect(octResult.rows[1]?.isArchived).toBe(true);
      expect(octResult.rows[1]?.closingBalanceCents).toBe(0);

      // En 2026-11: activeAcc visible, archivedOctAcc oculta (archivada en 2026-10 < 2026-11 y sin actividad), lateStartAcc visible
      const novResult = BalanceCalculator.calculateAllAccountsForMonth(
        accounts,
        [],
        [],
        YearMonth.parse("2026-11"),
      );
      expect(novResult.rows.map((r) => r.accountId)).toEqual([
        ACC_MAIN_ID,
        ACC_LATE_ID,
      ]);

      // Si archivedOctAcc tiene un flujo o transacción en 2026-11, vuelve a aparecer en 2026-11
      const novWithActivity = BalanceCalculator.calculateAllAccountsForMonth(
        accounts,
        [
          makeFlow({
            id: "f-arch-nov",
            accountId: ACC_ARCHIVED_ID,
            yearMonth: "2026-11",
            incomeCents: 1_000,
            expenseCents: 1_000,
          }),
        ],
        [],
        YearMonth.parse("2026-11"),
      );
      expect(novWithActivity.rows.map((r) => r.accountId)).toEqual([
        ACC_MAIN_ID,
        ACC_ARCHIVED_ID,
        ACC_LATE_ID,
      ]);
    });

    it("consolida totales al céntimo, anula transferencias internas en total neto y calcula savingsRateRatio e isMonthClosed", () => {
      const acc1 = makeAccount({
        id: ACC_MAIN_ID,
        initialBalanceCents: 100_000,
        startMonth: "2026-10",
      });
      const acc2 = makeAccount({
        id: ACC_SAVINGS_ID,
        name: "Ahorro",
        type: "savings",
        initialBalanceCents: 50_000,
        startMonth: "2026-10",
      });

      const flows: MonthlyFlow[] = [
        makeFlow({
          id: "f1",
          accountId: ACC_MAIN_ID,
          yearMonth: "2026-10",
          incomeCents: 200_000,
          expenseCents: 120_000,
          adjustmentCents: -500,
          isClosed: true,
        }),
        makeFlow({
          id: "f2",
          accountId: ACC_SAVINGS_ID,
          yearMonth: "2026-10",
          incomeCents: 0,
          expenseCents: 0,
          adjustmentCents: 200,
          isClosed: false,
        }),
      ];

      const txs: CapitalTransaction[] = [
        makeTx({
          id: "tx-internal",
          date: "2026-10-15",
          yearMonth: "2026-10",
          type: "transfer",
          sourceAccountId: ACC_MAIN_ID,
          targetAccountId: ACC_SAVINGS_ID,
          amountCents: 40_000,
        }),
      ];

      const partialClosed = BalanceCalculator.calculateAllAccountsForMonth(
        [acc1, acc2],
        flows,
        txs,
        YearMonth.parse("2026-10"),
      );

      expect(partialClosed.isMonthClosed).toBe(false);
      expect(partialClosed.totals).toEqual({
        openingBalanceCents: 150_000,
        incomeCents: 200_000,
        expenseCents: 120_000,
        netCapitalMovementsCents: 0, // -40_000 + 40_000
        adjustmentCents: -300, // -500 + 200
        closingBalanceCents: 229_700, // 150_000 + 200_000 - 120_000 + 0 - 300
        netSavingsCents: 80_000, // 200_000 - 120_000 (excluye ajuste y transferencia)
        savingsRateRatio: 0.4,
      });

      // Si ambas están cerradas -> isMonthClosed = true
      const allClosed = BalanceCalculator.calculateAllAccountsForMonth(
        [acc1, acc2],
        flows.map((f) => ({ ...f, isClosed: true })),
        txs,
        YearMonth.parse("2026-10"),
      );
      expect(allClosed.isMonthClosed).toBe(true);

      // Sin cuentas visibles -> totales a cero, savingsRateRatio = null, isMonthClosed = false
      const empty = BalanceCalculator.calculateAllAccountsForMonth(
        [acc1],
        [],
        [],
        YearMonth.parse("2026-09"),
      );
      expect(empty.rows).toEqual([]);
      expect(empty.totals.savingsRateRatio).toBeNull();
      expect(empty.isMonthClosed).toBe(false);
    });
  });

  describe("calculateMonthlyHistory — serie histórica Gráfica 2", () => {
    it("devuelve [] si no hay flujos o si asOfMonth es anterior al primer mes con datos", () => {
      expect(
        BalanceCalculator.calculateMonthlyHistory(
          [],
          "1y",
          YearMonth.parse("2026-11"),
        ),
      ).toEqual([]);

      const flows = [
        makeFlow({
          id: "f1",
          yearMonth: "2026-10",
          incomeCents: 100_000,
          expenseCents: 50_000,
        }),
      ];

      expect(
        BalanceCalculator.calculateMonthlyHistory(
          flows,
          "all",
          YearMonth.parse("2026-09"),
        ),
      ).toEqual([]);
    });

    it("no rellena ceros previos al primer mes con datos, agrega múltiples cuentas, gestiona huecos y devuelve savingsRateRatio null cuando incomeCents === 0", () => {
      const flows: MonthlyFlow[] = [
        makeFlow({
          id: "f-sep-1",
          accountId: ACC_MAIN_ID,
          yearMonth: "2026-09",
          incomeCents: 200_000,
          expenseCents: 100_000,
          adjustmentCents: 5_000, // ignorado en ahorro operativo
          isClosed: true,
        }),
        makeFlow({
          id: "f-sep-2",
          accountId: ACC_SAVINGS_ID,
          yearMonth: "2026-09",
          incomeCents: 50_000,
          expenseCents: 0,
          adjustmentCents: -2_000,
          isClosed: true,
        }),
        // 2026-10 es un hueco sin filas -> 0/0/0/null/false
        makeFlow({
          id: "f-nov-1",
          accountId: ACC_MAIN_ID,
          yearMonth: "2026-11",
          incomeCents: 0,
          expenseCents: 40_000,
          isClosed: true,
        }),
        makeFlow({
          id: "f-nov-2",
          accountId: ACC_SAVINGS_ID,
          yearMonth: "2026-11",
          incomeCents: 0,
          expenseCents: 10_000,
          isClosed: false,
        }),
      ];

      // Rango 1y solo tiene 3 meses desde el primer dato (2026-09..2026-11), sin ceros anteriores
      const points = BalanceCalculator.calculateMonthlyHistory(
        flows,
        "1y",
        YearMonth.parse("2026-11"),
      );

      expect(points).toEqual([
        {
          yearMonth: "2026-09",
          incomeCents: 250_000,
          expenseCents: 100_000,
          netSavingsCents: 150_000,
          savingsRateRatio: 0.6,
          isClosed: true,
        },
        {
          yearMonth: "2026-10",
          incomeCents: 0,
          expenseCents: 0,
          netSavingsCents: 0,
          savingsRateRatio: null,
          isClosed: false,
        },
        {
          yearMonth: "2026-11",
          incomeCents: 0,
          expenseCents: 50_000,
          netSavingsCents: -50_000,
          savingsRateRatio: null,
          isClosed: false,
        },
      ]);
    });

    it("recorta correctamente rangos 6m, 1y y all cruzando cambio de año e ignora meses posteriores a asOfMonth", () => {
      const allMonths = YearMonth.parse("2025-07").rangeTo(
        YearMonth.parse("2026-12"),
      ); // 18 meses
      const flows: MonthlyFlow[] = allMonths.map((ym, idx) =>
        makeFlow({
          id: `f-${idx}`,
          yearMonth: ym.toString(),
          incomeCents: 100_000 + idx * 1_000,
          expenseCents: 50_000,
          isClosed: true,
        }),
      );

      const asOf = YearMonth.parse("2026-11");

      const sixMonths = BalanceCalculator.calculateMonthlyHistory(
        flows,
        "6m",
        asOf,
      );
      expect(sixMonths.map((p) => p.yearMonth)).toEqual([
        "2026-06",
        "2026-07",
        "2026-08",
        "2026-09",
        "2026-10",
        "2026-11",
      ]);

      const oneYear = BalanceCalculator.calculateMonthlyHistory(
        flows,
        "1y",
        asOf,
      );
      expect(oneYear).toHaveLength(12);
      expect(oneYear[0]?.yearMonth).toBe("2025-12");
      expect(oneYear[11]?.yearMonth).toBe("2026-11");

      const all = BalanceCalculator.calculateMonthlyHistory(flows, "all", asOf);
      expect(all).toHaveLength(17); // 2025-07 .. 2026-11 (excluye 2026-12 > asOf)
      expect(all[0]?.yearMonth).toBe("2025-07");
      expect(all[16]?.yearMonth).toBe("2026-11");
    });
  });
});
