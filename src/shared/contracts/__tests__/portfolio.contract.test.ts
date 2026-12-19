import { describe, expect, it } from "vitest";
import {
  UpsertValuationInputSchema,
  ValuationDtoSchema,
} from "@/shared/contracts/portfolio.contract";

describe("portfolio.contract (S12 — valoraciones)", () => {
  describe("UpsertValuationInputSchema", () => {
    it("acepta valoración con campos informativos opcionales y normaliza omitidos a null", () => {
      const parsedMinimal = UpsertValuationInputSchema.parse({
        totalValueCents: 0,
      });
      expect(parsedMinimal).toEqual({
        totalValueCents: 0,
        infoUnits: null,
        infoUnitPriceCents: null,
      });

      const parsedFull = UpsertValuationInputSchema.parse({
        totalValueCents: 155_000,
        infoUnits: " 15.5 ",
        infoUnitPriceCents: 10_000,
      });
      expect(parsedFull).toEqual({
        totalValueCents: 155_000,
        infoUnits: "15.5",
        infoUnitPriceCents: 10_000,
      });
    });

    it("rechaza totalValueCents negativo, decimales en céntimos o infoUnits inválido", () => {
      expect(
        UpsertValuationInputSchema.safeParse({ totalValueCents: -1 }).success,
      ).toBe(false);

      expect(
        UpsertValuationInputSchema.safeParse({ totalValueCents: 10.5 }).success,
      ).toBe(false);

      expect(
        UpsertValuationInputSchema.safeParse({
          totalValueCents: 100_000,
          infoUnits: "12,34",
        }).success,
      ).toBe(false);

      expect(
        UpsertValuationInputSchema.safeParse({
          totalValueCents: 100_000,
          infoUnitPriceCents: -5,
        }).success,
      ).toBe(false);
    });
  });

  describe("ValuationDtoSchema", () => {
    it("valida ValuationDto completo con variaciones numéricas o nulas", () => {
      const validWithChange = ValuationDtoSchema.parse({
        id: "11111111-1111-4111-8111-111111111111",
        vehicleId: "22222222-2222-4222-8222-222222222222",
        yearMonth: "2026-11",
        totalValueCents: 155_000,
        infoUnits: "15.5",
        infoUnitPriceCents: 10_000,
        monthlyChangeCents: 5_000,
        monthlyChangeRatio: 0.0333,
        updatedAt: "2026-11-30T10:00:00.000Z",
      });
      expect(validWithChange.monthlyChangeCents).toBe(5_000);

      const validFirst = ValuationDtoSchema.parse({
        id: "11111111-1111-4111-8111-111111111111",
        vehicleId: "22222222-2222-4222-8222-222222222222",
        yearMonth: "2026-09",
        totalValueCents: 150_000,
        infoUnits: null,
        infoUnitPriceCents: null,
        monthlyChangeCents: null,
        monthlyChangeRatio: null,
        updatedAt: "2026-09-30T10:00:00.000Z",
      });
      expect(validFirst.monthlyChangeCents).toBeNull();
      expect(validFirst.monthlyChangeRatio).toBeNull();
    });

    it("rechaza ValuationDto con yearMonth inválido o totalValueCents negativo", () => {
      expect(
        ValuationDtoSchema.safeParse({
          id: "11111111-1111-4111-8111-111111111111",
          vehicleId: "22222222-2222-4222-8222-222222222222",
          yearMonth: "2026-13",
          totalValueCents: 150_000,
          infoUnits: null,
          infoUnitPriceCents: null,
          monthlyChangeCents: null,
          monthlyChangeRatio: null,
          updatedAt: "2026-09-30T10:00:00.000Z",
        }).success,
      ).toBe(false);
    });
  });
});
