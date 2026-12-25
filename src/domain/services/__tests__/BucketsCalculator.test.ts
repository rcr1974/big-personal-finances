import { describe, expect, it } from "vitest";
import { createAccount } from "@/domain/entities/Account";
import { createBucketTarget } from "@/domain/entities/BucketTarget";
import { createVehicle } from "@/domain/entities/Vehicle";
import { BucketsCalculator } from "@/domain/services/BucketsCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { BucketsOverviewResponseSchema } from "@/shared/contracts/buckets.contract";
import {
  USER_ID,
  NOW_ISO,
  ACC_1_ID,
  ACC_2_ID,
  ACC_3_ID,
  VEH_1_ID,
  VEH_2_ID,
  VEH_3_ID,
  VEH_4_ID,
} from "./fixtures/buckets-calculator.fixtures";

describe("BucketsCalculator (asignación, rebalanceo y KID)", () => {
  it("devuelve estado vacío determinista con defaults 15/35/40/10% ±5% cuando no hay activos", () => {
    const result = BucketsCalculator.calculateOverview({
      accounts: [],
      flows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      bucketTargets: [],
      asOfMonth: YearMonth.of(2026, 4),
    });

    const parsed = BucketsOverviewResponseSchema.parse(result);
    expect(parsed.asOfMonth).toBe("2026-04");
    expect(parsed.hasData).toBe(false);
    expect(parsed.hasCustomTargets).toBe(false);
    expect(parsed.kpis).toEqual({
      totalPositiveAssetsCents: 0,
      activeAccountsCount: 0,
      activeVehiclesCount: 0,
      rebalanceRequiredCount: 0,
      maxAbsDeviationBucketKey: null,
      maxAbsDeviationBps: null,
      weightedKidHundredths: null,
      kidCoverageBps: 0,
      unassignedAssetsCount: 0,
      unassignedValueCents: 0,
      missingKidAssetsCount: 0,
      ytdYear: 2026,
      ytdReturnBps: null,
      ytdGainLossCents: 0,
    });
    expect(parsed.buckets.map((b) => b.bucketKey)).toEqual([
      "safety_liquidity",
      "defensive_income",
      "liquid_growth",
      "alternatives_illiquid",
    ]);
    expect(parsed.buckets.map((b) => b.targetBps)).toEqual([
      1500, 3500, 4000, 1000,
    ]);
    expect(parsed.buckets.every((b) => b.toleranceBps === 500)).toBe(true);
    expect(parsed.buckets.every((b) => b.status === "on_target")).toBe(true);
    expect(parsed.unassigned).toEqual({
      valueCents: 0,
      shareBps: 0,
      assetsCount: 0,
      assets: [],
    });
    expect(parsed.allAssignableAssets).toEqual([]);
    expect(parsed.annualPerformance).toEqual([]);
  });

  it("calcula con precisión exacta al céntimo y bps las cifras de referencia de Spec 16, ajuste sugerido y KID ponderado", () => {
    const accSafety = createAccount({
      id: ACC_1_ID,
      userId: USER_ID,
      name: "Cuenta Seguridad",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 12_762_692,
      startMonth: "2026-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso: NOW_ISO,
    });
    const vehDefensive = createVehicle({
      id: VEH_1_ID,
      userId: USER_ID,
      name: "Fondo Renta Fija Corto Plazo",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 9_348_291,
      startMonth: "2026-01",
      bucketKey: "defensive_income",
      kidRiskLevel: 2,
      nowIso: NOW_ISO,
    });
    const vehGrowthA = createVehicle({
      id: VEH_2_ID,
      userId: USER_ID,
      name: "Vanguard Global Stock",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 20_000_000,
      startMonth: "2026-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 4,
      nowIso: NOW_ISO,
    });
    const vehGrowthB = createVehicle({
      id: VEH_3_ID,
      userId: USER_ID,
      name: "ETF Small Cap",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 6_225_984,
      startMonth: "2026-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 6,
      nowIso: NOW_ISO,
    });
    const vehAlt = createVehicle({
      id: VEH_4_ID,
      userId: USER_ID,
      name: "Plan Pensiones Alternativo",
      type: "pension_plan",
      institution: "Indexa Capital",
      initialValueCents: 1_926_510,
      startMonth: "2026-01",
      bucketKey: "alternatives_illiquid",
      kidRiskLevel: null,
      nowIso: NOW_ISO,
    });

    const result = BucketsOverviewResponseSchema.parse(
      BucketsCalculator.calculateOverview({
        accounts: [accSafety],
        flows: [],
        vehicles: [vehDefensive, vehGrowthA, vehGrowthB, vehAlt],
        valuations: [],
        transactions: [],
        bucketTargets: [],
        asOfMonth: YearMonth.of(2026, 4),
      }),
    );

    expect(result.hasData).toBe(true);
    expect(result.hasCustomTargets).toBe(false);
    expect(result.kpis.totalPositiveAssetsCents).toBe(50_263_477);
    expect(result.kpis.activeAccountsCount).toBe(1);
    expect(result.kpis.activeVehiclesCount).toBe(4);
    expect(result.kpis.rebalanceRequiredCount).toBe(4);
    expect(result.kpis.maxAbsDeviationBucketKey).toBe("defensive_income");
    expect(result.kpis.maxAbsDeviationBps).toBe(-1640);
    expect(result.kpis.weightedKidHundredths).toBe(281);
    expect(result.kpis.kidCoverageBps).toBe(9617);
    expect(result.kpis.unassignedAssetsCount).toBe(0);
    expect(result.kpis.unassignedValueCents).toBe(0);
    expect(result.kpis.missingKidAssetsCount).toBe(1);

    const [b1, b2, b3, b4] = result.buckets;
    expect(b1).toMatchObject({
      bucketKey: "safety_liquidity",
      order: 1,
      actualValueCents: 12_762_692,
      actualBps: 2539,
      targetBps: 1500,
      toleranceBps: 500,
      deviationBps: 1039,
      targetValueCents: 7_539_522,
      suggestedAdjustmentCents: -5_223_170,
      status: "rebalance_required",
      weightedKidHundredths: 0,
      kidCoverageBps: 10000,
      assetsCount: 1,
    });
    expect(b2).toMatchObject({
      bucketKey: "defensive_income",
      order: 2,
      actualValueCents: 9_348_291,
      actualBps: 1860,
      targetBps: 3500,
      toleranceBps: 500,
      deviationBps: -1640,
      targetValueCents: 17_592_217,
      suggestedAdjustmentCents: 8_243_926,
      status: "rebalance_required",
      weightedKidHundredths: 200,
      kidCoverageBps: 10000,
      assetsCount: 1,
    });
    expect(b3).toMatchObject({
      bucketKey: "liquid_growth",
      order: 3,
      actualValueCents: 26_225_984,
      actualBps: 5218,
      targetBps: 4000,
      toleranceBps: 500,
      deviationBps: 1218,
      targetValueCents: 20_105_391,
      suggestedAdjustmentCents: -6_120_593,
      status: "rebalance_required",
      weightedKidHundredths: 447,
      kidCoverageBps: 10000,
      assetsCount: 2,
    });
    expect(b4).toMatchObject({
      bucketKey: "alternatives_illiquid",
      order: 4,
      actualValueCents: 1_926_510,
      actualBps: 383,
      targetBps: 1000,
      toleranceBps: 500,
      deviationBps: -617,
      targetValueCents: 5_026_348,
      suggestedAdjustmentCents: 3_099_838,
      status: "rebalance_required",
      weightedKidHundredths: null,
      kidCoverageBps: 0,
      assetsCount: 1,
    });
  });

  it("incluye activos Sin asignar en el denominador, excluye saldos negativos y archivados y respeta la frontera exacta de tolerancia", () => {
    const accAssigned = createAccount({
      id: ACC_1_ID,
      userId: USER_ID,
      name: "Cuenta Liquidez",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 200_000,
      startMonth: "2026-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso: NOW_ISO,
    });
    const accNegative = createAccount({
      id: ACC_2_ID,
      userId: USER_ID,
      name: "Cuenta Descubierto",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: -50_000,
      startMonth: "2026-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso: NOW_ISO,
    });
    const accZero = createAccount({
      id: ACC_3_ID,
      userId: USER_ID,
      name: "Cuenta Vacía",
      institution: "ING",
      type: "savings",
      initialBalanceCents: 0,
      startMonth: "2026-01",
      bucketKey: null,
      kidRiskLevel: null,
      nowIso: NOW_ISO,
    });
    const vehUnassigned = createVehicle({
      id: VEH_1_ID,
      userId: USER_ID,
      name: "Fondo Sin Cubo",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 800_000,
      startMonth: "2026-01",
      bucketKey: null,
      kidRiskLevel: 5,
      nowIso: NOW_ISO,
    });
    const vehArchived = {
      ...createVehicle({
        id: VEH_2_ID,
        userId: USER_ID,
        name: "Fondo Archivado",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-01",
        bucketKey: "liquid_growth",
        kidRiskLevel: 4,
        nowIso: NOW_ISO,
      }),
      archivedAt: "2026-02-15T10:00:00.000Z",
    };

    // Objetivos custom: safety_liquidity 15% ± 5% -> actual 20% => |+500| === 500 => on_target!
    const targets = [
      createBucketTarget({
        id: "33333333-3333-4333-8333-333333333331",
        userId: USER_ID,
        bucketKey: "safety_liquidity",
        targetBps: 1500,
        toleranceBps: 500,
        updatedAt: NOW_ISO,
      }),
      createBucketTarget({
        id: "33333333-3333-4333-8333-333333333332",
        userId: USER_ID,
        bucketKey: "defensive_income",
        targetBps: 3500,
        toleranceBps: 500,
        updatedAt: NOW_ISO,
      }),
      createBucketTarget({
        id: "33333333-3333-4333-8333-333333333333",
        userId: USER_ID,
        bucketKey: "liquid_growth",
        targetBps: 4000,
        toleranceBps: 500,
        updatedAt: NOW_ISO,
      }),
      createBucketTarget({
        id: "33333333-3333-4333-8333-333333333334",
        userId: USER_ID,
        bucketKey: "alternatives_illiquid",
        targetBps: 1000,
        toleranceBps: 500,
        updatedAt: NOW_ISO,
      }),
    ];

    const result = BucketsOverviewResponseSchema.parse(
      BucketsCalculator.calculateOverview({
        accounts: [accAssigned, accNegative, accZero],
        flows: [],
        vehicles: [vehUnassigned, vehArchived],
        valuations: [],
        transactions: [],
        bucketTargets: targets,
        asOfMonth: YearMonth.of(2026, 4),
      }),
    );

    expect(result.hasCustomTargets).toBe(true);
    // Denominador = 200_000 + 800_000 = 1_000_000 (excluye negativo, cero y archivado)
    expect(result.kpis.totalPositiveAssetsCents).toBe(1_000_000);
    expect(result.buckets[0]?.actualValueCents).toBe(200_000);
    expect(result.buckets[0]?.actualBps).toBe(2000);
    expect(result.buckets[0]?.deviationBps).toBe(500);
    expect(result.buckets[0]?.status).toBe("on_target");
    // Unassigned = 800_000 (80,00%)
    expect(result.unassigned.valueCents).toBe(800_000);
    expect(result.unassigned.shareBps).toBe(8000);
    expect(result.unassigned.assetsCount).toBe(1);
    expect(result.kpis.unassignedAssetsCount).toBe(1);
    expect(result.kpis.unassignedValueCents).toBe(800_000);
    // KID global incluye activos unassigned con KID informado: (200k*0 + 800k*500)/1M = 400
    expect(result.kpis.weightedKidHundredths).toBe(400);
    expect(result.kpis.kidCoverageBps).toBe(10000);
    expect(result.kpis.missingKidAssetsCount).toBe(0);
    // allAssignableAssets contiene los 4 activos no archivados (incluyendo cuenta vacía y negativa)
    expect(result.allAssignableAssets).toHaveLength(4);
    expect(
      result.allAssignableAssets.some((a) => a.id === VEH_2_ID),
    ).toBe(false);
    expect(
      result.allAssignableAssets.find((a) => a.id === ACC_2_ID)?.shareBps,
    ).toBe(0);
  });
});
