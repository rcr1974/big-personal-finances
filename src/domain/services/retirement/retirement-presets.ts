import { ValidationError } from "@/domain/errors/DomainError";
import type {
  RetirementMarketProfile,
  RetirementReturnSource,
} from "@/shared/contracts/enums.contract";
import type { RetirementPresetOptionDto } from "@/shared/contracts/retirement.contract";
import { normalizeZero } from "@/shared/formatters";
import {
  computePortfolioVolatilityBps,
  roundHalfAwayFromZero,
} from "./retirement-math";

export interface BucketExposureInput {
  readonly safetyLiquidityCents: number;
  readonly defensiveIncomeCents: number;
  readonly liquidGrowthCents: number;
  readonly alternativesIlliquidCents: number;
  readonly unassignedAccountsCents: number;
  readonly unassignedVehiclesCents: number;
}

export interface DerivedRetirementPresets {
  readonly returnSource: RetirementReturnSource;
  readonly annualVolatilityBps: number;
  readonly presets: {
    readonly prudent: RetirementPresetOptionDto;
    readonly base: RetirementPresetOptionDto;
    readonly optimistic: RetirementPresetOptionDto;
  };
}

export interface ResolvedReturnAssumptions {
  readonly effectiveRealReturnBps: number;
  readonly annualVolatilityBps: number;
  readonly returnSource: RetirementReturnSource;
}

export interface ResolveScenarioReturnParams {
  readonly exposure: BucketExposureInput;
  readonly includeIlliquidAssets: boolean;
  readonly marketProfile: RetirementMarketProfile;
  readonly customRealReturnBps: number | null;
}

interface AssetClassAssumption {
  readonly prudentBps: number;
  readonly baseBps: number;
  readonly optimisticBps: number;
  readonly volatilityBps: number;
}

const ASSET_CLASS_ASSUMPTIONS: readonly AssetClassAssumption[] = [
  // 0: safety_liquidity (Cubo 1 + cuentas sin asignar)
  { prudentBps: -50, baseBps: 0, optimisticBps: 50, volatilityBps: 100 },
  // 1: defensive_income (Cubo 2)
  { prudentBps: 50, baseBps: 150, optimisticBps: 250, volatilityBps: 550 },
  // 2: liquid_growth (Cubo 3)
  { prudentBps: 300, baseBps: 500, optimisticBps: 650, volatilityBps: 1550 },
  // 3: alternatives_illiquid (Cubo 4)
  { prudentBps: 200, baseBps: 350, optimisticBps: 500, volatilityBps: 1100 },
  // 4: unassigned_vehicles (perfil equilibrado 60/40)
  { prudentBps: 200, baseBps: 350, optimisticBps: 480, volatilityBps: 1000 },
] as const;

const CORRELATION_MATRIX: readonly (readonly number[])[] = [
  [1.0, 0.0, 0.0, 0.0, 0.0],
  [0.0, 1.0, 0.25, 0.4, 0.35],
  [0.0, 0.25, 1.0, 0.4, 0.55],
  [0.0, 0.4, 0.4, 1.0, 0.4],
  [0.0, 0.35, 0.55, 0.4, 1.0],
] as const;

const DEFAULT_FALLBACK_PRESETS = {
  prudentBps: 200,
  baseBps: 350,
  optimisticBps: 500,
  annualVolatilityBps: 1000,
} as const;

const VOLATILITIES_BPS = ASSET_CLASS_ASSUMPTIONS.map(
  (item) => item.volatilityBps,
);

function buildPresetOption(
  profile: "prudent" | "base" | "optimistic",
  realReturnBps: number,
  annualVolatilityBps: number,
  returnSource: RetirementReturnSource,
): RetirementPresetOptionDto {
  return {
    profile,
    realReturnBps: normalizeZero(realReturnBps),
    annualVolatilityBps,
    returnSource,
  };
}

function computeWeightedReturnBps(
  amountsCents: readonly number[],
  totalCents: bigint,
  selector: (item: AssetClassAssumption) => number,
): number {
  let weightedSum = 0n;
  for (let i = 0; i < amountsCents.length; i += 1) {
    const amount = amountsCents[i] ?? 0;
    const assumption = ASSET_CLASS_ASSUMPTIONS[i];
    if (amount > 0 && assumption !== undefined) {
      weightedSum += BigInt(amount) * BigInt(selector(assumption));
    }
  }
  return normalizeZero(Number(roundHalfAwayFromZero(weightedSum, totalCents)));
}

export function deriveRetirementPresets(
  exposure: BucketExposureInput,
  includeIlliquidAssets: boolean,
): DerivedRetirementPresets {
  const amountsCents = [
    Math.max(0, exposure.safetyLiquidityCents) +
      Math.max(0, exposure.unassignedAccountsCents),
    Math.max(0, exposure.defensiveIncomeCents),
    Math.max(0, exposure.liquidGrowthCents),
    includeIlliquidAssets ? Math.max(0, exposure.alternativesIlliquidCents) : 0,
    Math.max(0, exposure.unassignedVehiclesCents),
  ];

  let totalCents = 0n;
  for (const amount of amountsCents) {
    totalCents += BigInt(amount);
  }

  if (totalCents === 0n) {
    const source: RetirementReturnSource = "default_preset";
    const vol = DEFAULT_FALLBACK_PRESETS.annualVolatilityBps;
    return {
      returnSource: source,
      annualVolatilityBps: vol,
      presets: {
        prudent: buildPresetOption(
          "prudent",
          DEFAULT_FALLBACK_PRESETS.prudentBps,
          vol,
          source,
        ),
        base: buildPresetOption(
          "base",
          DEFAULT_FALLBACK_PRESETS.baseBps,
          vol,
          source,
        ),
        optimistic: buildPresetOption(
          "optimistic",
          DEFAULT_FALLBACK_PRESETS.optimisticBps,
          vol,
          source,
        ),
      },
    };
  }

  const returnSource: RetirementReturnSource = "buckets_weighted";
  const annualVolatilityBps = computePortfolioVolatilityBps({
    amountsCents,
    volatilitiesBps: VOLATILITIES_BPS,
    correlationMatrix: CORRELATION_MATRIX,
  });

  const prudentBps = computeWeightedReturnBps(
    amountsCents,
    totalCents,
    (item) => item.prudentBps,
  );
  const baseBps = computeWeightedReturnBps(
    amountsCents,
    totalCents,
    (item) => item.baseBps,
  );
  const optimisticBps = computeWeightedReturnBps(
    amountsCents,
    totalCents,
    (item) => item.optimisticBps,
  );

  return {
    returnSource,
    annualVolatilityBps,
    presets: {
      prudent: buildPresetOption(
        "prudent",
        prudentBps,
        annualVolatilityBps,
        returnSource,
      ),
      base: buildPresetOption(
        "base",
        baseBps,
        annualVolatilityBps,
        returnSource,
      ),
      optimistic: buildPresetOption(
        "optimistic",
        optimisticBps,
        annualVolatilityBps,
        returnSource,
      ),
    },
  };
}

export function resolveScenarioReturnAssumptions(
  params: ResolveScenarioReturnParams,
): ResolvedReturnAssumptions {
  const {
    exposure,
    includeIlliquidAssets,
    marketProfile,
    customRealReturnBps,
  } = params;
  const derived = deriveRetirementPresets(exposure, includeIlliquidAssets);

  if (marketProfile === "custom") {
    if (customRealReturnBps === null) {
      throw new ValidationError(
        "La rentabilidad real manual es obligatoria cuando el perfil de mercado es custom.",
        { field: "customRealReturnBps" },
      );
    }
    return {
      effectiveRealReturnBps: normalizeZero(customRealReturnBps),
      annualVolatilityBps: derived.annualVolatilityBps,
      returnSource: "manual_override",
    };
  }

  return {
    effectiveRealReturnBps: derived.presets[marketProfile].realReturnBps,
    annualVolatilityBps: derived.annualVolatilityBps,
    returnSource: derived.returnSource,
  };
}
