import { describe, expect, it } from "vitest";
import { createAccount, type Account } from "@/domain/entities/Account";
import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createCustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { createStressTestAssumption } from "@/domain/entities/StressTestAssumption";
import { createValuation } from "@/domain/entities/Valuation";
import { createVehicle, type Vehicle } from "@/domain/entities/Vehicle";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { EvaluateStressTestResponseSchema } from "@/shared/contracts/stress-test.contract";
import { StressTestCalculator } from "../StressTestCalculator";

const USER_ID = "user-test-1";
const NOW_ISO = "2026-02-01T12:00:00.000Z";
const AS_OF = YearMonth.parse("2026-02");

const UUIDS = {
  accSafety: "10000000-0000-4000-8000-000000000001",
  accNegative: "10000000-0000-4000-8000-000000000002",
  accArchived: "10000000-0000-4000-8000-000000000003",
  accBrokerCash: "10000000-0000-4000-8000-000000000004",
  vehGrowth: "20000000-0000-4000-8000-000000000001",
  vehDefensive: "20000000-0000-4000-8000-000000000002",
  vehUnassigned: "20000000-0000-4000-8000-000000000003",
  vehZero: "20000000-0000-4000-8000-000000000004",
  vehArchived: "20000000-0000-4000-8000-000000000005",
  instGrowth: "30000000-0000-4000-8000-000000000001",
  instBenchmark: "30000000-0000-4000-8000-000000000002",
  assumptionDef: "40000000-0000-4000-8000-000000000001",
  customCrisis: "50000000-0000-4000-8000-000000000001",
  val1: "60000000-0000-4000-8000-000000000001",
  val2: "60000000-0000-4000-8000-000000000002",
  val3: "60000000-0000-4000-8000-000000000003",
  valZero: "60000000-0000-4000-8000-000000000004",
} as const;

function makeClosedFlows(accountId: string, months: number, expenseCents: number): MonthlyFlow[] {
  const flows: MonthlyFlow[] = [];
  let cursor = YearMonth.parse("2025-02");
  for (let i = 0; i < months; i += 1) {
    const ymStr = cursor.toString();
    flows.push({
      id: `flow-${accountId}-${ymStr}`,
      userId: USER_ID,
      accountId,
      yearMonth: ymStr,
      incomeCents: expenseCents, // keep balance constant
      expenseCents,
      adjustmentCents: 0,
      isClosed: true,
      updatedAt: NOW_ISO,
    });
    cursor = cursor.next();
  }
  return flows;
}

describe("StressTestCalculator", () => {
  it("evaluates full portfolio with cent-exact reconciliation, exclusions, unassigned bucket, and negative account warning", () => {
    const accSafety = createAccount({
      id: UUIDS.accSafety,
      userId: USER_ID,
      name: "Cuenta Ahorro",
      institution: "Banco A",
      type: "savings",
      initialBalanceCents: 2_000_000, // 20,000 EUR
      startMonth: "2025-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso: NOW_ISO,
    });

    const accBrokerCash = createAccount({
      id: UUIDS.accBrokerCash,
      userId: USER_ID,
      name: "Liquidez Broker",
      institution: "Broker B",
      type: "broker_cash",
      initialBalanceCents: 500_000, // 5,000 EUR in liquid_growth (0 bps shock!)
      startMonth: "2025-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 0,
      nowIso: NOW_ISO,
    });

    const accNegative: Account = {
      ...createAccount({
        id: UUIDS.accNegative,
        userId: USER_ID,
        name: "Cuenta Descubierto",
        institution: "Banco C",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2025-01",
        bucketKey: "safety_liquidity",
        nowIso: NOW_ISO,
      }),
    };

    const accArchived: Account = {
      ...createAccount({
        id: UUIDS.accArchived,
        userId: USER_ID,
        name: "Cuenta Archivada",
        institution: "Banco Old",
        type: "checking",
        initialBalanceCents: 9_999_999,
        startMonth: "2025-01",
        bucketKey: "safety_liquidity",
        nowIso: NOW_ISO,
      }),
      archivedAt: "2025-06-01T00:00:00.000Z",
    };

    const vehGrowth = createVehicle({
      id: UUIDS.vehGrowth,
      userId: USER_ID,
      name: "Indexado Mundo",
      type: "fund",
      institution: "Vanguard",
      initialValueCents: 5_000_000,
      startMonth: "2024-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 5,
      nowIso: NOW_ISO,
    });

    const vehDefensive = createVehicle({
      id: UUIDS.vehDefensive,
      userId: USER_ID,
      name: "Renta Fija EUR",
      type: "etf",
      institution: "iShares",
      initialValueCents: 2_000_000,
      startMonth: "2024-01",
      bucketKey: "defensive_income",
      kidRiskLevel: 2,
      nowIso: NOW_ISO,
    });

    const vehUnassigned = createVehicle({
      id: UUIDS.vehUnassigned,
      userId: USER_ID,
      name: "Plan sin cubo",
      type: "pension_plan",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2024-01",
      bucketKey: null,
      kidRiskLevel: null,
      nowIso: NOW_ISO,
    });

    const vehZero = createVehicle({
      id: UUIDS.vehZero,
      userId: USER_ID,
      name: "Vehículo Liquidado",
      type: "stock",
      institution: "Broker B",
      initialValueCents: 500_000,
      startMonth: "2024-01",
      bucketKey: "liquid_growth",
      nowIso: NOW_ISO,
    });

    const vehArchived: Vehicle = {
      ...createVehicle({
        id: UUIDS.vehArchived,
        userId: USER_ID,
        name: "Vehículo Archivado",
        type: "fund",
        institution: "Old",
        initialValueCents: 8_000_000,
        startMonth: "2024-01",
        bucketKey: "liquid_growth",
        nowIso: NOW_ISO,
      }),
      archivedAt: "2025-05-01T00:00:00.000Z",
    };

    const valuations = [
      createValuation({
        id: UUIDS.val1,
        userId: USER_ID,
        vehicleId: vehGrowth.id,
        yearMonth: "2026-01",
        totalValueCents: 5_000_000, // 50,000 EUR
        nowIso: NOW_ISO,
      }),
      createValuation({
        id: UUIDS.val2,
        userId: USER_ID,
        vehicleId: vehDefensive.id,
        yearMonth: "2026-01",
        totalValueCents: 2_000_000, // 20,000 EUR
        nowIso: NOW_ISO,
      }),
      createValuation({
        id: UUIDS.val3,
        userId: USER_ID,
        vehicleId: vehUnassigned.id,
        yearMonth: "2026-01",
        totalValueCents: 1_000_000, // 10,000 EUR
        nowIso: NOW_ISO,
      }),
      createValuation({
        id: UUIDS.valZero,
        userId: USER_ID,
        vehicleId: vehZero.id,
        yearMonth: "2026-01",
        totalValueCents: 0, // excluded zero-value active vehicle
        nowIso: NOW_ISO,
      }),
    ];

    // Push accNegative balance to -50,000 cents (-500 EUR)
    const flows: MonthlyFlow[] = [
      ...makeClosedFlows(accSafety.id, 12, 200_000),
      {
        id: "flow-neg-2026-02",
        userId: USER_ID,
        accountId: accNegative.id,
        yearMonth: "2026-02",
        incomeCents: 0,
        expenseCents: 150_000, // 100k - 150k = -50k
        adjustmentCents: 0,
        isClosed: false,
        updatedAt: NOW_ISO,
      },
    ];

    // Linked instrument for vehGrowth with 24 months (matching fallback MSCI World EUR)
    const instGrowth = createAnalysisInstrument({
      id: UUIDS.instGrowth,
      userId: USER_ID,
      name: "MSCI World Fund",
      type: "fund",
      linkedVehicleId: vehGrowth.id,
      nowIso: NOW_ISO,
    });

    const monthlyReturns = [];
    let ym = YearMonth.parse("2024-01");
    for (let i = 0; i < 24; i += 1) {
      const ymStr = ym.toString();
      // 2024-01..2025-12 aligns with system fallback MSCI World EUR (which has >= 6 down months)
      const val = i % 3 === 0 ? -350 : 280;
      monthlyReturns.push(
        createInstrumentMonthlyReturn({
          id: `mr-${i}`,
          userId: USER_ID,
          instrumentId: instGrowth.id,
          yearMonth: ymStr,
          closePrice: null,
          returnBps: val,
          source: "manual",
          updatedAt: NOW_ISO,
        }),
      );
      ym = ym.next();
    }

    const assumptionDef = createStressTestAssumption({
      id: UUIDS.assumptionDef,
      userId: USER_ID,
      vehicleId: vehDefensive.id,
      mode: "manual",
      proxyKey: "bond_eur_aggregate",
      manualSensitivityBps: 2500,
      manualCrisisShockBps: -1500,
      notes: "Escenario conservador de tipos",
      updatedAt: NOW_ISO,
    });

    const customCrisis = createCustomStressCrisis({
      id: UUIDS.customCrisis,
      userId: USER_ID,
      name: "Crisis Personalizada Test",
      peakMonth: "2011-04",
      troughMonth: "2012-05",
      recoveryMonths: 14,
      msciWorldDrawdownBps: -1820,
      balanced6040DrawdownBps: -940,
      bondEurDrawdownBps: 310,
      cashEurDrawdownBps: 80,
      goldEurDrawdownBps: 1950,
      alternativesDrawdownBps: -1100,
      nowIso: NOW_ISO,
    });

    const result = StressTestCalculator.evaluate({
      accounts: [accSafety, accBrokerCash, accNegative, accArchived],
      flows,
      vehicles: [vehGrowth, vehDefensive, vehUnassigned, vehZero, vehArchived],
      valuations,
      transactions: [],
      analysisInstruments: [instGrowth],
      instrumentMonthlyReturns: monthlyReturns,
      assumptions: [assumptionDef],
      customCrises: [customCrisis],
      asOfMonth: AS_OF,
      shockBps: -2000,
      crisisId: "inflation_rates_2022",
    });

    // Strict Zod schema validation
    expect(() => EvaluateStressTestResponseSchema.parse(result)).not.toThrow();

    // Active positive total: 20k + 5k (accounts) + 50k + 20k + 10k (vehicles) = 105,000 EUR = 10,500,000 cents
    expect(result.hasData).toBe(true);
    expect(result.benchmarkSeriesSource).toBe("system_reference_series");
    expect(result.excludedZeroValueVehiclesCount).toBe(1);
    expect(result.negativeAccountsTotalCents).toBe(-50_000);
    expect(result.warnings.length).toBe(2); // negative account + unassigned asset
    expect(result.sensitivity.analyzedPortfolioCents).toBe(10_500_000);
    expect(result.sensitivity.cashAccountsTotalCents).toBe(2_500_000);
    expect(result.sensitivity.vehicles).toHaveLength(3);

    // Cent-exact reconciliation across vehicles, total, and buckets (sensitivity)
    const sumVehSensImpact = result.sensitivity.vehicles.reduce(
      (sum, v) => sum + v.estimatedImpactCents,
      0,
    );
    const sumBucketSensImpact = result.sensitivity.buckets.reduce(
      (sum, b) => sum + b.estimatedImpactCents,
      0,
    );
    const sumBucketSensValue = result.sensitivity.buckets.reduce(
      (sum, b) => sum + b.currentValueCents,
      0,
    );
    expect(sumVehSensImpact).toBe(result.sensitivity.estimatedImpactCents);
    expect(sumBucketSensImpact).toBe(result.sensitivity.estimatedImpactCents);
    expect(sumBucketSensValue).toBe(result.sensitivity.analyzedPortfolioCents);

    // Loss contributions sum to ~10000 bps (±1 bps rounding)
    const sumLossContrib = result.sensitivity.vehicles.reduce(
      (sum, v) => sum + v.lossContributionBps,
      0,
    );
    expect(Math.abs(sumLossContrib - 10000)).toBeLessThanOrEqual(1);

    // Unassigned bucket present with pension_plan inferred as mixed_balanced_eur
    const unassignedBucket = result.sensitivity.buckets.find(
      (b) => b.bucketKey === null,
    );
    expect(unassignedBucket?.currentValueCents).toBe(1_000_000);
    const unassignedVeh = result.sensitivity.vehicles.find(
      (v) => v.vehicleId === vehUnassigned.id,
    );
    expect(unassignedVeh?.effectiveProxyKey).toBe("mixed_balanced_eur");

    // Cent-exact reconciliation in crisis replay + 5 episodes (4 system + 1 custom)
    expect(result.episodes).toHaveLength(5);
    expect(result.crisisReplay.activeEpisode.id).toBe("inflation_rates_2022");
    const sumVehCrisisImpact = result.crisisReplay.vehicles.reduce(
      (sum, v) => sum + v.estimatedImpactCents,
      0,
    );
    const sumBucketCrisisImpact = result.crisisReplay.buckets.reduce(
      (sum, b) => sum + b.estimatedImpactCents,
      0,
    );
    expect(sumVehCrisisImpact).toBe(result.crisisReplay.estimatedImpactCents);
    expect(sumBucketCrisisImpact).toBe(result.crisisReplay.estimatedImpactCents);

    // Runway uses only positive safety_liquidity (20,000 EUR), NOT accNegative (-500 EUR) or accBrokerCash (5,000 EUR)
    expect(result.runway.safetyBucketCents).toBe(2_000_000);
    expect(result.runway.totalCashAccountsCents).toBe(2_500_000);
    expect(result.runway.closedMonthsSampleCount).toBe(12);
    expect(result.runway.averageClosedMonthlyExpenseCents).toBe(200_000);
    expect(result.runway.runwayMonthsTenths).toBe(100);
    // 10 months / 18 months recovery (2022 episode) = 5556 bps
    expect(result.runway.recoveryCoverageBps).toBe(5556);
  });

  it("handles empty portfolio cleanly with hasData = false and valid DTO schema", () => {
    const result = StressTestCalculator.evaluate({
      accounts: [],
      flows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      analysisInstruments: [],
      instrumentMonthlyReturns: [],
      assumptions: [],
      customCrises: [],
      asOfMonth: AS_OF,
    });

    expect(() => EvaluateStressTestResponseSchema.parse(result)).not.toThrow();
    expect(result.hasData).toBe(false);
    expect(result.sensitivity.shockBps).toBe(-2000);
    expect(result.sensitivity.analyzedPortfolioCents).toBe(0);
    expect(result.sensitivity.buckets).toHaveLength(4);
    expect(result.crisisReplay.activeEpisode.id).toBe("gfc_2007_2009");
    expect(result.runway.runwayMonthsTenths).toBeNull();
    expect(result.warnings).toEqual([]);
  });

  it("throws typed DomainErrors on invalid shockBps, invalid custom expense, or unknown crisisId", () => {
    const baseInput = {
      accounts: [],
      flows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      analysisInstruments: [],
      instrumentMonthlyReturns: [],
      assumptions: [],
      customCrises: [],
      asOfMonth: AS_OF,
    } as const;

    expect(() =>
      StressTestCalculator.evaluate({ ...baseInput, shockBps: 0 }),
    ).toThrow(ValidationError);

    expect(() =>
      StressTestCalculator.evaluate({ ...baseInput, shockBps: -9500 }),
    ).toThrow(ValidationError);

    expect(() =>
      StressTestCalculator.evaluate({
        ...baseInput,
        customMonthlyExpenseCents: 0,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      StressTestCalculator.evaluate({
        ...baseInput,
        crisisId: "non-existent-episode",
      }),
    ).toThrow(NotFoundError);
  });
});
