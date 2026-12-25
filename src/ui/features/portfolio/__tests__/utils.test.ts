import { describe, expect, it } from "vitest";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import {
  computeInformativeTotalCents,
  extractAvailableInstitutions,
  filterPortfolioPositions,
  formatInformativePosition,
  normalizeInfoUnitsInput,
} from "@/ui/features/portfolio/utils";

function buildPosition(
  overrides: Partial<PortfolioPositionDto["vehicle"]>,
): PortfolioPositionDto {
  return {
    vehicle: {
      id: "veh-1",
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 100000,
      startMonth: "2025-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: null,
      kidRiskLevel: null,
      archivedAt: null,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
      currentValueCents: 120000,
      hasHistory: false,
      ...overrides,
    },
    netContributedCents: 100000,
    currentValueCents: 120000,
    gainLossCents: 20000,
    gainLossRatio: 0.2,
    weightRatio: 1,
    isEstimated: false,
    lastValuationMonth: "2025-06",
  };
}

describe("portfolio utils", () => {
  describe("normalizeInfoUnitsInput", () => {
    it("recorta espacios, convierte coma decimal a punto y devuelve null si queda vacío", () => {
      expect(normalizeInfoUnitsInput("  12,3456  ")).toBe("12.3456");
      expect(normalizeInfoUnitsInput("10.5")).toBe("10.5");
      expect(normalizeInfoUnitsInput("   ")).toBeNull();
      expect(normalizeInfoUnitsInput("")).toBeNull();
    });
  });

  describe("computeInformativeTotalCents", () => {
    it("calcula el producto redondeado exactamente al céntimo más cercano sin drift binario", () => {
      // 10.5 * 123,45 € = 1.296,225 € -> 1.296,23 € (129623 céntimos)
      expect(computeInformativeTotalCents("10.5", 12345)).toBe(129623);
      // Acepta coma decimal en UI
      expect(computeInformativeTotalCents("10,5", 12345)).toBe(129623);
      // Evita imprecisión IEEE-754 (0.1 * 300 = 30, 0.29 * 100 = 29)
      expect(computeInformativeTotalCents("0.1", 300)).toBe(30);
      expect(computeInformativeTotalCents("0.29", 100)).toBe(29);
      // Hasta 8 decimales con redondeo half-up exacto
      expect(computeInformativeTotalCents("312,5", 10272)).toBe(3210000);
      expect(computeInformativeTotalCents("1.00000001", 100)).toBe(100);
      expect(computeInformativeTotalCents("0.005", 100)).toBe(1);
      expect(computeInformativeTotalCents("0.00499999", 100)).toBe(0);
      // Entero sin decimales
      expect(computeInformativeTotalCents("25", 4000)).toBe(100000);
      // Cero unidades o precio cero
      expect(computeInformativeTotalCents("0", 12345)).toBe(0);
      expect(computeInformativeTotalCents("10.5", 0)).toBe(0);
    });

    it("devuelve null ante entradas vacías o inválidas", () => {
      expect(computeInformativeTotalCents("", 12345)).toBeNull();
      expect(computeInformativeTotalCents("   ", 12345)).toBeNull();
      expect(computeInformativeTotalCents("10.5", null)).toBeNull();
      expect(computeInformativeTotalCents("-5", 1000)).toBeNull();
      expect(computeInformativeTotalCents("abc", 1000)).toBeNull();
      expect(computeInformativeTotalCents("1.234567891", 1000)).toBeNull();
      expect(computeInformativeTotalCents("10.5", -100)).toBeNull();
      expect(computeInformativeTotalCents("10.5", 12.5)).toBeNull();
    });
  });

  describe("extractAvailableInstitutions", () => {
    it("devuelve entidades únicas ordenadas alfabéticamente en español", () => {
      const positions = [
        buildPosition({ id: "1", institution: "MyInvestor" }),
        buildPosition({ id: "2", institution: "Indexa Capital" }),
        buildPosition({ id: "3", institution: "MyInvestor" }),
        buildPosition({ id: "4", institution: "Ábaco" }),
      ];

      expect(extractAvailableInstitutions(positions)).toEqual([
        "Ábaco",
        "Indexa Capital",
        "MyInvestor",
      ]);
    });
  });

  describe("filterPortfolioPositions", () => {
    const positions = [
      buildPosition({
        id: "1",
        name: "Fidelity MSCI World",
        isinOrTicker: "IE00BYX5NX33",
        type: "fund",
        institution: "MyInvestor",
      }),
      buildPosition({
        id: "2",
        name: "Vanguard FTSE All-World",
        isinOrTicker: "VWCE",
        type: "etf",
        institution: "Interactive Brokers",
      }),
      buildPosition({
        id: "3",
        name: "Plan Pensiones Indexado",
        isinOrTicker: null,
        type: "pension_plan",
        institution: "Indexa Capital",
      }),
    ];

    it("filtra por búsqueda en nombre o ISIN, tipo y entidad", () => {
      expect(
        filterPortfolioPositions(positions, { search: "vwce" }).map(
          (pos) => pos.vehicle.id,
        ),
      ).toEqual(["2"]);

      expect(
        filterPortfolioPositions(positions, {
          search: "world",
          type: "fund",
          institution: "MyInvestor",
        }).map((pos) => pos.vehicle.id),
      ).toEqual(["1"]);

      expect(
        filterPortfolioPositions(positions, { search: "" }).map(
          (pos) => pos.vehicle.id,
        ),
      ).toEqual(["1", "2", "3"]);
    });
  });

  describe("formatInformativePosition", () => {
    it("formatea unidades y precio según los campos presentes", () => {
      expect(formatInformativePosition("12.5", 10250)).toContain("12.5 uds · ");
      expect(formatInformativePosition("12.5", 10250)).toContain("102,50");
      expect(formatInformativePosition("12.5", null)).toBe("12.5 uds");
      expect(formatInformativePosition(null, 10250)).toContain("/ ud");
      expect(formatInformativePosition(null, null)).toBeNull();
    });
  });
});
