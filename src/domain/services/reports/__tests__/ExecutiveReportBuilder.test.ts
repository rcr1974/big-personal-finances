import { describe, expect, it } from "vitest";
import type { Account } from "@/domain/entities/Account";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import type { BucketTarget } from "@/domain/entities/BucketTarget";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { ValidationError } from "@/domain/errors/DomainError";
import { BucketsCalculator } from "@/domain/services/BucketsCalculator";
import { ExecutiveReportBuilder } from "@/domain/services/reports/ExecutiveReportBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { ExecutiveReportResponseSchema } from "@/shared/contracts/reports.contract";

const USER_ID = "user-test-1";
const GENERATED_AT = "2026-12-20T10:00:00.000Z";

const ACC_ACTIVE_ID = "11111111-1111-4111-8111-111111111111";
const ACC_ARCHIVED_ID = "22222222-2222-4222-8222-222222222222";
const VEH_ACTIVE_ID = "33333333-3333-4333-8333-333333333333";
const VEH_LIQUIDATED_ID = "44444444-4444-4444-8444-444444444444";
const VEH_FUTURE_ID = "55555555-5555-4555-8555-555555555555";
const GOAL_2026_ID = "66666666-6666-4666-8666-666666666666";

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: ACC_ACTIVE_ID,
    userId: USER_ID,
    name: "Cuenta Nómina",
    institution: "ING",
    type: "checking",
    initialBalanceCents: 1_000_000,
    startMonth: "2025-12",
    bucketKey: "safety_liquidity",
    kidRiskLevel: 1,
    archivedAt: null,
    createdAt: "2025-12-01T00:00:00.000Z",
    updatedAt: "2025-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: VEH_ACTIVE_ID,
    userId: USER_ID,
    name: "Vanguard Global Stock",
    isinOrTicker: "IE00B03HD191",
    yahooTicker: "VWCE.DE",
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 2_000_000,
    startMonth: "2025-12",
    infoUnits: null,
    infoUnitPriceCents: null,
    infoUpdatedAt: null,
    bucketKey: "liquid_growth",
    kidRiskLevel: 4,
    archivedAt: null,
    createdAt: "2025-12-01T00:00:00.000Z",
    updatedAt: "2025-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeFlow(
  accountId: string,
  yearMonth: string,
  incomeCents: number,
  expenseCents: number,
  options: { adjustmentCents?: number; isClosed?: boolean } = {},
): MonthlyFlow {
  return {
    id: `flow-${accountId}-${yearMonth}`,
    userId: USER_ID,
    accountId,
    yearMonth,
    incomeCents,
    expenseCents,
    adjustmentCents: options.adjustmentCents ?? 0,
    isClosed: options.isClosed ?? true,
    updatedAt: `${yearMonth}-28T20:00:00.000Z`,
  };
}

function makeValuation(
  vehicleId: string,
  yearMonth: string,
  totalValueCents: number,
): Valuation {
  return {
    id: `val-${vehicleId}-${yearMonth}`,
    userId: USER_ID,
    vehicleId,
    yearMonth,
    totalValueCents,
    infoUnits: null,
    infoUnitPriceCents: null,
    updatedAt: `${yearMonth}-28T20:00:00.000Z`,
  };
}

function makeTx(
  overrides: Partial<CapitalTransaction> & {
    id: string;
    date: string;
    type: CapitalTransaction["type"];
    amountCents: number;
  },
): CapitalTransaction {
  return {
    userId: USER_ID,
    yearMonth: overrides.date.slice(0, 7),
    sourceAccountId: null,
    targetAccountId: null,
    sourceVehicleId: null,
    targetVehicleId: null,
    isFullLiquidation: false,
    notes: null,
    createdAt: `${overrides.date}T12:00:00.000Z`,
    ...overrides,
  };
}

function makeGoal(overrides: Partial<AnnualGoal> = {}): AnnualGoal {
  return {
    id: GOAL_2026_ID,
    userId: USER_ID,
    year: 2026,
    name: "Ahorro anual 2026",
    type: "annual_savings",
    scope: "global",
    scopeIds: [],
    targetCents: 1_200_000,
    priorAccumulatedCents: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const DEFAULT_TARGETS: BucketTarget[] = [
  { id: "target-1", userId: USER_ID, bucketKey: "safety_liquidity", targetBps: 2000, toleranceBps: 500, updatedAt: "2026-01-01T00:00:00.000Z" },
  { id: "target-2", userId: USER_ID, bucketKey: "defensive_income", targetBps: 2000, toleranceBps: 500, updatedAt: "2026-01-01T00:00:00.000Z" },
  { id: "target-3", userId: USER_ID, bucketKey: "liquid_growth", targetBps: 5000, toleranceBps: 500, updatedAt: "2026-01-01T00:00:00.000Z" },
  { id: "target-4", userId: USER_ID, bucketKey: "alternatives_illiquid", targetBps: 1000, toleranceBps: 500, updatedAt: "2026-01-01T00:00:00.000Z" },
];

describe("ExecutiveReportBuilder (S55)", () => {
  it("rechaza con ValidationError rangos invertidos, meses futuros o superiores a 240 meses", () => {
    const base = {
      currentMonth: YearMonth.parse("2026-06"),
      generatedAt: GENERATED_AT,
      accounts: [],
      flows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      bucketTargets: [],
      goals: [],
    };

    expect(() =>
      ExecutiveReportBuilder.build({ ...base, fromMonth: YearMonth.parse("2026-05"), toMonth: YearMonth.parse("2026-04") }),
    ).toThrow(ValidationError);

    expect(() =>
      ExecutiveReportBuilder.build({ ...base, fromMonth: YearMonth.parse("2026-01"), toMonth: YearMonth.parse("2026-07") }),
    ).toThrow(ValidationError);

    expect(() =>
      ExecutiveReportBuilder.build({
        ...base,
        currentMonth: YearMonth.parse("2026-12"),
        fromMonth: YearMonth.parse("2006-01"),
        toMonth: YearMonth.parse("2026-01"),
      }),
    ).toThrow(ValidationError);
  });

  it("devuelve estado vacío determinista cuando el usuario no tiene activos o consulta antes de firstStartMonth", () => {
    const empty = ExecutiveReportBuilder.build({
      fromMonth: YearMonth.parse("2026-01"),
      toMonth: YearMonth.parse("2026-03"),
      currentMonth: YearMonth.parse("2026-06"),
      generatedAt: GENERATED_AT,
      accounts: [],
      flows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      bucketTargets: [],
      goals: [],
    });

    const parsedEmpty = ExecutiveReportResponseSchema.parse(empty);
    expect(parsedEmpty.hasData).toBe(false);
    expect(parsedEmpty.period.monthsCount).toBe(3);
    expect(parsedEmpty.period.baselineMonth).toBeNull();
    expect(parsedEmpty.kpis.netWorthCents).toBe(0);
    expect(parsedEmpty.netWorthSeries).toEqual([]);
    expect(parsedEmpty.savingsSeries).toEqual([]);
    expect(parsedEmpty.accounts.rows).toEqual([]);
    expect(parsedEmpty.vehicles.positions).toEqual([]);

    // Consulta anterior al inicio de actividad (cuenta empieza en 2026-05)
    const preData = ExecutiveReportBuilder.build({
      fromMonth: YearMonth.parse("2026-01"),
      toMonth: YearMonth.parse("2026-03"),
      currentMonth: YearMonth.parse("2026-06"),
      generatedAt: GENERATED_AT,
      accounts: [makeAccount({ startMonth: "2026-05" })],
      flows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      bucketTargets: [],
      goals: [],
    });

    expect(preData.hasData).toBe(false);
    expect(preData.netWorthSeries).toEqual([]);
  });

  it("calcula variación patrimonial exacta para 1 mes, trimestre, año natural y primer periodo sin historial previo", () => {
    const account = makeAccount({
      initialBalanceCents: 1_000_000,
      startMonth: "2025-12",
    });
    const vehicle = makeVehicle({
      initialValueCents: 2_000_000,
      startMonth: "2025-12",
    });

    // 2025-12: cuenta +100k ahorro -> 1.100k; vehículo valor 2.100k => NW 2025-12 = 3.200k
    // 2026-01..2026-03: cuenta +100k/mes -> 1.400k; vehículo 2.300k en 2026-03 => NW 2026-03 = 3.700k
    // 2026-04..2026-05: cuenta +100k/mes -> 1.600k; vehículo 2.400k en 2026-05 => NW 2026-05 = 4.000k
    // 2026-06: cuenta +200k ahorro -> 1.800k; vehículo 2.700k en 2026-06 => NW 2026-06 = 4.500k
    const flows: MonthlyFlow[] = [
      makeFlow(ACC_ACTIVE_ID, "2025-12", 200_000, 100_000),
      makeFlow(ACC_ACTIVE_ID, "2026-01", 200_000, 100_000),
      makeFlow(ACC_ACTIVE_ID, "2026-02", 200_000, 100_000),
      makeFlow(ACC_ACTIVE_ID, "2026-03", 200_000, 100_000),
      makeFlow(ACC_ACTIVE_ID, "2026-04", 200_000, 100_000),
      makeFlow(ACC_ACTIVE_ID, "2026-05", 200_000, 100_000),
      makeFlow(ACC_ACTIVE_ID, "2026-06", 300_000, 100_000),
    ];
    const valuations: Valuation[] = [
      makeValuation(VEH_ACTIVE_ID, "2025-12", 2_100_000),
      makeValuation(VEH_ACTIVE_ID, "2026-01", 2_150_000),
      makeValuation(VEH_ACTIVE_ID, "2026-02", 2_200_000),
      makeValuation(VEH_ACTIVE_ID, "2026-03", 2_300_000),
      makeValuation(VEH_ACTIVE_ID, "2026-04", 2_350_000),
      makeValuation(VEH_ACTIVE_ID, "2026-05", 2_400_000),
      makeValuation(VEH_ACTIVE_ID, "2026-06", 2_700_000),
    ];

    const shared = {
      currentMonth: YearMonth.parse("2026-06"),
      generatedAt: GENERATED_AT,
      accounts: [account],
      flows,
      vehicles: [vehicle],
      valuations,
      transactions: [],
      bucketTargets: DEFAULT_TARGETS,
      goals: [makeGoal()],
    };

    // 1) 1 mes (2026-06..2026-06) -> baseline 2026-05 (4.000k) -> cierre 4.500k (+500k, +12.5%)
    const oneMonth = ExecutiveReportResponseSchema.parse(
      ExecutiveReportBuilder.build({
        ...shared,
        fromMonth: YearMonth.parse("2026-06"),
        toMonth: YearMonth.parse("2026-06"),
      }),
    );
    expect(oneMonth.period.baselineMonth).toBe("2026-05");
    expect(oneMonth.period.monthsCount).toBe(1);
    expect(oneMonth.period.hasEstimatedValues).toBe(false);
    expect(oneMonth.kpis.startNetWorthCents).toBe(4_000_000);
    expect(oneMonth.kpis.netWorthCents).toBe(4_500_000);
    expect(oneMonth.kpis.periodDeltaCents).toBe(500_000);
    expect(oneMonth.kpis.periodDeltaRatio).toBeCloseTo(0.125, 6);

    // 2) Trimestre Q2 (2026-04..2026-06) -> baseline 2026-03 (3.700k) -> cierre 4.500k (+800k)
    const quarter = ExecutiveReportBuilder.build({
      ...shared,
      fromMonth: YearMonth.parse("2026-04"),
      toMonth: YearMonth.parse("2026-06"),
    });
    expect(quarter.period.baselineMonth).toBe("2026-03");
    expect(quarter.period.monthsCount).toBe(3);
    expect(quarter.kpis.startNetWorthCents).toBe(3_700_000);
    expect(quarter.kpis.periodDeltaCents).toBe(800_000);
    expect(quarter.kpis.periodNetSavingsCents).toBe(400_000);

    // 3) Año hasta corte (2026-01..2026-06) -> baseline 2025-12 (3.200k) -> cierre 4.500k (+1.300k)
    const ytd = ExecutiveReportBuilder.build({
      ...shared,
      fromMonth: YearMonth.parse("2026-01"),
      toMonth: YearMonth.parse("2026-06"),
    });
    expect(ytd.period.baselineMonth).toBe("2025-12");
    expect(ytd.kpis.startNetWorthCents).toBe(3_200_000);
    expect(ytd.kpis.periodDeltaCents).toBe(1_300_000);
    expect(ytd.kpis.periodNetSavingsCents).toBe(700_000);

    // 4) Primer periodo sin historial previo (2025-12..2025-12) -> baseline null, apertura 3.000k -> cierre 3.200k (+200k)
    const initialPeriod = ExecutiveReportBuilder.build({
      ...shared,
      fromMonth: YearMonth.parse("2025-12"),
      toMonth: YearMonth.parse("2025-12"),
    });
    expect(initialPeriod.period.baselineMonth).toBeNull();
    expect(initialPeriod.kpis.startNetWorthCents).toBe(3_000_000);
    expect(initialPeriod.kpis.netWorthCents).toBe(3_200_000);
    expect(initialPeriod.kpis.periodDeltaCents).toBe(200_000);
  });

  it("aplica la política de cuentas archivadas y vehículos liquidados en series, tablas de cierre y notas al pie", () => {
    const activeAccount = makeAccount({
      id: ACC_ACTIVE_ID,
      name: "Cuenta Activa",
      initialBalanceCents: 1_000_000,
      startMonth: "2026-01",
    });
    const archivedAccount = makeAccount({
      id: ACC_ARCHIVED_ID,
      name: "Cuenta Cerrada Mayo",
      institution: "BBVA",
      initialBalanceCents: 500_000,
      startMonth: "2026-01",
      archivedAt: "2026-05-20T10:00:00.000Z",
    });
    const activeVehicle = makeVehicle({
      id: VEH_ACTIVE_ID,
      name: "Fondo Global",
      initialValueCents: 1_000_000,
      startMonth: "2026-01",
    });
    const liquidatedVehicle = makeVehicle({
      id: VEH_LIQUIDATED_ID,
      name: "ETF Tecnológico Liquidado",
      type: "etf",
      initialValueCents: 500_000,
      startMonth: "2026-01",
      archivedAt: "2026-05-15T10:00:00.000Z",
    });
    const futureVehicle = makeVehicle({
      id: VEH_FUTURE_ID,
      name: "Fondo Futuro",
      initialValueCents: 200_000,
      startMonth: "2026-08",
    });

    const flows: MonthlyFlow[] = [
      makeFlow(ACC_ACTIVE_ID, "2026-04", 300_000, 100_000),
      makeFlow(ACC_ARCHIVED_ID, "2026-04", 50_000, 20_000), // saldo 530k
      makeFlow(ACC_ACTIVE_ID, "2026-05", 300_000, 100_000),
      makeFlow(ACC_ARCHIVED_ID, "2026-05", 0, 0),
      makeFlow(ACC_ACTIVE_ID, "2026-06", 300_000, 100_000),
    ];

    const transactions: CapitalTransaction[] = [
      // Vaciar cuenta archivada transfiriendo 530k a cuenta activa en 2026-05
      makeTx({
        id: "tx-transfer-close",
        date: "2026-05-18",
        type: "transfer",
        sourceAccountId: ACC_ARCHIVED_ID,
        targetAccountId: ACC_ACTIVE_ID,
        amountCents: 530_000,
      }),
      // Compra adicional de 100k al vehículo liquidado en 2026-02 (aportado total 600k)
      makeTx({
        id: "tx-buy-liq",
        date: "2026-02-10",
        type: "buy",
        sourceAccountId: ACC_ACTIVE_ID,
        targetVehicleId: VEH_LIQUIDATED_ID,
        amountCents: 100_000,
      }),
      // Liquidación total por 750k en 2026-05 -> resultado acumulado registrado: +150k
      makeTx({
        id: "tx-sell-liq",
        date: "2026-05-15",
        type: "sell",
        sourceVehicleId: VEH_LIQUIDATED_ID,
        targetAccountId: ACC_ACTIVE_ID,
        amountCents: 750_000,
        isFullLiquidation: true,
      }),
    ];

    const valuations: Valuation[] = [
      makeValuation(VEH_ACTIVE_ID, "2026-03", 1_100_000),
      makeValuation(VEH_LIQUIDATED_ID, "2026-03", 680_000),
      makeValuation(VEH_ACTIVE_ID, "2026-05", 1_200_000),
      makeValuation(VEH_LIQUIDATED_ID, "2026-05", 0),
      makeValuation(VEH_ACTIVE_ID, "2026-06", 1_250_000),
    ];

    // 1) Consulta Q2 (2026-04..2026-06): archivada vale 0 y liquidado vale 0
    const q2 = ExecutiveReportResponseSchema.parse(
      ExecutiveReportBuilder.build({
        fromMonth: YearMonth.parse("2026-04"),
        toMonth: YearMonth.parse("2026-06"),
        currentMonth: YearMonth.parse("2026-09"),
        generatedAt: GENERATED_AT,
        accounts: [activeAccount, archivedAccount],
        flows,
        vehicles: [activeVehicle, liquidatedVehicle, futureVehicle],
        valuations,
        transactions,
        bucketTargets: DEFAULT_TARGETS,
        goals: [],
      }),
    );

    // Flujos del periodo incluyen los 50k / 20k de la cuenta archivada
    expect(q2.kpis.periodIncomeCents).toBe(950_000);
    expect(q2.kpis.periodExpenseCents).toBe(320_000);
    expect(q2.kpis.periodNetSavingsCents).toBe(630_000);
    expect(q2.savingsSeries[0]?.incomeCents).toBe(350_000);

    // Tabla cuentas al cierre: solo la activa; nota de 1 archivada en el periodo
    expect(q2.accounts.rows).toHaveLength(1);
    expect(q2.accounts.rows[0]?.accountId).toBe(ACC_ACTIVE_ID);
    expect(q2.accounts.totals.closingBalanceCents).toBe(q2.kpis.liquidityCents);
    expect(q2.accounts.archivedInPeriodCount).toBe(1);

    // Tabla vehículos al cierre: solo el activo (excluye liquidado 0€ y futuro startMonth 2026-08)
    expect(q2.vehicles.positions).toHaveLength(1);
    expect(q2.vehicles.positions[0]?.vehicle.id).toBe(VEH_ACTIVE_ID);
    expect(q2.vehicles.totals.currentValueCents).toBe(1_250_000);
    expect(q2.vehicles.totals.netContributedCents).toBe(1_000_000);
    expect(q2.vehicles.totals.gainLossCents).toBe(250_000);
    // KPI global cartera incluye +150k resultado registrado del liquidado -> +400k total
    expect(q2.kpis.portfolioGainLossCents).toBe(400_000);

    // Nota de vehículo liquidado en el periodo
    expect(q2.vehicles.liquidatedInPeriod).toEqual([
      {
        vehicleId: VEH_LIQUIDATED_ID,
        name: "ETF Tecnológico Liquidado",
        liquidationMonth: "2026-05",
        totalReimbursedCents: 750_000,
        registeredNetResultCents: 150_000,
      },
    ]);

    // 2) Consulta histórica Q1 (2026-01..2026-03), ANTES de archivar/liquidar:
    // ambos tenían saldo/valor != 0 a 2026-03 -> DEBEN aparecer en las tablas de cierre
    const q1 = ExecutiveReportBuilder.build({
      fromMonth: YearMonth.parse("2026-01"),
      toMonth: YearMonth.parse("2026-03"),
      currentMonth: YearMonth.parse("2026-09"),
      generatedAt: GENERATED_AT,
      accounts: [activeAccount, archivedAccount],
      flows,
      vehicles: [activeVehicle, liquidatedVehicle, futureVehicle],
      valuations,
      transactions,
      bucketTargets: DEFAULT_TARGETS,
      goals: [],
    });

    expect(q1.accounts.rows).toHaveLength(2);
    expect(q1.accounts.archivedInPeriodCount).toBe(0);
    expect(q1.vehicles.positions).toHaveLength(2);
    expect(q1.vehicles.liquidatedInPeriod).toEqual([]);
  });

  it("reutiliza exactamente DistributionCalculator, BucketsCalculator y GoalCalculator al corte toMonth", () => {
    const account = makeAccount({
      initialBalanceCents: 1_000_000,
      startMonth: "2026-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 1,
    });
    const vehicle = makeVehicle({
      initialValueCents: 3_000_000,
      startMonth: "2026-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 5,
    });
    const flows = [makeFlow(ACC_ACTIVE_ID, "2026-06", 400_000, 150_000)];
    const valuations = [makeValuation(VEH_ACTIVE_ID, "2026-06", 3_750_000)];
    const goals = [makeGoal({ year: 2026, targetCents: 500_000 })];
    const toMonth = YearMonth.parse("2026-06");

    const report = ExecutiveReportResponseSchema.parse(
      ExecutiveReportBuilder.build({
        fromMonth: YearMonth.parse("2026-01"),
        toMonth,
        currentMonth: YearMonth.parse("2026-12"),
        generatedAt: GENERATED_AT,
        accounts: [account],
        flows,
        vehicles: [vehicle],
        valuations,
        transactions: [],
        bucketTargets: DEFAULT_TARGETS,
        goals,
      }),
    );

    const expectedBuckets = BucketsCalculator.calculateOverview({
      accounts: [account],
      flows,
      vehicles: [vehicle],
      valuations,
      transactions: [],
      bucketTargets: DEFAULT_TARGETS,
      asOfMonth: toMonth,
    });

    expect(report.buckets.hasData).toBe(expectedBuckets.hasData);
    expect(report.buckets.weightedKidHundredths).toBe(
      expectedBuckets.kpis.weightedKidHundredths,
    );
    expect(report.buckets.kidCoverageBps).toBe(
      expectedBuckets.kpis.kidCoverageBps,
    );
    expect(report.buckets.rebalanceRequiredCount).toBe(
      expectedBuckets.kpis.rebalanceRequiredCount,
    );
    expect(report.buckets.ytdYear).toBe(2026);
    expect(report.buckets.ytdReturnBps).toBe(expectedBuckets.kpis.ytdReturnBps);
    expect(report.buckets.buckets).toEqual(expectedBuckets.buckets);

    // Distribución a 2026-06: liquidez 1.250k (25%) + fondo 3.750k (75%) = 5.000k
    expect(report.distribution.totalPositiveAssetsCents).toBe(5_000_000);
    expect(report.distribution.byAssetType).toHaveLength(2);
    expect(report.distribution.byAssetType[0]?.key).toBe("fund");
    expect(report.distribution.byAssetType[0]?.shareRatio).toBeCloseTo(0.75, 6);

    // Objetivo 2026 evaluado al corte 2026-06 (6 meses transcurridos, ritmo esperado 50%)
    expect(report.goals.year).toBe(2026);
    expect(report.goals.monthsElapsed).toBe(6);
    expect(report.goals.goals).toHaveLength(1);
    expect(report.goals.goals[0]?.currentCents).toBe(250_000);
    expect(report.goals.goals[0]?.progressRatio).toBeCloseTo(0.5, 6);
  });
});
