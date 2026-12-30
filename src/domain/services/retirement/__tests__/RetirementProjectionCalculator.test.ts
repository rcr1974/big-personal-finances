import { describe, expect, it } from "vitest";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import {
  EvaluateRetirementResponseSchema,
  type RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import type { RetirementPatrimonialSnapshot } from "../retirement-defaults";
import { resolveStressStatus } from "../retirement-diagnostic";
import { RetirementProjectionCalculator } from "../RetirementProjectionCalculator";

const DEFAULT_SNAPSHOT: RetirementPatrimonialSnapshot = {
  initialLiquidCapitalCents: 20_000_000, // 200.000 €
  initialLiquidCostBasisCents: 15_000_000, // 150.000 € (25 % plusvalía latente)
  safetyBucketCents: 4_800_000, // 48.000 €
  illiquidAssetsCents: 5_000_000, // 50.000 €
  initialIlliquidCostBasisCents: 4_000_000, // 40.000 €
  totalCashAccountsCents: 4_800_000,
  pensionPlansInLiquidCents: 0,
  exposure: {
    safetyLiquidityCents: 4_800_000,
    defensiveIncomeCents: 5_200_000,
    liquidGrowthCents: 10_000_000,
    alternativesIlliquidCents: 5_000_000,
    unassignedAccountsCents: 0,
    unassignedVehiclesCents: 0,
  },
};

function makeScenario(
  overrides: Partial<RetirementScenarioParamsDto> = {},
): RetirementScenarioParamsDto {
  return {
    name: "Escenario prueba",
    isDefault: true,
    currentAge: 45,
    targetRetirementAge: 58,
    horizonAge: 92,
    initialLiquidCapitalCents: null,
    includeIlliquidAssets: false,
    monthlyContributionCents: 120_000, // 1.200 €/mes
    monthlyRetirementExpenseCents: 240_000, // 2.400 €/mes
    publicPensionMonthlyNetCents: 195_650, // 1.956,50 €/mes
    publicPensionStartAge: 65,
    marketProfile: "base",
    customRealReturnBps: null,
    withdrawalTaxRateBps: 1900,
    referenceInflationBps: 200,
    events: [],
    ...overrides,
  };
}

describe("RetirementProjectionCalculator", () => {
  it("proyecta acumulación pura y retiro estable sin años puente cuando la pensión inicia en el retiro", () => {
    const scenario = makeScenario({
      targetRetirementAge: 65,
      publicPensionStartAge: 65,
      monthlyRetirementExpenseCents: 220_000,
      publicPensionMonthlyNetCents: 200_000,
    });

    const response = RetirementProjectionCalculator.evaluate({
      asOfMonth: YearMonth.parse("2026-03"),
      scenarioA: scenario,
      scenarioB: null,
      snapshot: DEFAULT_SNAPSHOT,
    });

    expect(() => EvaluateRetirementResponseSchema.parse(response)).not.toThrow();
    expect(response.projectionB).toBeNull();
    expect(response.comparisonDelta).toBeNull();

    const proj = response.projectionA;
    // 45..92 inclusive = 48 años
    expect(proj.annualSeries).toHaveLength(48);
    expect(proj.annualSeries[0]?.age).toBe(45);
    expect(proj.annualSeries[0]?.phase).toBe("accumulation");
    expect(proj.annualSeries[20]?.age).toBe(65);
    expect(proj.annualSeries[20]?.phase).toBe("pension");
    expect(proj.bridgeYearsCount).toBe(0);
    expect(proj.peakSwrBridgeBps).toBeNull();
    expect(proj.isSustainable).toBe(true);
    expect(proj.depletionAge).toBeNull();
    expect(proj.diagnostic.solvency.status).toBe("surplus");
    expect(proj.diagnostic.solvency.levers).toBeNull();
    expect(proj.diagnostic.bridgeLiquidity.status).toBe("not_applicable");
    expect(proj.capitalAtRetirementCents).toBe(
      proj.annualSeries[20]?.startingCapitalCents,
    );
  });

  it("modela años puente con paro no indexado, convenio indexado IPC, evento puntual y cobertura Cubo 1", () => {
    const scenario = makeScenario({
      events: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          name: "Prestación por desempleo",
          kind: "income",
          frequency: "monthly",
          templateKey: "unemployment",
          amountCents: 110_000,
          startAge: 58,
          endAge: 60, // 2 años: edades 58 y 59
          isInflationIndexed: false,
        },
        {
          id: "00000000-0000-4000-8000-000000000002",
          name: "Convenio Especial SS",
          kind: "expense",
          frequency: "monthly",
          templateKey: "ss_special_agreement",
          amountCents: 45_000,
          startAge: 60,
          endAge: 65, // 5 años: edades 60..64
          isInflationIndexed: true,
        },
        {
          id: "00000000-0000-4000-8000-000000000003",
          name: "Indemnización puntual",
          kind: "income",
          frequency: "one_time",
          templateKey: "lump_sum",
          amountCents: 1_500_000,
          startAge: 58,
          endAge: null,
          isInflationIndexed: true,
        },
      ],
    });

    const proj = RetirementProjectionCalculator.projectScenario({
      scenario,
      snapshot: DEFAULT_SNAPSHOT,
    });

    // Puente: 58..64 -> 7 años
    expect(proj.bridgeYearsCount).toBe(7);

    const age58 = proj.annualSeries.find((p) => p.age === 58);
    const age59 = proj.annualSeries.find((p) => p.age === 59);
    const age60 = proj.annualSeries.find((p) => p.age === 60);
    const age65 = proj.annualSeries.find((p) => p.age === 65);

    expect(age58?.phase).toBe("bridge");
    expect(age60?.phase).toBe("bridge");
    expect(age65?.phase).toBe("pension");
    expect(age65?.annualPensionCents).toBe(195_650 * 12);

    // A los 58 años: paro no indexado erosionado 13 años (85_034 * 12 = 1_020_408) + 1_500_000 puntual
    expect(age58?.annualEventsNetCents).toBe(85_034 * 12 + 1_500_000);
    // A los 59 años: paro no indexado erosionado 14 años (< año 58)
    expect(age59?.annualEventsNetCents).toBeLessThan(85_034 * 12);
    // A los 60 años: convenio indexado exacto (-45_000 * 12 = -540_000), paro ya terminó
    expect(age60?.annualEventsNetCents).toBe(-540_000);
    // A los 65 años: convenio ya terminó (rango exclusivo en endAge)
    expect(age65?.annualEventsNetCents).toBe(0);

    expect(proj.peakSwrBridgeBps).not.toBeNull();
    expect(proj.peakSwrPostPensionBps).not.toBeNull();
    expect(proj.peakSwrBridgeBps ?? 0).toBeGreaterThan(
      proj.peakSwrPostPensionBps ?? 0,
    );

    // Semáforo de Cubo 1: strong (>= 24m), moderate (12-23,9m), insufficient (< 12m)
    const strongProj = RetirementProjectionCalculator.projectScenario({
      scenario,
      snapshot: { ...DEFAULT_SNAPSHOT, safetyBucketCents: 10_000_000 },
    });
    expect(strongProj.diagnostic.bridgeLiquidity.status).toBe("strong");
    expect(
      strongProj.diagnostic.bridgeLiquidity.coveredMonthsTenths ?? 0,
    ).toBeGreaterThanOrEqual(240);

    const moderateProj = RetirementProjectionCalculator.projectScenario({
      scenario,
      snapshot: { ...DEFAULT_SNAPSHOT, safetyBucketCents: 3_500_000 },
    });
    expect(moderateProj.diagnostic.bridgeLiquidity.status).toBe("moderate");

    const insufficientProj = RetirementProjectionCalculator.projectScenario({
      scenario,
      snapshot: { ...DEFAULT_SNAPSHOT, safetyBucketCents: 1_000_000 },
    });
    expect(insufficientProj.diagnostic.bridgeLiquidity.status).toBe(
      "insufficient",
    );
  });

  it("aplica retención del 19 % únicamente sobre la fracción de plusvalía latente y 0 € si no hay ganancia", () => {
    // Caso 1: capital === costBasis y rentabilidad 0 % -> 0 € de impuesto
    const noGainSnapshot: RetirementPatrimonialSnapshot = {
      ...DEFAULT_SNAPSHOT,
      initialLiquidCapitalCents: 30_000_000,
      initialLiquidCostBasisCents: 30_000_000,
    };
    const zeroReturnScenario = makeScenario({
      currentAge: 65,
      targetRetirementAge: 65,
      horizonAge: 75,
      monthlyContributionCents: 0,
      monthlyRetirementExpenseCents: 200_000,
      publicPensionMonthlyNetCents: 100_000,
      publicPensionStartAge: 65,
      marketProfile: "custom",
      customRealReturnBps: 0,
      withdrawalTaxRateBps: 1900,
    });

    const noGainProj = RetirementProjectionCalculator.projectScenario({
      scenario: zeroReturnScenario,
      snapshot: noGainSnapshot,
    });
    expect(noGainProj.totalEstimatedTaxCents).toBe(0);

    // Caso 2: 50 % de plusvalía latente (300k capital, 150k costBasis) con 0 % rentabilidad
    const halfGainSnapshot: RetirementPatrimonialSnapshot = {
      ...DEFAULT_SNAPSHOT,
      initialLiquidCapitalCents: 30_000_000,
      initialLiquidCostBasisCents: 15_000_000,
    };
    const taxedProj = RetirementProjectionCalculator.projectScenario({
      scenario: zeroReturnScenario,
      snapshot: halfGainSnapshot,
    });
    const taxFreeProj = RetirementProjectionCalculator.projectScenario({
      scenario: { ...zeroReturnScenario, withdrawalTaxRateBps: 0 },
      snapshot: halfGainSnapshot,
    });

    expect(taxedProj.totalEstimatedTaxCents).toBeGreaterThan(0);
    // Impuesto debe ser aprox. 9,5 % sobre rescates brutos (muy inferior al 19 % del total)
    const totalGross = taxedProj.annualSeries.reduce(
      (sum, row) => sum + row.annualGrossWithdrawalCents,
      0,
    );
    expect(taxedProj.totalEstimatedTaxCents).toBeLessThan(
      Math.round(totalGross * 0.12),
    );
    expect(taxFreeProj.totalEstimatedTaxCents).toBe(0);
    expect(taxFreeProj.finalCapitalCents).toBeGreaterThan(
      taxedProj.finalCapitalCents,
    );
    // Coste base disminuye proporcionalmente con los rescates
    const lastRow = taxedProj.annualSeries.at(-1);
    expect(lastRow?.endingCostBasisCents ?? 0).toBeLessThan(15_000_000);
    expect(lastRow?.endingCostBasisCents ?? 0).toBeGreaterThan(0);
  });

  it("escala el coste base ante override manual de capital y suma Cubo 4 cuando includeIlliquidAssets es true", () => {
    const baseOverride = RetirementProjectionCalculator.projectScenario({
      scenario: makeScenario({
        initialLiquidCapitalCents: 40_000_000, // el doble de los 200k observados
        includeIlliquidAssets: false,
      }),
      snapshot: DEFAULT_SNAPSHOT,
    });
    expect(baseOverride.initialCapitalCents).toBe(40_000_000);
    // Coste base escalado proporcionalmente: 150k/200k * 400k = 300k
    expect(baseOverride.initialCostBasisCents).toBe(30_000_000);

    const withIlliquid = RetirementProjectionCalculator.projectScenario({
      scenario: makeScenario({
        initialLiquidCapitalCents: null,
        includeIlliquidAssets: true,
      }),
      snapshot: DEFAULT_SNAPSHOT,
    });
    expect(withIlliquid.initialCapitalCents).toBe(25_000_000);
    expect(withIlliquid.initialCostBasisCents).toBe(19_000_000);
  });

  it("al agotarse el capital calcula las 3 palancas y aplicar cada una por separado vuelve sostenible el plan", () => {
    const depletedScenario = makeScenario({
      currentAge: 45,
      targetRetirementAge: 55,
      horizonAge: 92,
      monthlyContributionCents: 50_000,
      monthlyRetirementExpenseCents: 300_000,
      publicPensionMonthlyNetCents: 150_000,
      publicPensionStartAge: 65,
      marketProfile: "custom",
      customRealReturnBps: 250,
    });

    const proj = RetirementProjectionCalculator.projectScenario({
      scenario: depletedScenario,
      snapshot: DEFAULT_SNAPSHOT,
    });

    expect(proj.isSustainable).toBe(false);
    expect(proj.depletionAge).not.toBeNull();
    expect(proj.diagnostic.solvency.status).toBe("depleted");
    expect(proj.diagnostic.solvency.yearsShortOfHorizon).toBe(
      depletedScenario.horizonAge - (proj.depletionAge ?? 0),
    );

    const levers = proj.diagnostic.solvency.levers;
    expect(levers).not.toBeNull();
    expect(levers?.extraMonthlyContributionCents).not.toBeNull();
    expect(levers?.monthlyExpenseReductionCents).not.toBeNull();
    expect(levers?.extraRetirementYears).not.toBeNull();

    // Redondeo a múltiplos de 5 € (500 céntimos)
    expect((levers?.extraMonthlyContributionCents ?? 0) % 500).toBe(0);
    expect((levers?.monthlyExpenseReductionCents ?? 0) % 500).toBe(0);

    // Palanca 1 aplicada individualmente -> sostenible
    const withMoreContribution = RetirementProjectionCalculator.projectScenario({
      scenario: {
        ...depletedScenario,
        monthlyContributionCents:
          depletedScenario.monthlyContributionCents +
          (levers?.extraMonthlyContributionCents ?? 0),
      },
      snapshot: DEFAULT_SNAPSHOT,
    });
    expect(withMoreContribution.isSustainable).toBe(true);

    // Palanca 2 aplicada individualmente -> sostenible
    const withLessExpense = RetirementProjectionCalculator.projectScenario({
      scenario: {
        ...depletedScenario,
        monthlyRetirementExpenseCents:
          depletedScenario.monthlyRetirementExpenseCents -
          (levers?.monthlyExpenseReductionCents ?? 0),
      },
      snapshot: DEFAULT_SNAPSHOT,
    });
    expect(withLessExpense.isSustainable).toBe(true);

    // Palanca 3 aplicada individualmente -> sostenible
    const withLaterRetirement = RetirementProjectionCalculator.projectScenario({
      scenario: {
        ...depletedScenario,
        targetRetirementAge:
          depletedScenario.targetRetirementAge +
          (levers?.extraRetirementYears ?? 0),
      },
      snapshot: DEFAULT_SNAPSHOT,
    });
    expect(withLaterRetirement.isSustainable).toBe(true);
  });

  it("devuelve extraMonthlyContributionCents = null cuando ya está retirado y detecta estado tight", () => {
    const alreadyRetiredDepleted = RetirementProjectionCalculator.projectScenario(
      {
        scenario: makeScenario({
          currentAge: 60,
          targetRetirementAge: 60,
          horizonAge: 92,
          monthlyContributionCents: 0,
          monthlyRetirementExpenseCents: 350_000,
          publicPensionMonthlyNetCents: 100_000,
          publicPensionStartAge: 65,
          marketProfile: "custom",
          customRealReturnBps: 100,
        }),
        snapshot: {
          ...DEFAULT_SNAPSHOT,
          initialLiquidCapitalCents: 10_000_000,
          initialLiquidCostBasisCents: 10_000_000,
        },
      },
    );
    expect(alreadyRetiredDepleted.isSustainable).toBe(false);
    expect(
      alreadyRetiredDepleted.diagnostic.solvency.levers
        ?.extraMonthlyContributionCents,
    ).toBeNull();

    // Estado tight: capital final sostenible pero < 12 meses de gasto
    // 10 años retiro * 12 meses * 100.000 = 12.000.000; capital inicial 12.500.000 -> sobra 500.000 < 1.200.000
    const tightProj = RetirementProjectionCalculator.projectScenario({
      scenario: makeScenario({
        currentAge: 65,
        targetRetirementAge: 65,
        horizonAge: 74, // 10 años exactos
        monthlyContributionCents: 0,
        monthlyRetirementExpenseCents: 100_000,
        publicPensionMonthlyNetCents: 0,
        publicPensionStartAge: 65,
        marketProfile: "custom",
        customRealReturnBps: 0,
        withdrawalTaxRateBps: 0,
      }),
      snapshot: {
        ...DEFAULT_SNAPSHOT,
        initialLiquidCapitalCents: 12_500_000,
        initialLiquidCostBasisCents: 12_500_000,
      },
    });
    expect(tightProj.isSustainable).toBe(true);
    expect(tightProj.finalCapitalCents).toBe(500_000);
    expect(tightProj.diagnostic.solvency.status).toBe("tight");
  });

  it("calcula comparisonDelta (A - B) al evaluar dos escenarios en paralelo", () => {
    const scenarioA = makeScenario({
      name: "Con convenio",
      publicPensionMonthlyNetCents: 195_650,
    });
    const scenarioB = makeScenario({
      name: "Sin convenio",
      publicPensionMonthlyNetCents: 165_000,
    });

    const res = RetirementProjectionCalculator.evaluate({
      asOfMonth: YearMonth.parse("2026-03"),
      scenarioA,
      scenarioB,
      snapshot: DEFAULT_SNAPSHOT,
    });

    expect(() => EvaluateRetirementResponseSchema.parse(res)).not.toThrow();
    expect(res.projectionB).not.toBeNull();
    expect(res.comparisonDelta).not.toBeNull();
    expect(res.comparisonDelta?.finalCapitalDeltaCents).toBe(
      res.projectionA.finalCapitalCents -
        (res.projectionB?.finalCapitalCents ?? 0),
    );
    expect(res.comparisonDelta?.finalCapitalDeltaCents ?? 0).toBeGreaterThan(0);
    expect(res.comparisonDelta?.capitalAtRetirementDeltaCents).toBe(0);
  });

  it("cubre casos borde: evento mensual endAge === startAge, gasto puente inasumible, puente sin déficit y resolveStressStatus", () => {
    // Evento mensual con endAge === startAge (cubre exactamente 12 meses de esa edad)
    const singleYearEventProj = RetirementProjectionCalculator.projectScenario({
      scenario: makeScenario({
        currentAge: 60,
        targetRetirementAge: 60,
        horizonAge: 65,
        monthlyRetirementExpenseCents: 100_000,
        publicPensionMonthlyNetCents: 100_000,
        publicPensionStartAge: 65,
        events: [
          {
            id: "00000000-0000-4000-8000-000000000010",
            name: "Alquiler cubierto",
            kind: "income",
            frequency: "monthly",
            templateKey: "custom",
            amountCents: 150_000,
            startAge: 60,
            endAge: 64,
            isInflationIndexed: true,
          },
          {
            id: "00000000-0000-4000-8000-000000000011",
            name: "Bono 1 año exacto",
            kind: "income",
            frequency: "monthly",
            templateKey: "custom",
            amountCents: 20_000,
            startAge: 64,
            endAge: 64,
            isInflationIndexed: true,
          },
        ],
      }),
      snapshot: DEFAULT_SNAPSHOT,
    });
    const age64 = singleYearEventProj.annualSeries.find((r) => r.age === 64);
    expect(age64?.annualEventsNetCents).toBe(20_000 * 12);
    // Fase puente sin déficit (ingresos puente > gasto base)
    expect(singleYearEventProj.diagnostic.bridgeLiquidity.status).toBe(
      "strong",
    );
    expect(
      singleYearEventProj.diagnostic.bridgeLiquidity.coversFullBridgePhase,
    ).toBe(true);

    // Evento de gasto puntual muy superior al capital -> ni reduciendo gasto base a 0 se cubre
    const impossibleExpenseProj = RetirementProjectionCalculator.projectScenario(
      {
        scenario: makeScenario({
          currentAge: 60,
          targetRetirementAge: 60,
          horizonAge: 70,
          monthlyRetirementExpenseCents: 100_000,
          publicPensionMonthlyNetCents: 0,
          events: [
            {
              id: "00000000-0000-4000-8000-000000000012",
              name: "Gasto extraordinario inasumible",
              kind: "expense",
              frequency: "one_time",
              templateKey: "lump_sum",
              amountCents: 50_000_000,
              startAge: 60,
              endAge: null,
              isInflationIndexed: true,
            },
          ],
        }),
        snapshot: {
          ...DEFAULT_SNAPSHOT,
          initialLiquidCapitalCents: 1_000_000,
          initialLiquidCostBasisCents: 1_000_000,
        },
      },
    );
    expect(impossibleExpenseProj.isSustainable).toBe(false);
    expect(
      impossibleExpenseProj.diagnostic.solvency.levers
        ?.monthlyExpenseReductionCents,
    ).toBeNull();

    expect(resolveStressStatus(null)).toBeNull();
    expect(resolveStressStatus(8000)).toBe("robust");
    expect(resolveStressStatus(6000)).toBe("moderate");
    expect(resolveStressStatus(5999)).toBe("fragile");
  });

  it("acota capitales y acumulados a MAX_SAFE_CENTS sin romper EvaluateRetirementResponseSchema ante escenarios extremos", () => {
    const extremeScenario = makeScenario({
      currentAge: 25,
      targetRetirementAge: 85,
      horizonAge: 95,
      initialLiquidCapitalCents: Math.floor(MAX_SAFE_CENTS / 2),
      includeIlliquidAssets: true,
      monthlyContributionCents: 10_000_000_000,
      marketProfile: "custom",
      customRealReturnBps: 1500,
    });

    const response = RetirementProjectionCalculator.evaluate({
      asOfMonth: YearMonth.parse("2026-03"),
      scenarioA: extremeScenario,
      scenarioB: null,
      snapshot: {
        ...DEFAULT_SNAPSHOT,
        illiquidAssetsCents: Math.floor(MAX_SAFE_CENTS / 2) + 100_000,
        initialIlliquidCostBasisCents: Math.floor(MAX_SAFE_CENTS / 2) + 100_000,
      },
    });

    expect(() => EvaluateRetirementResponseSchema.parse(response)).not.toThrow();
    expect(response.projectionA.initialCapitalCents).toBeLessThanOrEqual(
      MAX_SAFE_CENTS,
    );
    expect(response.projectionA.finalCapitalCents).toBeLessThanOrEqual(
      MAX_SAFE_CENTS,
    );
  });
});
