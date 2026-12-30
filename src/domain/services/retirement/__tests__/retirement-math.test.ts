import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  applyMonthlyGrowthCents,
  clampInt,
  computeCoverageTenths,
  computeMonthlyRealReturnRate,
  computeMonthlyWithdrawal,
  computeRatioBps,
  discountNonIndexedAmountCents,
  roundHalfAwayFromZero,
  scaleCostBasisForCapitalOverride,
} from "../retirement-math";

describe("retirement-math", () => {
  describe("roundHalfAwayFromZero", () => {
    it("redondea empates .5 alejándose de cero en positivos y negativos", () => {
      expect(roundHalfAwayFromZero(5n, 2n)).toBe(3n);
      expect(roundHalfAwayFromZero(-5n, 2n)).toBe(-3n);
      expect(roundHalfAwayFromZero(1n, 2n)).toBe(1n);
      expect(roundHalfAwayFromZero(-1n, 2n)).toBe(-1n);
      expect(roundHalfAwayFromZero(0n, 7n)).toBe(0n);
    });

    it("lanza ValidationError si el denominador es 0", () => {
      expect(() => roundHalfAwayFromZero(10n, 0n)).toThrow(ValidationError);
    });
  });

  describe("clampInt", () => {
    it("acota enteros al rango [min, max]", () => {
      expect(clampInt(50, 0, 100)).toBe(50);
      expect(clampInt(-5, 0, 100)).toBe(0);
      expect(clampInt(150, 0, 100)).toBe(100);
    });
  });

  describe("computeMonthlyRealReturnRate y applyMonthlyGrowthCents", () => {
    it("compone 12 meses de capitalización aproximadamente al tipo anual", () => {
      const monthlyRate = computeMonthlyRealReturnRate(500); // 5,00 %
      let capital = 10_000_000; // 100.000,00 €
      for (let month = 0; month < 12; month += 1) {
        capital = applyMonthlyGrowthCents(capital, monthlyRate).nextCapitalCents;
      }
      expect(Math.abs(capital - 10_500_000)).toBeLessThanOrEqual(5);
    });

    it("con tipo 0 % devuelve crecimiento 0 y capital inalterado", () => {
      const rate = computeMonthlyRealReturnRate(0);
      expect(rate).toBe(0);
      expect(applyMonthlyGrowthCents(5_000_000, rate)).toEqual({
        nextCapitalCents: 5_000_000,
        growthCents: 0,
      });
    });

    it("con tipo negativo reduce el capital sin bajar de 0", () => {
      const rate = computeMonthlyRealReturnRate(-500); // -5 %
      const result = applyMonthlyGrowthCents(1_000_000, rate);
      expect(result.growthCents).toBeLessThan(0);
      expect(result.nextCapitalCents).toBe(1_000_000 + result.growthCents);
      expect(applyMonthlyGrowthCents(0, rate)).toEqual({
        nextCapitalCents: 0,
        growthCents: 0,
      });
    });
  });

  describe("discountNonIndexedAmountCents", () => {
    it("mantiene el importe intacto en el año 0 o con inflación 0", () => {
      expect(discountNonIndexedAmountCents(110_000, 200, 0)).toBe(110_000);
      expect(discountNonIndexedAmountCents(110_000, 0, 10)).toBe(110_000);
    });

    it("descuenta la erosión real compuesta al 2 % anual", () => {
      // 110.000 / (1.02)^10 = 90.238,31... -> 90.238 céntimos
      expect(discountNonIndexedAmountCents(110_000, 200, 10)).toBe(90_238);
      // 110.000 / (1.02)^13 = 85.033,66... -> 85.034 céntimos
      expect(discountNonIndexedAmountCents(110_000, 200, 13)).toBe(85_034);
    });
  });

  describe("computeMonthlyWithdrawal", () => {
    it("aplica 0 € de impuesto cuando no hay plusvalía latente (capital === costBasis)", () => {
      const res = computeMonthlyWithdrawal({
        capitalCents: 10_000_000,
        costBasisCents: 10_000_000,
        netNeededCents: 200_000,
        withdrawalTaxRateBps: 1900,
      });
      expect(res).toEqual({
        depleted: false,
        netWithdrawalCents: 200_000,
        grossWithdrawalCents: 200_000,
        estimatedTaxCents: 0,
        nextCapitalCents: 9_800_000,
        nextCostBasisCents: 9_800_000,
      });
    });

    it("grava únicamente la fracción de plusvalía latente y reduce el costBasis proporcionalmente", () => {
      // Capital 100.000 €, coste base 50.000 € -> gainFraction = 0,5
      // Retención efectiva = 0,19 * 0,5 = 0,095 (9,5 %)
      // Necesidad neta 1.000 € (100.000 cents) -> bruto = 100.000 / 0,905 = 110.497 cents
      const res = computeMonthlyWithdrawal({
        capitalCents: 10_000_000,
        costBasisCents: 5_000_000,
        netNeededCents: 100_000,
        withdrawalTaxRateBps: 1900,
      });
      expect(res.depleted).toBe(false);
      expect(res.netWithdrawalCents).toBe(100_000);
      expect(res.grossWithdrawalCents).toBe(110_497);
      expect(res.estimatedTaxCents).toBe(10_497);
      expect(res.grossWithdrawalCents).toBe(
        res.netWithdrawalCents + res.estimatedTaxCents,
      );
      expect(res.nextCapitalCents).toBe(9_889_503);
      // costBasis proporcional: 5_000_000 * (9_889_503 / 10_000_000) = 4_944_752
      expect(res.nextCostBasisCents).toBe(4_944_752);
    });

    it("con withdrawalTaxRateBps = 0 no genera impuesto aunque exista plusvalía", () => {
      const res = computeMonthlyWithdrawal({
        capitalCents: 10_000_000,
        costBasisCents: 2_000_000,
        netNeededCents: 100_000,
        withdrawalTaxRateBps: 0,
      });
      expect(res.depleted).toBe(false);
      expect(res.estimatedTaxCents).toBe(0);
      expect(res.grossWithdrawalCents).toBe(100_000);
      expect(res.nextCapitalCents).toBe(9_900_000);
      expect(res.nextCostBasisCents).toBe(1_980_000);
    });

    it("detecta agotamiento cuando capital < rescate bruto necesario y liquida el saldo", () => {
      // Capital 100.000 cents, coste base 0 -> gainFraction = 1, effectiveTax = 0,19
      // Necesidad neta 90.000 cents -> bruto necesario 111.111 > 100.000 -> agotamiento
      const res = computeMonthlyWithdrawal({
        capitalCents: 100_000,
        costBasisCents: 0,
        netNeededCents: 90_000,
        withdrawalTaxRateBps: 1900,
      });
      expect(res).toEqual({
        depleted: true,
        grossWithdrawalCents: 100_000,
        estimatedTaxCents: 19_000,
        netWithdrawalCents: 81_000,
        nextCapitalCents: 0,
        nextCostBasisCents: 0,
      });
    });

    it("acota el tipo efectivo máximo al 50 %", () => {
      const res = computeMonthlyWithdrawal({
        capitalCents: 10_000_000,
        costBasisCents: 0,
        netNeededCents: 100_000,
        withdrawalTaxRateBps: 8000,
      });
      expect(res.grossWithdrawalCents).toBe(200_000);
      expect(res.estimatedTaxCents).toBe(100_000);
    });
  });

  describe("scaleCostBasisForCapitalOverride", () => {
    it("escala proporcionalmente el coste base manteniendo la ratio de plusvalía latente", () => {
      expect(
        scaleCostBasisForCapitalOverride({
          observedCapitalCents: 10_000_000,
          observedCostBasisCents: 8_000_000,
          overrideCapitalCents: 15_000_000,
        }),
      ).toBe(12_000_000);
    });

    it("si no hay cartera observada asigna 100 % coste base (0 % plusvalía inicial)", () => {
      expect(
        scaleCostBasisForCapitalOverride({
          observedCapitalCents: 0,
          observedCostBasisCents: 0,
          overrideCapitalCents: 20_000_000,
        }),
      ).toBe(20_000_000);
    });

    it("devuelve 0 si el capital override es 0", () => {
      expect(
        scaleCostBasisForCapitalOverride({
          observedCapitalCents: 10_000_000,
          observedCostBasisCents: 5_000_000,
          overrideCapitalCents: 0,
        }),
      ).toBe(0);
    });
  });

  describe("computeRatioBps y computeCoverageTenths", () => {
    it("calcula ratios en bps y cobertura en décimas de mes en BigInt", () => {
      expect(computeRatioBps(400_000, 10_000_000)).toBe(400);
      expect(computeRatioBps(400_000, 0)).toBe(0);
      expect(computeCoverageTenths(2_400_000, 100_000)).toBe(240);
      expect(computeCoverageTenths(2_400_000, 0)).toBeNull();
    });
  });
});
