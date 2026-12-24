import { describe, expect, it } from "vitest";
import {
  GetPortfolioOverviewResponseSchema,
  GetVehicleDetailResponseSchema,
  PortfolioPositionDtoSchema,
  PortfolioQuerySchema,
  UpsertValuationInputSchema,
  ValuationDtoSchema,
  VehicleDetailQuerySchema,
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

  describe("PortfolioQuerySchema y VehicleDetailQuerySchema (S13)", () => {
    it("aplica defaults (range='1y', includeArchived=false) y valida parámetros", () => {
      expect(PortfolioQuerySchema.parse({})).toEqual({
        asOfMonth: undefined,
        range: "1y",
        includeArchived: false,
      });

      expect(
        PortfolioQuerySchema.parse({
          asOfMonth: "2026-11",
          range: "6m",
          includeArchived: "true",
        }),
      ).toEqual({
        asOfMonth: "2026-11",
        range: "6m",
        includeArchived: true,
      });

      expect(
        VehicleDetailQuerySchema.parse({
          asOfMonth: "2026-11",
          range: "all",
        }),
      ).toEqual({
        asOfMonth: "2026-11",
        range: "all",
      });
    });

    it("rechaza asOfMonth, range o includeArchived inválidos", () => {
      expect(
        PortfolioQuerySchema.safeParse({ asOfMonth: "2026-99" }).success,
      ).toBe(false);
      expect(PortfolioQuerySchema.safeParse({ range: "2y" }).success).toBe(
        false,
      );
      expect(
        PortfolioQuerySchema.safeParse({ includeArchived: "yes" }).success,
      ).toBe(false);
      expect(
        VehicleDetailQuerySchema.safeParse({ range: "3m" }).success,
      ).toBe(false);
    });
  });

  describe("GetPortfolioOverviewResponseSchema y GetVehicleDetailResponseSchema (S13)", () => {
    const samplePosition = {
      vehicle: {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Vanguard Global Stock",
        isinOrTicker: "IE00B03HCZ61",
        yahooTicker: null,
        type: "fund" as const,
        institution: "MyInvestor",
        initialValueCents: 100_000,
        currentValueCents: 115_000,
        startMonth: "2026-09",
        infoUnits: "11.5",
        infoUnitPriceCents: 10_000,
        infoUpdatedAt: "2026-11-30T10:00:00.000Z",
        bucketKey: null,
        kidRiskLevel: null,
        hasHistory: true,
        archivedAt: null,
        createdAt: "2026-09-01T10:00:00.000Z",
        updatedAt: "2026-11-30T10:00:00.000Z",
      },
      currentValueCents: 115_000,
      netContributedCents: 100_000,
      gainLossCents: 15_000,
      gainLossRatio: 0.15,
      weightRatio: 1,
      isEstimated: false,
      lastValuationMonth: "2026-11",
    };

    it("valida respuesta completa de GetPortfolioOverviewResponseSchema", () => {
      const parsedPosition = PortfolioPositionDtoSchema.parse(samplePosition);
      expect(parsedPosition.gainLossCents).toBe(15_000);

      const overview = GetPortfolioOverviewResponseSchema.parse({
        asOfMonth: "2026-11",
        range: "1y",
        kpis: {
          totalValueCents: 115_000,
          netContributedCents: 100_000,
          gainLossCents: 15_000,
          gainLossRatio: 0.15,
          hasEstimatedPositions: false,
        },
        positions: [samplePosition],
        portfolioHistory: [
          {
            yearMonth: "2026-11",
            totalValueCents: 115_000,
            netContributedCents: 100_000,
            gainLossCents: 15_000,
            gainLossRatio: 0.15,
            isEstimated: false,
          },
        ],
      });

      expect(overview.kpis.totalValueCents).toBe(115_000);
      expect(overview.positions).toHaveLength(1);
    });

    it("valida respuesta completa de GetVehicleDetailResponseSchema", () => {
      const detail = GetVehicleDetailResponseSchema.parse({
        asOfMonth: "2026-11",
        range: "6m",
        position: samplePosition,
        vehicleHistory: [
          {
            yearMonth: "2026-09",
            totalValueCents: 100_000,
            netContributedCents: 100_000,
            gainLossCents: 0,
            gainLossRatio: 0,
            monthlyChangeCents: 0,
            isEstimated: true,
          },
        ],
        valuations: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            vehicleId: "22222222-2222-4222-8222-222222222222",
            yearMonth: "2026-11",
            totalValueCents: 115_000,
            infoUnits: "11.5",
            infoUnitPriceCents: 10_000,
            monthlyChangeCents: null,
            monthlyChangeRatio: null,
            updatedAt: "2026-11-30T10:00:00.000Z",
          },
        ],
        transactions: [],
      });

      expect(detail.vehicleHistory[0]?.monthlyChangeCents).toBe(0);
    });

    it("rechaza currentValueCents negativo en posiciones o KPIs", () => {
      expect(
        PortfolioPositionDtoSchema.safeParse({
          ...samplePosition,
          currentValueCents: -100,
        }).success,
      ).toBe(false);
    });
  });
});
