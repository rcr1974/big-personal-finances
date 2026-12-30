import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import type { RetirementPatrimonialSnapshot } from "@/domain/services/retirement/retirement-defaults";
import { RetirementProjectionCalculator } from "@/domain/services/retirement/RetirementProjectionCalculator";
import { RetirementStressSimulator } from "@/domain/services/retirement/RetirementStressSimulator";
import {
  DEFAULT_RETIREMENT_STRESS_ITERATIONS,
  DEFAULT_RETIREMENT_STRESS_SEED,
  type RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";

const BASE_SCENARIO: RetirementScenarioParamsDto = {
  name: "Plan puente 58",
  isDefault: true,
  currentAge: 45,
  targetRetirementAge: 58,
  horizonAge: 92,
  initialLiquidCapitalCents: 25_000_000,
  includeIlliquidAssets: false,
  monthlyContributionCents: 150_000,
  monthlyRetirementExpenseCents: 240_000,
  publicPensionMonthlyNetCents: 180_000,
  publicPensionStartAge: 65,
  marketProfile: "custom",
  customRealReturnBps: 400,
  withdrawalTaxRateBps: 1900,
  referenceInflationBps: 200,
  events: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Prestación por desempleo",
      kind: "income",
      frequency: "monthly",
      templateKey: "unemployment",
      amountCents: 110_000,
      startAge: 58,
      endAge: 60,
      isInflationIndexed: false,
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Convenio Especial SS",
      kind: "expense",
      frequency: "monthly",
      templateKey: "ss_special_agreement",
      amountCents: 75_000,
      startAge: 58,
      endAge: 65,
      isInflationIndexed: true,
    },
  ],
};

const EMPTY_SNAPSHOT: RetirementPatrimonialSnapshot = {
  initialLiquidCapitalCents: 25_000_000,
  initialLiquidCostBasisCents: 18_000_000,
  safetyBucketCents: 6_000_000,
  illiquidAssetsCents: 0,
  initialIlliquidCostBasisCents: 0,
  totalCashAccountsCents: 6_000_000,
  pensionPlansInLiquidCents: 0,
  exposure: {
    safetyLiquidityCents: 6_000_000,
    defensiveIncomeCents: 4_000_000,
    liquidGrowthCents: 15_000_000,
    alternativesIlliquidCents: 0,
    unassignedAccountsCents: 0,
    unassignedVehiclesCents: 0,
  },
};

describe("RetirementStressSimulator", () => {
  it("es reproducible bit a bit con semilla fija por defecto y varía con otra semilla", () => {
    const first = RetirementStressSimulator.simulate({
      scenario: BASE_SCENARIO,
      initialCapitalCents: 25_000_000,
      initialCostBasisCents: 18_000_000,
      effectiveRealReturnBps: 400,
      annualVolatilityBps: 1100,
    });
    const second = RetirementStressSimulator.simulate({
      scenario: BASE_SCENARIO,
      initialCapitalCents: 25_000_000,
      initialCostBasisCents: 18_000_000,
      effectiveRealReturnBps: 400,
      annualVolatilityBps: 1100,
    });
    const differentSeed = RetirementStressSimulator.simulate({
      scenario: BASE_SCENARIO,
      initialCapitalCents: 25_000_000,
      initialCostBasisCents: 18_000_000,
      effectiveRealReturnBps: 400,
      annualVolatilityBps: 1100,
      seed: 987_654,
    });

    expect(first.seed).toBe(DEFAULT_RETIREMENT_STRESS_SEED);
    expect(first.iterations).toBe(DEFAULT_RETIREMENT_STRESS_ITERATIONS);
    expect(first.annualVolatilityBps).toBe(1100);
    expect(second).toEqual(first);
    expect(differentSeed.seed).toBe(987_654);
    expect(differentSeed.p50FinalCapitalCents).not.toBe(
      first.p50FinalCapitalCents,
    );
  });

  it("mantiene el orden P10 <= P25 <= P50 <= P75 <= P90 en cada edad y consistencia en el horizonte", () => {
    const result = RetirementStressSimulator.simulate({
      scenario: BASE_SCENARIO,
      initialCapitalCents: 25_000_000,
      initialCostBasisCents: 18_000_000,
      effectiveRealReturnBps: 400,
      annualVolatilityBps: 1200,
    });

    const expectedYears =
      BASE_SCENARIO.horizonAge - BASE_SCENARIO.currentAge + 1;
    expect(result.fanSeries).toHaveLength(expectedYears);
    expect(result.fanSeries[0]?.age).toBe(BASE_SCENARIO.currentAge);

    for (const point of result.fanSeries) {
      expect(point.p10Cents).toBeGreaterThanOrEqual(0);
      expect(point.p10Cents).toBeLessThanOrEqual(point.p25Cents);
      expect(point.p25Cents).toBeLessThanOrEqual(point.p50Cents);
      expect(point.p50Cents).toBeLessThanOrEqual(point.p75Cents);
      expect(point.p75Cents).toBeLessThanOrEqual(point.p90Cents);
    }

    const last = result.fanSeries[result.fanSeries.length - 1];
    expect(last?.age).toBe(BASE_SCENARIO.horizonAge);
    expect(result.p10FinalCapitalCents).toBe(last?.p10Cents);
    expect(result.p50FinalCapitalCents).toBe(last?.p50Cents);
    expect(result.p90FinalCapitalCents).toBe(last?.p90Cents);
    expect(result.survivalProbabilityBps).toBeGreaterThanOrEqual(0);
    expect(result.survivalProbabilityBps).toBeLessThanOrEqual(10_000);
  });

  it("converge exactamente con RetirementProjectionCalculator cuando la volatilidad es 0", () => {
    const deterministic = RetirementProjectionCalculator.projectScenario({
      scenario: BASE_SCENARIO,
      snapshot: EMPTY_SNAPSHOT,
    });

    const zeroVol = RetirementStressSimulator.simulate({
      scenario: BASE_SCENARIO,
      initialCapitalCents: deterministic.initialCapitalCents,
      initialCostBasisCents: deterministic.initialCostBasisCents,
      effectiveRealReturnBps: deterministic.effectiveRealReturnBps,
      annualVolatilityBps: 0,
      iterations: 20,
    });

    expect(zeroVol.p10FinalCapitalCents).toBe(deterministic.finalCapitalCents);
    expect(zeroVol.p50FinalCapitalCents).toBe(deterministic.finalCapitalCents);
    expect(zeroVol.p90FinalCapitalCents).toBe(deterministic.finalCapitalCents);
    expect(zeroVol.p10DepletionAge).toBe(deterministic.depletionAge);
    expect(zeroVol.survivalProbabilityBps).toBe(
      deterministic.isSustainable && deterministic.finalCapitalCents > 0
        ? 10_000
        : 0,
    );

    for (let i = 0; i < deterministic.annualSeries.length; i += 1) {
      expect(zeroVol.fanSeries[i]?.p50Cents).toBe(
        deterministic.annualSeries[i]?.endingCapitalCents,
      );
    }
  });

  it("aplica la retención fiscal únicamente sobre la plusvalía estimada", () => {
    const retirementNowScenario: RetirementScenarioParamsDto = {
      ...BASE_SCENARIO,
      currentAge: 60,
      targetRetirementAge: 60,
      horizonAge: 85,
      monthlyContributionCents: 0,
      monthlyRetirementExpenseCents: 220_000,
      publicPensionMonthlyNetCents: 120_000,
      publicPensionStartAge: 65,
      events: [],
    };

    const withGainAndTax = RetirementStressSimulator.simulate({
      scenario: { ...retirementNowScenario, withdrawalTaxRateBps: 1900 },
      initialCapitalCents: 35_000_000,
      initialCostBasisCents: 10_000_000,
      effectiveRealReturnBps: 300,
      annualVolatilityBps: 900,
      iterations: 400,
    });
    const withGainZeroTax = RetirementStressSimulator.simulate({
      scenario: { ...retirementNowScenario, withdrawalTaxRateBps: 0 },
      initialCapitalCents: 35_000_000,
      initialCostBasisCents: 10_000_000,
      effectiveRealReturnBps: 300,
      annualVolatilityBps: 900,
      iterations: 400,
    });

    expect(withGainAndTax.p50FinalCapitalCents).toBeLessThan(
      withGainZeroTax.p50FinalCapitalCents,
    );

    // Sin plusvalía (costBasis === capital) y retorno 0% sin volatilidad → impuesto 0
    const principalOnlyWithTax = RetirementStressSimulator.simulate({
      scenario: { ...retirementNowScenario, withdrawalTaxRateBps: 1900 },
      initialCapitalCents: 40_000_000,
      initialCostBasisCents: 40_000_000,
      effectiveRealReturnBps: 0,
      annualVolatilityBps: 0,
      iterations: 10,
    });
    const principalOnlyNoTax = RetirementStressSimulator.simulate({
      scenario: { ...retirementNowScenario, withdrawalTaxRateBps: 0 },
      initialCapitalCents: 40_000_000,
      initialCostBasisCents: 40_000_000,
      effectiveRealReturnBps: 0,
      annualVolatilityBps: 0,
      iterations: 10,
    });

    expect(principalOnlyWithTax.p50FinalCapitalCents).toBe(
      principalOnlyNoTax.p50FinalCapitalCents,
    );
  });

  it("respeta monotonicidad al subir gasto o reducir rentabilidad y clasifica extremos", () => {
    const baseline = RetirementStressSimulator.simulate({
      scenario: BASE_SCENARIO,
      initialCapitalCents: 20_000_000,
      initialCostBasisCents: 16_000_000,
      effectiveRealReturnBps: 350,
      annualVolatilityBps: 1200,
      iterations: 600,
    });

    const higherExpense = RetirementStressSimulator.simulate({
      scenario: {
        ...BASE_SCENARIO,
        monthlyRetirementExpenseCents: 380_000,
      },
      initialCapitalCents: 20_000_000,
      initialCostBasisCents: 16_000_000,
      effectiveRealReturnBps: 350,
      annualVolatilityBps: 1200,
      iterations: 600,
    });

    const lowerReturn = RetirementStressSimulator.simulate({
      scenario: BASE_SCENARIO,
      initialCapitalCents: 20_000_000,
      initialCostBasisCents: 16_000_000,
      effectiveRealReturnBps: 50,
      annualVolatilityBps: 1200,
      iterations: 600,
    });

    expect(higherExpense.survivalProbabilityBps).toBeLessThan(
      baseline.survivalProbabilityBps,
    );
    expect(higherExpense.p50FinalCapitalCents).toBeLessThan(
      baseline.p50FinalCapitalCents,
    );
    expect(lowerReturn.survivalProbabilityBps).toBeLessThan(
      baseline.survivalProbabilityBps,
    );
    expect(lowerReturn.p50FinalCapitalCents).toBeLessThan(
      baseline.p50FinalCapitalCents,
    );

    const abundant = RetirementStressSimulator.simulate({
      scenario: {
        ...BASE_SCENARIO,
        monthlyRetirementExpenseCents: 150_000,
        publicPensionMonthlyNetCents: 200_000,
        events: [],
      },
      initialCapitalCents: 120_000_000,
      initialCostBasisCents: 100_000_000,
      effectiveRealReturnBps: 400,
      annualVolatilityBps: 800,
      iterations: 300,
    });
    expect(abundant.survivalProbabilityBps).toBe(10_000);
    expect(abundant.p10DepletionAge).toBeNull();

    const insolvent = RetirementStressSimulator.simulate({
      scenario: {
        ...BASE_SCENARIO,
        currentAge: 58,
        targetRetirementAge: 58,
        monthlyContributionCents: 0,
        monthlyRetirementExpenseCents: 400_000,
        publicPensionMonthlyNetCents: 0,
        events: [],
      },
      initialCapitalCents: 5_000_000,
      initialCostBasisCents: 5_000_000,
      effectiveRealReturnBps: 200,
      annualVolatilityBps: 1000,
      iterations: 300,
    });
    expect(insolvent.survivalProbabilityBps).toBe(0);
    expect(insolvent.p10DepletionAge).not.toBeNull();
    expect(insolvent.p10DepletionAge).toBeLessThan(65);
  });

  it("rechaza parámetros de simulación fuera de invariantes", () => {
    expect(() =>
      RetirementStressSimulator.simulate({
        scenario: BASE_SCENARIO,
        initialCapitalCents: 10_000_000,
        initialCostBasisCents: 10_000_000,
        effectiveRealReturnBps: 300,
        annualVolatilityBps: 1000,
        iterations: 0,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      RetirementStressSimulator.simulate({
        scenario: BASE_SCENARIO,
        initialCapitalCents: 10_000_000,
        initialCostBasisCents: 10_000_000,
        effectiveRealReturnBps: 300,
        annualVolatilityBps: -10,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      RetirementStressSimulator.simulate({
        scenario: BASE_SCENARIO,
        initialCapitalCents: 10_000_000,
        initialCostBasisCents: 10_000_000,
        effectiveRealReturnBps: 300,
        annualVolatilityBps: 1000,
        seed: 0,
      }),
    ).toThrow(ValidationError);
  });
});
