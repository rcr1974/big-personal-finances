import { ValidationError } from "@/domain/errors/DomainError";
import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import {
  DEFAULT_RETIREMENT_STRESS_ITERATIONS,
  DEFAULT_RETIREMENT_STRESS_SEED,
  MAX_RETIREMENT_STRESS_SEED,
  type RetirementScenarioParamsDto,
  type RetirementStressFanPointDto,
  type RetirementStressResultDto,
} from "@/shared/contracts/retirement.contract";
import { normalizeZero } from "@/shared/formatters";
import { computeMonthCashFlows } from "./retirement-cashflows";
import {
  BPS_SCALE,
  BPS_SCALE_BIGINT,
  MONTHS_PER_YEAR,
  applyMonthlyGrowthCents,
  clampInt,
  computeMonthlyRealReturnRate,
  computeMonthlyWithdrawal,
  roundHalfAwayFromZero,
} from "./retirement-math";

const MIN_UNIFORM_FOR_LOG = 1e-12;
const MIN_ANNUAL_GROWTH_FACTOR = 1e-6;
const TWO_PI = 2 * Math.PI;
const PERCENTILE_10 = 10;
const PERCENTILE_25 = 25;
const PERCENTILE_50 = 50;
const PERCENTILE_75 = 75;
const PERCENTILE_90 = 90;

export interface SimulateRetirementStressParams {
  readonly scenario: RetirementScenarioParamsDto;
  readonly initialCapitalCents: number;
  readonly initialCostBasisCents: number;
  readonly effectiveRealReturnBps: number;
  readonly annualVolatilityBps: number;
  readonly seed?: number | undefined;
  readonly iterations?: number | undefined;
}

interface MonthlyLogNormalConfig {
  readonly deterministicMonthlyRate: number | null;
  readonly monthlyDrift: number;
  readonly monthlySigma: number;
}

interface TrajectoryOutcome {
  readonly survived: boolean;
  readonly depletionAge: number | null;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function createStandardNormalSampler(nextUniform: () => number): () => number {
  let hasSpare = false;
  let spare = 0;

  return (): number => {
    if (hasSpare) {
      hasSpare = false;
      return spare;
    }
    const u1 = Math.max(nextUniform(), MIN_UNIFORM_FOR_LOG);
    const u2 = nextUniform();
    const radius = Math.sqrt(-2 * Math.log(u1));
    const angle = TWO_PI * u2;
    spare = radius * Math.sin(angle);
    hasSpare = true;
    return radius * Math.cos(angle);
  };
}

function buildLogNormalConfig(
  effectiveRealReturnBps: number,
  annualVolatilityBps: number,
): MonthlyLogNormalConfig {
  if (annualVolatilityBps === 0) {
    return {
      deterministicMonthlyRate: computeMonthlyRealReturnRate(
        effectiveRealReturnBps,
      ),
      monthlyDrift: 0,
      monthlySigma: 0,
    };
  }

  const annualFactor = Math.max(
    MIN_ANNUAL_GROWTH_FACTOR,
    1 + effectiveRealReturnBps / BPS_SCALE,
  );
  const annualSigma = annualVolatilityBps / BPS_SCALE;
  return {
    deterministicMonthlyRate: null,
    monthlyDrift:
      (Math.log(annualFactor) - 0.5 * annualSigma * annualSigma) /
      MONTHS_PER_YEAR,
    monthlySigma: annualSigma / Math.sqrt(MONTHS_PER_YEAR),
  };
}

function precomputeMonthlyNetCashFlows(
  scenario: RetirementScenarioParamsDto,
  yearCount: number,
): number[] {
  const flows = new Array<number>(yearCount * MONTHS_PER_YEAR);
  let offset = 0;
  for (let yearIdx = 0; yearIdx < yearCount; yearIdx += 1) {
    const age = scenario.currentAge + yearIdx;
    for (let monthIdx = 0; monthIdx < MONTHS_PER_YEAR; monthIdx += 1) {
      flows[offset] = computeMonthCashFlows(
        scenario,
        age,
        monthIdx,
      ).netCashFlowCents;
      offset += 1;
    }
  }
  return flows;
}

function runSingleTrajectory(params: {
  readonly scenario: RetirementScenarioParamsDto;
  readonly initialCapitalCents: number;
  readonly initialCostBasisCents: number;
  readonly yearCount: number;
  readonly monthlyNetFlows: readonly number[];
  readonly logNormal: MonthlyLogNormalConfig;
  readonly nextNormal: () => number;
  readonly yearlyCapitals: readonly Float64Array[];
  readonly iterationIndex: number;
}): TrajectoryOutcome {
  const {
    scenario,
    yearCount,
    monthlyNetFlows,
    logNormal,
    nextNormal,
    yearlyCapitals,
    iterationIndex,
  } = params;

  let capitalCents = params.initialCapitalCents;
  let costBasisCents = clampInt(
    params.initialCostBasisCents,
    0,
    params.initialCapitalCents,
  );
  let depletionAge: number | null = null;
  let flowOffset = 0;

  for (let yearIdx = 0; yearIdx < yearCount; yearIdx += 1) {
    const age = scenario.currentAge + yearIdx;
    for (let monthIdx = 0; monthIdx < MONTHS_PER_YEAR; monthIdx += 1) {
      const netFlowCents = monthlyNetFlows[flowOffset] ?? 0;
      flowOffset += 1;

      if (netFlowCents >= 0) {
        capitalCents = Math.min(MAX_SAFE_CENTS, capitalCents + netFlowCents);
        costBasisCents = Math.min(MAX_SAFE_CENTS, costBasisCents + netFlowCents);
      } else {
        const withdrawal = computeMonthlyWithdrawal({
          capitalCents,
          costBasisCents,
          netNeededCents: -netFlowCents,
          withdrawalTaxRateBps: scenario.withdrawalTaxRateBps,
        });
        if (withdrawal.depleted && depletionAge === null) {
          depletionAge = age;
        }
        capitalCents = withdrawal.nextCapitalCents;
        costBasisCents = withdrawal.nextCostBasisCents;
      }

      const monthlyRate =
        logNormal.deterministicMonthlyRate !== null
          ? logNormal.deterministicMonthlyRate
          : Math.exp(
              logNormal.monthlyDrift + logNormal.monthlySigma * nextNormal(),
            ) - 1;

      if (capitalCents > 0) {
        const growth = applyMonthlyGrowthCents(capitalCents, monthlyRate);
        capitalCents = Math.min(MAX_SAFE_CENTS, growth.nextCapitalCents);
      }
    }

    const yearBuffer = yearlyCapitals[yearIdx];
    if (yearBuffer !== undefined) {
      yearBuffer[iterationIndex] = capitalCents;
    }
  }

  return {
    survived: depletionAge === null && capitalCents > 0,
    depletionAge,
  };
}

function computePercentileCents(
  sortedValues: Float64Array,
  percentile: number,
): number {
  const length = sortedValues.length;
  if (length === 0) {
    return 0;
  }
  const exactIndex = (percentile / 100) * (length - 1);
  const lowIndex = Math.floor(exactIndex);
  const highIndex = Math.ceil(exactIndex);
  const lowValue = sortedValues[lowIndex] ?? 0;
  const highValue = sortedValues[highIndex] ?? lowValue;
  const interpolated = lowValue + (highValue - lowValue) * (exactIndex - lowIndex);
  return normalizeZero(clampInt(Math.round(interpolated), 0, MAX_SAFE_CENTS));
}

function computeP10DepletionAge(
  depletionAges: readonly (number | null)[],
): number | null {
  if (depletionAges.length === 0) {
    return null;
  }
  const numericAges = depletionAges
    .map((age) => (age === null ? Number.POSITIVE_INFINITY : age))
    .sort((a, b) => a - b);
  const p10Index = Math.floor(
    (PERCENTILE_10 / 100) * (numericAges.length - 1),
  );
  const p10Age = numericAges[p10Index];
  return p10Age !== undefined && Number.isFinite(p10Age) ? p10Age : null;
}

function validateSimulationParams(
  params: SimulateRetirementStressParams,
): { readonly seed: number; readonly iterations: number } {
  const seed = params.seed ?? DEFAULT_RETIREMENT_STRESS_SEED;
  const iterations = params.iterations ?? DEFAULT_RETIREMENT_STRESS_ITERATIONS;

  if (
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > MAX_RETIREMENT_STRESS_SEED
  ) {
    throw new ValidationError(
      `La semilla de simulación debe ser un entero entre 1 y ${MAX_RETIREMENT_STRESS_SEED}.`,
      { field: "seed", value: seed },
    );
  }
  if (!Number.isSafeInteger(iterations) || iterations < 1) {
    throw new ValidationError(
      "El número de iteraciones Monte Carlo debe ser un entero positivo.",
      { field: "iterations", value: iterations },
    );
  }
  if (
    !Number.isSafeInteger(params.annualVolatilityBps) ||
    params.annualVolatilityBps < 0
  ) {
    throw new ValidationError(
      "La volatilidad anual debe ser un entero no negativo en bps.",
      { field: "annualVolatilityBps", value: params.annualVolatilityBps },
    );
  }
  if (
    !Number.isSafeInteger(params.initialCapitalCents) ||
    params.initialCapitalCents < 0
  ) {
    throw new ValidationError(
      "El capital inicial debe ser un entero no negativo en céntimos.",
      { field: "initialCapitalCents", value: params.initialCapitalCents },
    );
  }

  return { seed, iterations };
}

export class RetirementStressSimulator {
  static simulate(
    params: SimulateRetirementStressParams,
  ): RetirementStressResultDto {
    const { seed, iterations } = validateSimulationParams(params);
    const { scenario } = params;
    const yearCount = scenario.horizonAge - scenario.currentAge + 1;
    const monthlyNetFlows = precomputeMonthlyNetCashFlows(scenario, yearCount);
    const logNormal = buildLogNormalConfig(
      params.effectiveRealReturnBps,
      params.annualVolatilityBps,
    );
    const nextNormal = createStandardNormalSampler(createMulberry32(seed));

    const yearlyCapitals = Array.from(
      { length: yearCount },
      () => new Float64Array(iterations),
    );
    const depletionAges = new Array<number | null>(iterations);
    let survivedCount = 0;

    for (let iterIdx = 0; iterIdx < iterations; iterIdx += 1) {
      const outcome = runSingleTrajectory({
        scenario,
        initialCapitalCents: params.initialCapitalCents,
        initialCostBasisCents: params.initialCostBasisCents,
        yearCount,
        monthlyNetFlows,
        logNormal,
        nextNormal,
        yearlyCapitals,
        iterationIndex: iterIdx,
      });
      if (outcome.survived) {
        survivedCount += 1;
      }
      depletionAges[iterIdx] = outcome.depletionAge;
    }

    const fanSeries: RetirementStressFanPointDto[] = yearlyCapitals.map(
      (buffer, yearIdx) => {
        buffer.sort();
        return {
          age: scenario.currentAge + yearIdx,
          p10Cents: computePercentileCents(buffer, PERCENTILE_10),
          p25Cents: computePercentileCents(buffer, PERCENTILE_25),
          p50Cents: computePercentileCents(buffer, PERCENTILE_50),
          p75Cents: computePercentileCents(buffer, PERCENTILE_75),
          p90Cents: computePercentileCents(buffer, PERCENTILE_90),
        };
      },
    );

    const lastPoint = fanSeries[fanSeries.length - 1];
    const survivalProbabilityBps = normalizeZero(
      Number(
        roundHalfAwayFromZero(
          BigInt(survivedCount) * BPS_SCALE_BIGINT,
          BigInt(iterations),
        ),
      ),
    );

    return {
      seed,
      iterations,
      annualVolatilityBps: params.annualVolatilityBps,
      survivalProbabilityBps,
      p10FinalCapitalCents: lastPoint?.p10Cents ?? 0,
      p50FinalCapitalCents: lastPoint?.p50Cents ?? 0,
      p90FinalCapitalCents: lastPoint?.p90Cents ?? 0,
      p10DepletionAge: computeP10DepletionAge(depletionAges),
      fanSeries,
    };
  }
}
