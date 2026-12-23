import { describe, expect, it } from "vitest";
import type { Clock } from "@/domain/ports/Clock";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  BackupFileSchema,
  BackupFileV2Schema,
} from "@/shared/contracts/backup.contract";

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

describe("DemoDataBuilder (dominio puro — patrimonio + análisis S30)", () => {
  it("genera un escenario determinista de 6 meses patrimoniales + bloque de Análisis (MSCI World 2001-2025 + 3 instrumentos demo)", () => {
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

    // Bloque Análisis (S30): MSCI World + 3 instrumentos demo
    expect(first.analysisInstruments).toHaveLength(4);
    const benchmark = first.analysisInstruments.find((i) => i.isBenchmark);
    const fundInstrument = first.analysisInstruments.find(
      (i) => i.type === "fund",
    );
    const etfInstrument = first.analysisInstruments.find(
      (i) => i.type === "etf",
    );
    const pensionInstrument = first.analysisInstruments.find(
      (i) => i.type === "pension_plan",
    );

    expect(benchmark).toBeDefined();
    expect(benchmark?.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(benchmark?.name).toBe("MSCI World (EUR, Acumulación)");
    expect(benchmark?.linkedVehicleId).toBeNull();

    // Benchmark tiene 25 años exactos 2001-2025 con source=system_seed
    const benchmarkAnnuals = first.instrumentAnnualReturns
      .filter((r) => r.instrumentId === benchmark?.id)
      .sort((a, b) => a.year - b.year);
    expect(benchmarkAnnuals).toHaveLength(25);
    expect(benchmarkAnnuals[0]?.year).toBe(2001);
    expect(benchmarkAnnuals[24]?.year).toBe(2025);
    expect(benchmarkAnnuals.every((r) => r.source === "system_seed")).toBe(
      true,
    );

    // Fondo indexado global vinculado al vehículo fund demo
    const demoFundVehicle = first.vehicles.find((v) => v.type === "fund");
    expect(fundInstrument).toBeDefined();
    expect(fundInstrument?.linkedVehicleId).toBe(demoFundVehicle?.id);
    const fundAnnuals = first.instrumentAnnualReturns.filter(
      (r) => r.instrumentId === fundInstrument?.id,
    );
    expect(fundAnnuals.length).toBeGreaterThanOrEqual(5);

    // ETF con serie mensual detallada realista 2024-2026 incluyendo algún mes N/D (vinculado a su vehículo Cartera)
    const demoEtfVehicle = first.vehicles.find((v) => v.type === "etf");
    expect(etfInstrument).toBeDefined();
    expect(etfInstrument?.linkedVehicleId).toBe(demoEtfVehicle?.id);
    const etfMonthlies = first.instrumentMonthlyReturns.filter(
      (r) => r.instrumentId === etfInstrument?.id,
    );
    const etfMonths2024 = etfMonthlies.filter((r) =>
      r.yearMonth.startsWith("2024-"),
    );
    const etfMonths2025 = etfMonthlies.filter((r) =>
      r.yearMonth.startsWith("2025-"),
    );
    const etfMonths2026 = etfMonthlies.filter((r) =>
      r.yearMonth.startsWith("2026-"),
    );
    expect(etfMonths2024).toHaveLength(12);
    expect(etfMonths2025).toHaveLength(12);
    expect(etfMonths2026.length).toBeGreaterThanOrEqual(6);
    expect(etfMonths2026.length).toBeLessThan(12);
    // Hueco explícito N/D en 2026-08 (entre meses existentes antes y después)
    expect(etfMonths2026.some((r) => r.yearMonth === "2026-07")).toBe(true);
    expect(etfMonths2026.some((r) => r.yearMonth === "2026-08")).toBe(false);
    expect(etfMonths2026.some((r) => r.yearMonth === "2026-09")).toBe(true);
    expect(etfMonthlies.every((r) => r.closePrice !== null || r.returnBps !== null)).toBe(
      true,
    );

    // Plan de pensiones solo con serie anual (0 mensuales) vinculado a su vehículo Cartera
    const demoPensionVehicle = first.vehicles.find(
      (v) => v.type === "pension_plan",
    );
    expect(pensionInstrument).toBeDefined();
    expect(pensionInstrument?.linkedVehicleId).toBe(demoPensionVehicle?.id);
    const pensionAnnuals = first.instrumentAnnualReturns.filter(
      (r) => r.instrumentId === pensionInstrument?.id,
    );
    const pensionMonthlies = first.instrumentMonthlyReturns.filter(
      (r) => r.instrumentId === pensionInstrument?.id,
    );
    expect(pensionAnnuals.length).toBeGreaterThanOrEqual(5);
    expect(pensionMonthlies).toHaveLength(0);

    // Integridad referencial y cumplimiento total con BackupFileV2Schema + BackupIntegrityValidator
    const asBackupV2 = BackupFileV2Schema.parse({
      schemaVersion: 2,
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
        analysisInstruments: first.analysisInstruments.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        instrumentAnnualReturns: first.instrumentAnnualReturns.map(
          ({ userId: _u, ...rest }) => rest,
        ),
        instrumentMonthlyReturns: first.instrumentMonthlyReturns.map(
          ({ userId: _u, ...rest }) => rest,
        ),
      },
    });
    expect(BackupFileSchema.parse(asBackupV2).schemaVersion).toBe(2);
    expect(BackupIntegrityValidator.validate(asBackupV2)).toEqual([]);
  });

  it("genera UUIDs distintos por usuario evitando colisiones de PK (también en Análisis) y soporta cambio de año", () => {
    const clock = makeClock("2026-02-10T09:00:00.000Z");

    const userA = DemoDataBuilder.build("user-a", clock);
    const userB = DemoDataBuilder.build("user-b", clock);

    expect(userA.accounts[0]?.id).not.toBe(userB.accounts[0]?.id);
    expect(userA.vehicles[0]?.id).not.toBe(userB.vehicles[0]?.id);
    expect(userA.analysisInstruments[0]?.id).not.toBe(
      userB.analysisInstruments[0]?.id,
    );
    expect(userA.instrumentAnnualReturns[0]?.id).not.toBe(
      userB.instrumentAnnualReturns[0]?.id,
    );
    expect(userA.instrumentMonthlyReturns[0]?.id).not.toBe(
      userB.instrumentMonthlyReturns[0]?.id,
    );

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
