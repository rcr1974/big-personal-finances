import { describe, expect, it } from "vitest";
import {
  CreateVehicleInputSchema,
  InfoUnitsSchema,
  ListVehiclesQuerySchema,
  ListVehiclesResponseSchema,
  UpdateVehicleInputSchema,
  VEHICLE_DUPLICATE_ACTIVE_CODE,
  VEHICLE_DUPLICATE_ARCHIVED_CODE,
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

      const withYahoo = CreateVehicleInputSchema.parse({
        name: "Vanguard FTSE All-World",
        isinOrTicker: "IE00BK5BQT80",
        yahooTicker: "  vwce.de  ",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 50_000,
        startMonth: "2026-01",
      });
      expect(withYahoo.yahooTicker).toBe("VWCE.DE");
      expect(
        CreateVehicleInputSchema.safeParse({
          name: "Bad Yahoo",
          yahooTicker: "https://evil.com",
          type: "etf",
          institution: "MyInvestor",
          initialValueCents: 0,
          startMonth: "2026-01",
        }).success,
      ).toBe(false);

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
          type: "index",
          institution: "MyInvestor",
          initialValueCents: 10_000,
          startMonth: "2026-01",
        }).success,
      ).toBe(false);

      expect(
        CreateVehicleInputSchema.safeParse({
          name: "Fondo",
          type: "Invalid-Type!",
          institution: "MyInvestor",
          initialValueCents: 10_000,
          startMonth: "2026-01",
        }).success,
      ).toBe(false);
    });

    it("acepta bucketKey y kidRiskLevel opcionales/nullable y rechaza valores inválidos", () => {
      const parsed = CreateVehicleInputSchema.parse({
        name: "Vanguard Global Stock",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
        bucketKey: "liquid_growth",
        kidRiskLevel: 4,
      });
      expect(parsed.bucketKey).toBe("liquid_growth");
      expect(parsed.kidRiskLevel).toBe(4);

      expect(
        CreateVehicleInputSchema.safeParse({
          name: "Fondo",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 10_000,
          startMonth: "2026-01",
          bucketKey: "bad_bucket",
        }).success,
      ).toBe(false);

      expect(
        CreateVehicleInputSchema.safeParse({
          name: "Fondo",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 10_000,
          startMonth: "2026-01",
          kidRiskLevel: 3.5,
        }).success,
      ).toBe(false);
    });

    it("acepta allowArchivedDuplicate opcional y expone códigos de conflicto de duplicados", () => {
      expect(VEHICLE_DUPLICATE_ACTIVE_CODE).toBe("VEHICLE_DUPLICATE_ACTIVE");
      expect(VEHICLE_DUPLICATE_ARCHIVED_CODE).toBe(
        "VEHICLE_DUPLICATE_ARCHIVED",
      );

      const confirmed = CreateVehicleInputSchema.parse({
        name: "Azvalor Internacional",
        yahooTicker: "0P000171H9.F",
        type: "fund",
        institution: "Azvalor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
        allowArchivedDuplicate: true,
      });
      expect(confirmed.allowArchivedDuplicate).toBe(true);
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
        yahooTicker: "  0p00000rqc.f ",
      });
      expect(clearedIsin).toEqual({
        isinOrTicker: null,
        yahooTicker: "0P00000RQC.F",
      });
      expect(UpdateVehicleInputSchema.parse({ yahooTicker: "" })).toEqual({
        yahooTicker: null,
      });
      expect(
        UpdateVehicleInputSchema.safeParse({ yahooTicker: "VWCE/DE" }).success,
      ).toBe(false);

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
      expect(
        UpdateVehicleInputSchema.safeParse({ kidRiskLevel: 9 }).success,
      ).toBe(false);
      expect(
        UpdateVehicleInputSchema.safeParse({ bucketKey: "unknown" }).success,
      ).toBe(false);
    });

    it("acepta actualizar o limpiar a null bucketKey y kidRiskLevel", () => {
      expect(
        UpdateVehicleInputSchema.parse({
          bucketKey: "alternatives_illiquid",
          kidRiskLevel: 6,
        }),
      ).toEqual({
        bucketKey: "alternatives_illiquid",
        kidRiskLevel: 6,
      });
      expect(
        UpdateVehicleInputSchema.parse({
          bucketKey: null,
          kidRiskLevel: null,
        }),
      ).toEqual({
        bucketKey: null,
        kidRiskLevel: null,
      });
    });

    it("acepta allowArchivedDuplicate junto a campos editables, pero lo rechaza si viene solo", () => {
      expect(
        UpdateVehicleInputSchema.safeParse({
          allowArchivedDuplicate: true,
        }).success,
      ).toBe(false);

      expect(
        UpdateVehicleInputSchema.parse({
          yahooTicker: "0p000171h9.f",
          allowArchivedDuplicate: true,
        }),
      ).toEqual({
        yahooTicker: "0P000171H9.F",
        allowArchivedDuplicate: true,
      });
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
        ListVehiclesQuerySchema.safeParse({ type: "index" }).success,
      ).toBe(false);
      expect(
        ListVehiclesQuerySchema.safeParse({ type: "Invalid-Type" }).success,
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
        yahooTicker: "0P00000RQC.F",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        currentValueCents: 120_000,
        startMonth: "2026-01",
        infoUnits: "10.5",
        infoUnitPriceCents: 11_428,
        infoUpdatedAt: "2026-03-01T10:00:00.000Z",
        bucketKey: "liquid_growth",
        kidRiskLevel: 4,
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
