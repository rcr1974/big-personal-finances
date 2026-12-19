import { describe, expect, it } from "vitest";
import type { Clock } from "@/domain/ports/Clock";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { BackupFileSchema } from "@/shared/contracts/backup.contract";

function makeClock(iso: string): Clock {
  const date = new Date(iso);
  return {
    now: () => new Date(date.getTime()),
    nowIso: () => date.toISOString(),
    todayIso: () => date.toISOString().slice(0, 10),
    currentYearMonth: () =>
      YearMonth.of(date.getUTCFullYear(), date.getUTCMonth() + 1),
  };
}

describe("DemoDataBuilder (dominio puro)", () => {
  it("genera un escenario determinista de 6 meses coherente con las reglas de Spec 10", () => {
    const clock = makeClock("2026-11-15T10:00:00.000Z");

    const first = DemoDataBuilder.build("user-demo-1", clock);
    const second = DemoDataBuilder.build("user-demo-1", clock);

    expect(first).toEqual(second);

    // Settings por defecto
    expect(first.settings).toEqual({
      userId: "user-demo-1",
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
      lastBackupAt: null,
      updatedAt: "2026-11-15T10:00:00.000Z",
    });

    // 3 cuentas activas (checking, savings, broker_cash)
    expect(first.accounts).toHaveLength(3);
    expect(first.accounts.map((a) => a.type)).toEqual([
      "checking",
      "savings",
      "broker_cash",
    ]);
    expect(first.accounts.every((a) => a.archivedAt === null)).toBe(true);
    expect(first.accounts.every((a) => a.startMonth === "2026-06")).toBe(true);

    // 4 vehículos activos (fund, etf, stock, pension_plan)
    expect(first.vehicles).toHaveLength(4);
    expect(first.vehicles.map((v) => v.type)).toEqual([
      "fund",
      "etf",
      "stock",
      "pension_plan",
    ]);
    expect(first.vehicles.every((v) => v.archivedAt === null)).toBe(true);
    expect(first.vehicles.every((v) => v.startMonth === "2026-06")).toBe(true);

    // 6 meses de monthly_flows (5 cerrados + mes actual abierto) para las 3 cuentas
    expect(first.monthlyFlows).toHaveLength(18);
    const closedFlows = first.monthlyFlows.filter((f) => f.isClosed);
    const openFlows = first.monthlyFlows.filter((f) => !f.isClosed);
    expect(closedFlows).toHaveLength(15);
    expect(openFlows).toHaveLength(3);
    expect(openFlows.every((f) => f.yearMonth === "2026-11")).toBe(true);

    // 6 meses de valuations para los 4 vehículos
    expect(first.valuations).toHaveLength(24);
    const valuationMonths = Array.from(
      new Set(first.valuations.map((v) => v.yearMonth)),
    ).sort();
    expect(valuationMonths).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);

    // Transacciones cubriendo los 4 tipos: transfer, buy, sell, switch
    const txTypes = new Set(first.transactions.map((t) => t.type));
    expect(txTypes).toEqual(new Set(["transfer", "buy", "sell", "switch"]));

    // 3 objetivos cubriendo los 3 tipos para el año actual
    expect(first.goals).toHaveLength(3);
    expect(new Set(first.goals.map((g) => g.type))).toEqual(
      new Set(["annual_savings", "net_worth_target", "spending_cap"]),
    );
    expect(first.goals.every((g) => g.year === 2026)).toBe(true);

    // Integridad referencial y cumplimiento total con BackupFileSchema
    const accountIds = new Set(first.accounts.map((a) => a.id));
    const vehicleIds = new Set(first.vehicles.map((v) => v.id));

    for (const flow of first.monthlyFlows) {
      expect(accountIds.has(flow.accountId)).toBe(true);
    }
    for (const valuation of first.valuations) {
      expect(vehicleIds.has(valuation.vehicleId)).toBe(true);
    }
    for (const tx of first.transactions) {
      if (tx.sourceAccountId !== null) {
        expect(accountIds.has(tx.sourceAccountId)).toBe(true);
      }
      if (tx.targetAccountId !== null) {
        expect(accountIds.has(tx.targetAccountId)).toBe(true);
      }
      if (tx.sourceVehicleId !== null) {
        expect(vehicleIds.has(tx.sourceVehicleId)).toBe(true);
      }
      if (tx.targetVehicleId !== null) {
        expect(vehicleIds.has(tx.targetVehicleId)).toBe(true);
      }
    }

    const asBackup = BackupFileSchema.parse({
      schemaVersion: 1,
      exportedAt: clock.nowIso(),
      appVersion: "1.0.0",
      data: {
        settings: {
          currency: first.settings.currency,
          anomalyThresholdPct: first.settings.anomalyThresholdPct,
          anomalyAlertsEnabled: first.settings.anomalyAlertsEnabled,
        },
        accounts: first.accounts.map(({ userId: _u, ...rest }) => rest),
        monthlyFlows: first.monthlyFlows.map(({ userId: _u, ...rest }) => rest),
        vehicles: first.vehicles.map(({ userId: _u, ...rest }) => rest),
        valuations: first.valuations.map(({ userId: _u, ...rest }) => rest),
        transactions: first.transactions.map(({ userId: _u, ...rest }) => rest),
        goals: first.goals.map(({ userId: _u, ...rest }) => ({
          ...rest,
          scopeIds: [...rest.scopeIds],
        })),
      },
    });
    expect(asBackup.schemaVersion).toBe(1);
  });

  it("genera UUIDs distintos por usuario evitando colisiones de PK y soporta cambio de año (enero/febrero)", () => {
    const clock = makeClock("2026-02-10T09:00:00.000Z");

    const userA = DemoDataBuilder.build("user-a", clock);
    const userB = DemoDataBuilder.build("user-b", clock);

    expect(userA.accounts[0]?.id).not.toBe(userB.accounts[0]?.id);
    expect(userA.vehicles[0]?.id).not.toBe(userB.vehicles[0]?.id);

    // 6 meses hacia atrás desde 2026-02 => 2025-09 .. 2026-02
    expect(userA.accounts[0]?.startMonth).toBe("2025-09");
    expect(
      Array.from(new Set(userA.valuations.map((v) => v.yearMonth))).sort(),
    ).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
});
