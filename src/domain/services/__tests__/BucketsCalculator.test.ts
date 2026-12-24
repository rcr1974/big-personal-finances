import { describe, expect, it } from "vitest";
import { createAccount } from "@/domain/entities/Account";
import { createBucketTarget } from "@/domain/entities/BucketTarget";
import { createCapitalTransaction } from "@/domain/entities/CapitalTransaction";
import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { createValuation } from "@/domain/entities/Valuation";
import { createVehicle } from "@/domain/entities/Vehicle";
import { BucketsCalculator } from "@/domain/services/BucketsCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { BucketsOverviewResponseSchema } from "@/shared/contracts/buckets.contract";

const USER_ID = "user-test";
const NOW_ISO = "2026-04-15T10:00:00.000Z";

const ACC_1_ID = "11111111-1111-4111-8111-111111111111";
const ACC_2_ID = "11111111-1111-4111-8111-111111111112";
const ACC_3_ID = "11111111-1111-4111-8111-111111111113";
const VEH_1_ID = "22222222-2222-4222-8222-222222222221";
const VEH_2_ID = "22222222-2222-4222-8222-222222222222";
const VEH_3_ID = "22222222-2222-4222-8222-222222222223";
const VEH_4_ID = "22222222-2222-4222-8222-222222222224";
const VEH_5_ID = "22222222-2222-4222-8222-222222222225";

describe("BucketsCalculator", () => {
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

  it("calcula rendimiento anual Modified Dietz en BigInt: compras/ventas, traspasos switch entre cubos, cuentas sin plusvalía, YTD y N/D", () => {
    // Escenario multi-año (2025 completo + 2026 YTD hasta abril, M=4):
    // 1. Cuenta en safety_liquidity desde 2025-01 con saldo inicial 10.000 €, recibe nómina (+3.000 €/mes - 2.000 € gasto = +1.000 € ahorro en 2025-06)
    //    -> Gain debe ser estrictamente 0 € y returnBps = 0 (0,00%), jamás contar nómina como rentabilidad.
    const accSafety = createAccount({
      id: ACC_1_ID,
      userId: USER_ID,
      name: "Cuenta Nómina",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 1_000_000,
      startMonth: "2025-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso: NOW_ISO,
    });

    const flow2025Jun = createMonthlyFlow({
      id: "44444444-4444-4444-8444-444444444441",
      userId: USER_ID,
      accountId: ACC_1_ID,
      yearMonth: "2025-06",
      incomeCents: 300_000,
      expenseCents: 200_000,
      adjustmentCents: 0,
      isClosed: true,
      nowIso: NOW_ISO,
    });
    const flow2025Dec = createMonthlyFlow({
      id: "44444444-4444-4444-8444-444444444442",
      userId: USER_ID,
      accountId: ACC_1_ID,
      yearMonth: "2025-12",
      incomeCents: 0,
      expenseCents: 0,
      adjustmentCents: 0,
      isClosed: true,
      nowIso: NOW_ISO,
    });

    // 2. Vehículo en defensive_income desde 2025-01 con valor inicial 10.000 €, cierre 2025-12 en 10.500 € (+500 €, +5,00%).
    //    En 2026-02 (m=2 de M=4), traspasa (switch) 4.000 € hacia vehGrowth (liquid_growth).
    //    En 2026-04: vehDefensive vale 6.700 € -> Gain 2026 = 6700 - 10500 - (-4000) = +200 €.
    //    Base ponderada 2026 (escala 2*M = 8): 10500*8 + (-4000)*(2*(4-2)+1=5) = 84000 - 20000 = 64000 (en € -> 6_400_000_000? en céntimos: 6_400_000)
    //    returnBps = round(20_000 * 10000 * 8 / 6_400_000) = round(1600000000 / 6400000) = 250 bps (+2,50%).
    const vehDefensive = createVehicle({
      id: VEH_1_ID,
      userId: USER_ID,
      name: "Fondo Defensivo",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2025-01",
      bucketKey: "defensive_income",
      kidRiskLevel: 2,
      nowIso: NOW_ISO,
    });

    // 3. Vehículo en liquid_growth nacido en 2026-02 con initialValueCents = 0 € (recibe el switch de 4.000 € en 2026-02).
    //    En 2025 no existe -> celda 2025 de liquid_growth es N/D (returnBps: null).
    //    En 2026-04 vale 4.400 € -> Gain 2026 = 4400 - 0 - 4000 = +400 €.
    //    Base ponderada 2026 (escala 8): 400_000 * 5 = 2_000_000.
    //    returnBps = round(40_000 * 10000 * 8 / 2_000_000) = 1600 bps (+16,00%).
    const vehGrowth = createVehicle({
      id: VEH_2_ID,
      userId: USER_ID,
      name: "Fondo Crecimiento",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-02",
      bucketKey: "liquid_growth",
      kidRiskLevel: 5,
      nowIso: NOW_ISO,
    });

    // 4. Vehículo en alternatives_illiquid: activo en 2025 (inicial 5.000 €), liquidado totalmente en 2025-07 por 5.500 € (archivedAt 2025-07-20).
    //    Gain 2025 = 0 - 0 - (5000 - 5500) = +500 €.
    //    Base ponderada 2025 (M=12, escala 24): 500_000*24 + (-550_000)*(2*(12-7)+1=11) = 12_000_000 - 6_050_000 = 5_950_000.
    //    returnBps 2025 = round(50_000 * 10000 * 24 / 5_950_000) = round(2016.8067...) = 2017 bps (+20,17%).
    //    En 2026: ya archivado a 0 € -> Gain 0, returnBps = null (N/D).
    const vehAltLiquidated = {
      ...createVehicle({
        id: VEH_5_ID,
        userId: USER_ID,
        name: "Fondo Liquidado 2025",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2025-01",
        bucketKey: "alternatives_illiquid",
        kidRiskLevel: 4,
        nowIso: NOW_ISO,
      }),
      archivedAt: "2025-07-20T10:00:00.000Z",
    };

    const valuations = [
      createValuation({
        id: "55555555-5555-4555-8555-555555555551",
        userId: USER_ID,
        vehicleId: VEH_1_ID,
        yearMonth: "2025-12",
        totalValueCents: 1_050_000,
        nowIso: NOW_ISO,
      }),
      createValuation({
        id: "55555555-5555-4555-8555-555555555552",
        userId: USER_ID,
        vehicleId: VEH_1_ID,
        yearMonth: "2026-04",
        totalValueCents: 670_000,
        nowIso: NOW_ISO,
      }),
      createValuation({
        id: "55555555-5555-4555-8555-555555555553",
        userId: USER_ID,
        vehicleId: VEH_2_ID,
        yearMonth: "2026-04",
        totalValueCents: 440_000,
        nowIso: NOW_ISO,
      }),
      createValuation({
        id: "55555555-5555-4555-8555-555555555554",
        userId: USER_ID,
        vehicleId: VEH_5_ID,
        yearMonth: "2025-07",
        totalValueCents: 0,
        nowIso: NOW_ISO,
      }),
    ];

    const transactions = [
      createCapitalTransaction({
        id: "66666666-6666-4666-8666-666666666661",
        userId: USER_ID,
        date: "2025-07-15",
        type: "sell",
        sourceVehicleId: VEH_5_ID,
        targetAccountId: ACC_1_ID,
        amountCents: 550_000,
        isFullLiquidation: true,
        nowIso: NOW_ISO,
      }),
      createCapitalTransaction({
        id: "66666666-6666-4666-8666-666666666662",
        userId: USER_ID,
        date: "2026-02-10",
        type: "switch",
        sourceVehicleId: VEH_1_ID,
        targetVehicleId: VEH_2_ID,
        amountCents: 400_000,
        nowIso: NOW_ISO,
      }),
    ];

    const result = BucketsOverviewResponseSchema.parse(
      BucketsCalculator.calculateOverview({
        accounts: [accSafety],
        flows: [flow2025Jun, flow2025Dec],
        vehicles: [vehDefensive, vehGrowth, vehAltLiquidated],
        valuations,
        transactions,
        bucketTargets: [],
        asOfMonth: YearMonth.of(2026, 4),
      }),
    );

    // Dos filas en orden descendente: 2026 (YTD) y 2025 (histórico)
    expect(result.annualPerformance).toHaveLength(2);
    const [row2026, row2025] = result.annualPerformance;

    expect(row2026?.year).toBe(2026);
    expect(row2026?.isYtd).toBe(true);
    expect(row2026?.asOfMonth).toBe("2026-04");

    // 2026 Cubo 1 (solo cuenta bancaria): Gain 0, returnBps 0 (0,00%), saldo final = 1M + 100k + 550k = 1_650_000
    expect(row2026?.byBucket.safety_liquidity).toMatchObject({
      gainLossCents: 0,
      returnBps: 0,
      endingValueCents: 1_650_000,
    });
    // 2026 Cubo 2 (salida por switch): +200 € (+2,50%)
    expect(row2026?.byBucket.defensive_income).toMatchObject({
      gainLossCents: 20_000,
      returnBps: 250,
      endingValueCents: 670_000,
      hasEstimatedValues: false,
    });
    // 2026 Cubo 3 (entrada por switch): +400 € (+16,00%)
    expect(row2026?.byBucket.liquid_growth).toMatchObject({
      gainLossCents: 40_000,
      returnBps: 1600,
      endingValueCents: 440_000,
      hasEstimatedValues: false,
    });
    // 2026 Cubo 4 (ya liquidado en 2025): N/D
    expect(row2026?.byBucket.alternatives_illiquid).toEqual({
      gainLossCents: 0,
      returnBps: null,
      endingValueCents: 0,
      hasEstimatedValues: false,
    });
    // 2026 Unassigned (sin activos): N/D
    expect(row2026?.byBucket.unassigned).toEqual({
      gainLossCents: 0,
      returnBps: null,
      endingValueCents: 0,
      hasEstimatedValues: false,
    });
    // 2026 Total: Gain = 0 + 20_000 + 40_000 = 60_000.
    // Capital base total 2026 (escala 8):
    //   V_start (2025-12): acc(1_650_000) + vehDef(1_050_000) = 2_700_000 -> * 8 = 21_600_000.
    //   Switch 2026-02 (-400_000 + 400_000 = 0): estrictamente neutro en total!
    //   returnBps total = round(60_000 * 10000 * 8 / 21_600_000) = round(222.222...) = 222 bps (+2,22%).
    expect(row2026?.total).toMatchObject({
      gainLossCents: 60_000,
      returnBps: 222,
      endingValueCents: 2_760_000,
    });
    expect(result.kpis.ytdYear).toBe(2026);
    expect(result.kpis.ytdGainLossCents).toBe(60_000);
    expect(result.kpis.ytdReturnBps).toBe(222);

    // 2025 (histórico completo, M=12)
    expect(row2025?.year).toBe(2025);
    expect(row2025?.isYtd).toBe(false);
    expect(row2025?.asOfMonth).toBe("2025-12");
    expect(row2025?.byBucket.safety_liquidity).toMatchObject({
      gainLossCents: 0,
      returnBps: 0,
      endingValueCents: 1_650_000,
      hasEstimatedValues: false,
    });
    expect(row2025?.byBucket.defensive_income).toMatchObject({
      gainLossCents: 50_000,
      returnBps: 500,
      endingValueCents: 1_050_000,
      hasEstimatedValues: false,
    });
    expect(row2025?.byBucket.liquid_growth).toEqual({
      gainLossCents: 0,
      returnBps: null,
      endingValueCents: 0,
      hasEstimatedValues: false,
    });
    expect(row2025?.byBucket.alternatives_illiquid).toMatchObject({
      gainLossCents: 50_000,
      returnBps: 2017,
      endingValueCents: 0,
      hasEstimatedValues: false,
    });
    // 2025 Total: Gain = 50_000 + 50_000 = 100_000.
    // Capital base total 2025 (escala 24):
    //   Initials in 2025-01 (peso 24): acc(1_000_000) + vehDef(1_000_000) + vehAlt(500_000) = 2_500_000 * 24 = 60_000_000.
    //   2025-06 (peso 2*(12-6)+1 = 13): ahorro cuenta +100_000 * 13 = +1_300_000.
    //   2025-07 (peso 2*(12-7)+1 = 11): sell vehAlt (-550_000) + ingreso a accSafety (+550_000) = 0 (neutro en total!).
    //   Total base = 61_300_000.
    //   returnBps = round(100_000 * 10000 * 24 / 61_300_000) = round(391.5171...) = 392 bps (+3,92%).
    expect(row2025?.total).toMatchObject({
      gainLossCents: 100_000,
      returnBps: 392,
      endingValueCents: 2_700_000,
      hasEstimatedValues: false,
    });
  });

  it("calcula correctamente Modified Dietz con compra a mitad de año en un vehículo sin cuentas", () => {
    // 2025: valor inicial 10.000 € en 2025-01 (peso 24), compra +10.000 € en 2025-07 (m=7, peso 11).
    // Valor final 2025-12: 22.000 € -> Gain = 22000 - 0 - (10000 + 10000) = +2.000 €.
    // Base ponderada (escala 24): 1_000_000*24 + 1_000_000*11 = 35_000_000.
    // returnBps = round(200_000 * 10000 * 24 / 35_000_000) = round(1371.4285...) = 1371 bps (+13,71%).
    const veh = createVehicle({
      id: VEH_1_ID,
      userId: USER_ID,
      name: "ETF Global",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 1_000_000,
      startMonth: "2025-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 4,
      nowIso: NOW_ISO,
    });
    const buyTx = createCapitalTransaction({
      id: "66666666-6666-4666-8666-666666666670",
      userId: USER_ID,
      date: "2025-07-10",
      type: "buy",
      sourceAccountId: ACC_1_ID,
      targetVehicleId: VEH_1_ID,
      amountCents: 1_000_000,
      nowIso: NOW_ISO,
    });
    const val2025 = createValuation({
      id: "55555555-5555-4555-8555-555555555570",
      userId: USER_ID,
      vehicleId: VEH_1_ID,
      yearMonth: "2025-12",
      totalValueCents: 2_200_000,
      nowIso: NOW_ISO,
    });

    const result = BucketsOverviewResponseSchema.parse(
      BucketsCalculator.calculateOverview({
        accounts: [],
        flows: [],
        vehicles: [veh],
        valuations: [val2025],
        transactions: [buyTx],
        bucketTargets: [],
        asOfMonth: YearMonth.of(2025, 12),
      }),
    );

    expect(result.annualPerformance).toHaveLength(1);
    expect(result.annualPerformance[0]?.byBucket.liquid_growth).toEqual({
      gainLossCents: 200_000,
      returnBps: 1371,
      endingValueCents: 2_200_000,
      hasEstimatedValues: false,
    });
    expect(result.annualPerformance[0]?.total).toEqual({
      gainLossCents: 200_000,
      returnBps: 1371,
      endingValueCents: 2_200_000,
      hasEstimatedValues: false,
    });
  });

  it("devuelve hasData: false si solo hay saldos negativos, ceros o archivados, ignora cuentas con startMonth futuro y marca hasEstimatedValues por arrastre", () => {
    const accNeg = createAccount({
      id: ACC_1_ID,
      userId: USER_ID,
      name: "Cuenta Negativa",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: -20_000,
      startMonth: "2026-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso: NOW_ISO,
    });
    const accFuture = createAccount({
      id: ACC_2_ID,
      userId: USER_ID,
      name: "Cuenta Futura",
      institution: "ING",
      type: "savings",
      initialBalanceCents: 500_000,
      startMonth: "2026-06",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso: NOW_ISO,
    });

    const emptyPositive = BucketsOverviewResponseSchema.parse(
      BucketsCalculator.calculateOverview({
        accounts: [accNeg, accFuture],
        flows: [],
        vehicles: [],
        valuations: [],
        transactions: [],
        bucketTargets: [],
        asOfMonth: YearMonth.of(2026, 4),
      }),
    );

    expect(emptyPositive.hasData).toBe(false);
    expect(emptyPositive.kpis.totalPositiveAssetsCents).toBe(0);
    expect(emptyPositive.kpis.maxAbsDeviationBucketKey).toBeNull();
    expect(emptyPositive.kpis.maxAbsDeviationBps).toBeNull();
    expect(emptyPositive.buckets.every((b) => b.status === "on_target")).toBe(
      true,
    );

    // Vehículo con última valoración en 2026-02 (arrastre en 2026-04 -> isEstimated: true)
    const vehCarried = createVehicle({
      id: VEH_1_ID,
      userId: USER_ID,
      name: "Fondo Arrastrado",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2026-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 4,
      nowIso: NOW_ISO,
    });
    const valFeb = createValuation({
      id: "55555555-5555-4555-8555-555555555599",
      userId: USER_ID,
      vehicleId: VEH_1_ID,
      yearMonth: "2026-02",
      totalValueCents: 1_060_000,
      nowIso: NOW_ISO,
    });

    const carriedResult = BucketsOverviewResponseSchema.parse(
      BucketsCalculator.calculateOverview({
        accounts: [],
        flows: [],
        vehicles: [vehCarried],
        valuations: [valFeb],
        transactions: [],
        bucketTargets: [],
        asOfMonth: YearMonth.of(2026, 4),
      }),
    );

    expect(carriedResult.buckets[2]?.assets[0]?.isEstimated).toBe(true);
    expect(
      carriedResult.annualPerformance[0]?.byBucket.liquid_growth
        .hasEstimatedValues,
    ).toBe(true);
    expect(carriedResult.annualPerformance[0]?.total.hasEstimatedValues).toBe(
      true,
    );
  });
});
