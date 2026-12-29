import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  MAX_VEHICLE_SHOCK_BPS,
  MIN_VEHICLE_SHOCK_BPS,
  applyShockCents,
  clampInt,
  computeAverageCents,
  computeDrawdownBps,
  computeEffectiveShockBps,
  computeLossContributionBps,
  computeRecoveryCoverageBps,
  computeRunwayTenths,
  computeWeightBps,
  normalizeZero,
  roundHalfAwayFromZero,
} from "../stress-test-math";

describe("stress-test-math", () => {
  describe("normalizeZero and clampInt", () => {
    it("normalizes -0 to 0 while preserving non-zero numbers", () => {
      expect(Object.is(normalizeZero(-0), 0)).toBe(true);
      expect(normalizeZero(0)).toBe(0);
      expect(normalizeZero(-150)).toBe(-150);
      expect(normalizeZero(250)).toBe(250);
    });

    it("clamps integers symmetrically within bounds", () => {
      expect(clampInt(-12000, MIN_VEHICLE_SHOCK_BPS, MAX_VEHICLE_SHOCK_BPS)).toBe(
        -9900,
      );
      expect(clampInt(8000, MIN_VEHICLE_SHOCK_BPS, MAX_VEHICLE_SHOCK_BPS)).toBe(
        5000,
      );
      expect(clampInt(-2000, MIN_VEHICLE_SHOCK_BPS, MAX_VEHICLE_SHOCK_BPS)).toBe(
        -2000,
      );
    });
  });

  describe("roundHalfAwayFromZero", () => {
    it("rounds half ties away from zero for positive and negative numerators", () => {
      expect(roundHalfAwayFromZero(5n, 2n)).toBe(3n);
      expect(roundHalfAwayFromZero(-5n, 2n)).toBe(-3n);
      expect(roundHalfAwayFromZero(4n, 2n)).toBe(2n);
      expect(roundHalfAwayFromZero(-4n, 2n)).toBe(-2n);
      expect(roundHalfAwayFromZero(1n, 2n)).toBe(1n);
      expect(roundHalfAwayFromZero(-1n, 2n)).toBe(-1n);
      expect(roundHalfAwayFromZero(0n, 10n)).toBe(0n);
    });

    it("handles negative denominators and rejects zero denominator", () => {
      expect(roundHalfAwayFromZero(5n, -2n)).toBe(-3n);
      expect(roundHalfAwayFromZero(-5n, -2n)).toBe(3n);
      expect(() => roundHalfAwayFromZero(10n, 0n)).toThrow(ValidationError);
    });
  });

  describe("computeEffectiveShockBps", () => {
    it("multiplies scenario shock and downside capture in BigInt with symmetric rounding", () => {
      expect(computeEffectiveShockBps(-2000, 10000)).toBe(-2000);
      expect(computeEffectiveShockBps(-2000, 6400)).toBe(-1280);
      expect(computeEffectiveShockBps(-1555, 3333)).toBe(-518);
      expect(computeEffectiveShockBps(-2000, 0)).toBe(0);
    });

    it("supports negative downside capture as protective hedge and clamps extremes", () => {
      expect(computeEffectiveShockBps(-2000, -1500)).toBe(300);
      expect(computeEffectiveShockBps(-5000, 30000)).toBe(MIN_VEHICLE_SHOCK_BPS);
      expect(computeEffectiveShockBps(-5000, -20000)).toBe(MAX_VEHICLE_SHOCK_BPS);
    });
  });

  describe("applyShockCents", () => {
    it("computes exact cent impact and post-stress value using BigInt", () => {
      // 100,000.00 EUR * -20.00% = -20,000.00 EUR
      expect(applyShockCents(10_000_000, -2000)).toEqual({
        estimatedImpactCents: -2_000_000,
        postStressValueCents: 8_000_000,
      });

      // Half-cent tie: 5 cents * -1000 bps (-10%) = -0.5 cents -> -1 cent
      expect(applyShockCents(5, -1000)).toEqual({
        estimatedImpactCents: -1,
        postStressValueCents: 4,
      });

      // Positive shock (e.g., gold +38.0% in 2008)
      expect(applyShockCents(1_000_000, 3800)).toEqual({
        estimatedImpactCents: 380_000,
        postStressValueCents: 1_380_000,
      });
    });

    it("handles large monetary balances safely and floors postStressValueCents at 0", () => {
      // 50,000,000.00 EUR (5e9 cents) * -48.50% = -24,250,000.00 EUR
      expect(applyShockCents(5_000_000_000, -4850)).toEqual({
        estimatedImpactCents: -2_425_000_000,
        postStressValueCents: 2_575_000_000,
      });

      // Extreme shock below -100% still preserves reconciliation post = current + impact >= 0
      expect(applyShockCents(100_000, -12000)).toEqual({
        estimatedImpactCents: -100_000,
        postStressValueCents: 0,
      });

      expect(applyShockCents(0, -2000)).toEqual({
        estimatedImpactCents: 0,
        postStressValueCents: 0,
      });
    });
  });

  describe("weight, drawdown and loss contribution helpers", () => {
    it("computes portfolio weight and drawdown in bps", () => {
      expect(computeWeightBps(250_000, 1_000_000)).toBe(2500);
      expect(computeWeightBps(0, 1_000_000)).toBe(0);
      expect(computeWeightBps(250_000, 0)).toBe(0);

      expect(computeDrawdownBps(-150_000, 1_000_000)).toBe(-1500);
      expect(computeDrawdownBps(50_000, 1_000_000)).toBe(500);
      expect(computeDrawdownBps(-150_000, 0)).toBe(0);
    });

    it("computes loss contribution only for negative impacts", () => {
      expect(computeLossContributionBps(-300_000, 1_000_000)).toBe(3000);
      expect(computeLossContributionBps(-700_000, 1_000_000)).toBe(7000);
      expect(computeLossContributionBps(50_000, 1_000_000)).toBe(0);
      expect(computeLossContributionBps(0, 1_000_000)).toBe(0);
      expect(computeLossContributionBps(-300_000, 0)).toBe(0);
    });
  });

  describe("average, runway tenths and recovery coverage", () => {
    it("computes integer average cents with half-away rounding", () => {
      expect(computeAverageCents(1_000_000n, 3)).toBe(333_333);
      expect(computeAverageCents(5n, 2)).toBe(3);
      expect(computeAverageCents(1_000n, 0)).toBe(0);
    });

    it("computes runway in tenths of a month and handles zero expense", () => {
      // 22,600 EUR / 2,000 EUR = 11.3 months -> 113 tenths
      expect(computeRunwayTenths(2_260_000, 200_000)).toBe(113);
      expect(computeRunwayTenths(0, 200_000)).toBe(0);
      expect(computeRunwayTenths(2_260_000, 0)).toBeNull();
    });

    it("computes recovery coverage in bps relative to episode recovery months", () => {
      // 22,600 EUR / (2,000 EUR * 18 months) = 62.777...% -> 6278 bps
      expect(computeRecoveryCoverageBps(2_260_000, 200_000, 18)).toBe(6278);
      // Full coverage > 100% (e.g. 4 months COVID/2018)
      expect(computeRecoveryCoverageBps(2_260_000, 200_000, 4)).toBe(28250);
      expect(computeRecoveryCoverageBps(0, 200_000, 18)).toBe(0);
      expect(computeRecoveryCoverageBps(2_260_000, 0, 18)).toBeNull();
      expect(computeRecoveryCoverageBps(2_260_000, 200_000, 0)).toBeNull();
    });
  });
});
