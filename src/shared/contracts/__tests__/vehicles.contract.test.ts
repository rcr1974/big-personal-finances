import { describe, expect, it } from "vitest";
import {
  CreateVehicleInputSchema,
  InfoUnitsSchema,
  ListVehiclesQuerySchema,
  ListVehiclesResponseSchema,
  UpdateVehicleInputSchema,
  VehicleDtoSchema,
} from "@/shared/contracts/vehicles.contract";

describe("vehicles.contract — esquemas Zod", () => {
  describe("InfoUnitsSchema", () => {
    it("acepta enteros y decimales positivos con hasta 8 decimales", () => {
      expect(InfoUnitsSchema.parse("  12.3456  ")).toBe("12.3456");
      expect(InfoUnitsSchema.parse("100")).toBe("100");
      expect(InfoUnitsSchema.parse("0.12345678")).toBe("0.12345678");
    });

    it("rechaza letras, negativos, comas o más de 8 decimales", () => {
      expect(InfoUnitsSchema.safeParse("-10.5").success).toBe(false);
      expect(InfoUnitsSchema.safeParse("10,5").success).toBe(false);
      expect(InfoUnitsSchema.safeParse("abc").success).toBe(false);
      expect(InfoUnitsSchema.safeParse("1.123456789").success).toBe(false);
      expect(InfoUnitsSchema.safeParse("").success).toBe(false);
    });
  });

  describe("CreateVehicleInputSchema", () => {
    it("acepta un vehículo válido, normaliza isinOrTicker a mayúsculas y convierte cadena vacía en null", () => {
      const parsed = CreateVehicleInputSchema.parse({
        name: "  MSCI World Index  ",
        isinOrTicker: "  ie00b4l5y983  ",
        type: "etf",
        institution: "  MyInvestor  ",
        initialValueCents: 150_000,
        startMonth: "2026-01",
        infoUnits: "12.5",
        infoUnitPriceCents: 12_000,
      });

      expect(parsed).toEqual({
        name: "MSCI World Index",
        isinOrTicker: "IE00B4L5Y983",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 150_000,
        startMonth: "2026-01",
        infoUnits: "12.5",
        infoUnitPriceCents: 12_000,
      });

      const emptyIsin = CreateVehicleInputSchema.parse({
        name: "Fondo Indexado",
        isinOrTicker: "   ",
        type: "fund",
        institution: "Indexa",
        initialValueCents: 0,
        startMonth: "2026-02",
      });

      expect(emptyIsin.isinOrTicker).toBeNull();
      expect(emptyIsin.infoUnits).toBeNull();
      expect(emptyIsin.infoUnitPriceCents).toBeNull();
    });

    it("rechaza name vacío, initialValueCents < 0, infoUnits inválidas y tipo fuera de enum", () => {
      expect(
        CreateVehicleInputSchema.safeParse({
          name: "   ",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 0,
          startMonth: "2026-01",
        }).success,
      ).toBe(false);

      expect(
        CreateVehicleInputSchema.safeParse({
          name: "Fondo",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: -1,
          startMonth: "2026-01",
        }).success,
      ).toBe(false);

      expect(
        CreateVehicleInputSchema.safeParse({
          name: "Fondo",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 10_000,
          startMonth: "2026-01",
          infoUnits: "10abc",
        }).success,
      ).toBe(false);

      expect(
        CreateVehicleInputSchema.safeParse({
          name: "Fondo",
          type: "crypto",
          institution: "MyInvestor",
          initialValueCents: 10_000,
          startMonth: "2026-01",
        }).success,
      ).toBe(false);
    });
  });

  describe("UpdateVehicleInputSchema", () => {
    it("acepta actualización parcial, normaliza isinOrTicker y rechaza objeto vacío", () => {
      const parsed = UpdateVehicleInputSchema.parse({
        isinOrTicker: "  vwce  ",
        infoUnits: null,
      });
      expect(parsed).toEqual({
        isinOrTicker: "VWCE",
        infoUnits: null,
      });

      const clearedIsin = UpdateVehicleInputSchema.parse({
        isinOrTicker: "",
      });
      expect(clearedIsin).toEqual({ isinOrTicker: null });

      expect(UpdateVehicleInputSchema.safeParse({}).success).toBe(false);
      expect(
        UpdateVehicleInputSchema.safeParse({ name: undefined }).success,
      ).toBe(false);
    });

    it("rechaza initialValueCents negativo o infoUnitPriceCents negativo", () => {
      expect(
        UpdateVehicleInputSchema.safeParse({ initialValueCents: -100 }).success,
      ).toBe(false);
      expect(
        UpdateVehicleInputSchema.safeParse({ infoUnitPriceCents: -1 }).success,
      ).toBe(false);
    });
  });

  describe("ListVehiclesQuerySchema", () => {
    it("parsea filtros opcionales y transforma includeArchived a booleano", () => {
      expect(ListVehiclesQuerySchema.parse({})).toEqual({
        includeArchived: false,
      });
      expect(
        ListVehiclesQuerySchema.parse({
          search: "  msci  ",
          type: "etf",
          institution: "  MyInvestor  ",
          includeArchived: "true",
        }),
      ).toEqual({
        search: "msci",
        type: "etf",
        institution: "MyInvestor",
        includeArchived: true,
      });
    });

    it("rechaza valores inválidos en type o includeArchived", () => {
      expect(
        ListVehiclesQuerySchema.safeParse({ type: "bond" }).success,
      ).toBe(false);
      expect(
        ListVehiclesQuerySchema.safeParse({ includeArchived: "si" }).success,
      ).toBe(false);
    });
  });

  describe("VehicleDtoSchema y ListVehiclesResponseSchema", () => {
    it("valida DTO y respuesta completa de listado", () => {
      const dto = VehicleDtoSchema.parse({
        id: "550e8400-e29b-41d4-a716-446655440000",
        name: "Vanguard Global Stock",
        isinOrTicker: "IE00B03HCZ61",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        currentValueCents: 120_000,
        startMonth: "2026-01",
        infoUnits: "10.5",
        infoUnitPriceCents: 11_428,
        infoUpdatedAt: "2026-03-01T10:00:00.000Z",
        hasHistory: true,
        archivedAt: null,
        createdAt: "2026-01-01T10:00:00.000Z",
        updatedAt: "2026-03-01T10:00:00.000Z",
      });

      const listResponse = ListVehiclesResponseSchema.parse({
        vehicles: [dto],
        totalActiveValueCents: 120_000,
        availableInstitutions: ["MyInvestor"],
      });

      expect(listResponse.vehicles).toHaveLength(1);
      expect(listResponse.availableInstitutions).toEqual(["MyInvestor"]);
    });
  });
});
