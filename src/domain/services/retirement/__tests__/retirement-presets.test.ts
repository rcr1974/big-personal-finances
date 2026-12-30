import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  deriveRetirementPresets,
  resolveScenarioReturnAssumptions,
  type BucketExposureInput,
} from "../retirement-presets";

const EMPTY_EXPOSURE: BucketExposureInput = {
  safetyLiquidityCents: 0,
  defensiveIncomeCents: 0,
  liquidGrowthCents: 0,
  alternativesIlliquidCents: 0,
  unassignedAccountsCents: 0,
  unassignedVehiclesCents: 0,
};

describe("retirement-presets", () => {
  it("devuelve los valores exactos de la tabla por cada cubo al 100 %", () => {
    const c1 = deriveRetirementPresets(
      { ...EMPTY_EXPOSURE, safetyLiquidityCents: 10_000_000 },
      false,
    );
    expect(c1.returnSource).toBe("buckets_weighted");
    expect(c1.annualVolatilityBps).toBe(100);
    expect(c1.presets.prudent.realReturnBps).toBe(-50);
    expect(c1.presets.base.realReturnBps).toBe(0);
    expect(c1.presets.optimistic.realReturnBps).toBe(50);

    const c2 = deriveRetirementPresets(
      { ...EMPTY_EXPOSURE, defensiveIncomeCents: 10_000_000 },
      false,
    );
    expect(c2.annualVolatilityBps).toBe(550);
    expect(c2.presets.prudent.realReturnBps).toBe(50);
    expect(c2.presets.base.realReturnBps).toBe(150);
    expect(c2.presets.optimistic.realReturnBps).toBe(250);

    const c3 = deriveRetirementPresets(
      { ...EMPTY_EXPOSURE, liquidGrowthCents: 10_000_000 },
      false,
    );
    expect(c3.annualVolatilityBps).toBe(1550);
    expect(c3.presets.prudent.realReturnBps).toBe(300);
    expect(c3.presets.base.realReturnBps).toBe(500);
    expect(c3.presets.optimistic.realReturnBps).toBe(650);

    const c4 = deriveRetirementPresets(
      { ...EMPTY_EXPOSURE, alternativesIlliquidCents: 10_000_000 },
      true,
    );
    expect(c4.annualVolatilityBps).toBe(1100);
    expect(c4.presets.prudent.realReturnBps).toBe(200);
    expect(c4.presets.base.realReturnBps).toBe(350);
    expect(c4.presets.optimistic.realReturnBps).toBe(500);
  });

  it("trata cuentas sin asignar como Cubo 1 y vehículos sin asignar como 60/40 equilibrado", () => {
    const unassignedAccounts = deriveRetirementPresets(
      { ...EMPTY_EXPOSURE, unassignedAccountsCents: 5_000_000 },
      false,
    );
    expect(unassignedAccounts.presets.base.realReturnBps).toBe(0);
    expect(unassignedAccounts.annualVolatilityBps).toBe(100);

    const unassignedVehicles = deriveRetirementPresets(
      { ...EMPTY_EXPOSURE, unassignedVehiclesCents: 5_000_000 },
      false,
    );
    expect(unassignedVehicles.presets.prudent.realReturnBps).toBe(200);
    expect(unassignedVehicles.presets.base.realReturnBps).toBe(350);
    expect(unassignedVehicles.presets.optimistic.realReturnBps).toBe(480);
    expect(unassignedVehicles.annualVolatilityBps).toBe(1000);
  });

  it("excluye Cubo 4 cuando includeIlliquidAssets es false y lo incorpora cuando es true", () => {
    const exposure: BucketExposureInput = {
      ...EMPTY_EXPOSURE,
      safetyLiquidityCents: 10_000_000,
      alternativesIlliquidCents: 10_000_000,
    };

    const withoutIlliquid = deriveRetirementPresets(exposure, false);
    expect(withoutIlliquid.presets.base.realReturnBps).toBe(0);
    expect(withoutIlliquid.annualVolatilityBps).toBe(100);

    const withIlliquid = deriveRetirementPresets(exposure, true);
    // 50 % Cubo 1 (0 bps) + 50 % Cubo 4 (350 bps) = 175 bps
    expect(withIlliquid.presets.base.realReturnBps).toBe(175);
    expect(withIlliquid.annualVolatilityBps).toBeGreaterThan(100);
  });

  it("combina Cubo 2 y Cubo 3 con diversificación (volatilidad menor que la media ponderada)", () => {
    const mixed = deriveRetirementPresets(
      {
        ...EMPTY_EXPOSURE,
        defensiveIncomeCents: 10_000_000,
        liquidGrowthCents: 10_000_000,
      },
      false,
    );
    // Base ponderada: (150 + 500) / 2 = 325 bps
    expect(mixed.presets.base.realReturnBps).toBe(325);
    // Media simple de volatilidades sería (550 + 1550)/2 = 1050; con rho=0,25 -> ~885 bps
    expect(mixed.annualVolatilityBps).toBeLessThan(1050);
    expect(mixed.annualVolatilityBps).toBeGreaterThanOrEqual(100);
    expect(mixed.annualVolatilityBps).toBeLessThanOrEqual(2000);
    expect(mixed.annualVolatilityBps).toBe(885);
  });

  it("aplica presets por defecto cuando el patrimonio analizado es 0", () => {
    const fallback = deriveRetirementPresets(EMPTY_EXPOSURE, false);
    expect(fallback.returnSource).toBe("default_preset");
    expect(fallback.annualVolatilityBps).toBe(1000);
    expect(fallback.presets.prudent.realReturnBps).toBe(200);
    expect(fallback.presets.base.realReturnBps).toBe(350);
    expect(fallback.presets.optimistic.realReturnBps).toBe(500);
  });

  it("resuelve override manual manteniendo la volatilidad derivada de cubos y valida customRealReturnBps", () => {
    const exposure: BucketExposureInput = {
      ...EMPTY_EXPOSURE,
      liquidGrowthCents: 10_000_000,
    };

    const custom = resolveScenarioReturnAssumptions({
      exposure,
      includeIlliquidAssets: false,
      marketProfile: "custom",
      customRealReturnBps: 425,
    });
    expect(custom).toEqual({
      effectiveRealReturnBps: 425,
      annualVolatilityBps: 1550,
      returnSource: "manual_override",
    });

    expect(() =>
      resolveScenarioReturnAssumptions({
        exposure,
        includeIlliquidAssets: false,
        marketProfile: "custom",
        customRealReturnBps: null,
      }),
    ).toThrow(ValidationError);
  });
});
