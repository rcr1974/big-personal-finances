import { describe, expect, it } from "vitest";
import {
  createCatalogOption,
  generateCatalogKeySlug,
  normalizeCatalogLabel,
  sortCatalogOptions,
  updateCatalogOption,
} from "@/domain/entities/CatalogOption";
import { ValidationError } from "@/domain/errors/DomainError";
import {
  buildDefaultCatalogOptions,
  buildMissingDefaultCatalogOptions,
  DEFAULT_ACCOUNT_TYPE_SEEDS,
  DEFAULT_VEHICLE_TYPE_SEEDS,
} from "@/domain/services/CatalogOptionSeed";
import {
  CatalogKeySchema,
  CreateCatalogOptionInputSchema,
  UpdateCatalogOptionInputSchema,
} from "@/shared/contracts/catalog-options.contract";

const NOW = "2026-06-15T10:00:00.000Z";
const USER_ID = "local-user";

describe("CatalogOption contratos, entidad y semilla", () => {
  describe("normalizeCatalogLabel y generateCatalogKeySlug", () => {
    it("normaliza etiquetas eliminando tildes, mayúsculas y espacios repetidos", () => {
      expect(normalizeCatalogLabel("  Cártera   de   Fondos ")).toBe(
        "cartera de fondos",
      );
      expect(normalizeCatalogLabel("Acción")).toBe("accion");
    });

    it("genera slugs ASCII seguros y resuelve colisiones y claves reservadas", () => {
      const existing = new Set(["cartera_de_fondos"]);

      expect(generateCatalogKeySlug("Cartera de fondos", new Set())).toBe(
        "cartera_de_fondos",
      );
      expect(generateCatalogKeySlug("Cartera de fondos", existing)).toBe(
        "cartera_de_fondos_2",
      );
      expect(generateCatalogKeySlug("Índice", new Set())).toBe("indice");
      expect(generateCatalogKeySlug("index", new Set())).toBe("custom_index");
      expect(generateCatalogKeySlug("liquidity", new Set())).toBe(
        "custom_liquidity",
      );
      expect(generateCatalogKeySlug("all", new Set())).toBe("custom_all");
      expect(generateCatalogKeySlug("100% Renta Fija", new Set())).toBe(
        "custom_100_renta_fija",
      );
      expect(generateCatalogKeySlug("!!!", new Set())).toBe("custom_tipo");
    });

    it("valida CatalogKeySchema bloqueando claves reservadas y formatos inválidos", () => {
      expect(CatalogKeySchema.safeParse("fund_portfolio").success).toBe(true);
      expect(CatalogKeySchema.safeParse("checking").success).toBe(true);
      expect(CatalogKeySchema.safeParse("index").success).toBe(false);
      expect(CatalogKeySchema.safeParse("liquidity").success).toBe(false);
      expect(CatalogKeySchema.safeParse("all").success).toBe(false);
      expect(CatalogKeySchema.safeParse("unassigned").success).toBe(false);
      expect(CatalogKeySchema.safeParse("Invalid-Key").success).toBe(false);
      expect(CatalogKeySchema.safeParse("1abc").success).toBe(false);
    });
  });

  describe("createCatalogOption y updateCatalogOption", () => {
    it("crea una opción válida derivando shortLabel si no se informa", () => {
      const option = createCatalogOption({
        id: crypto.randomUUID(),
        userId: USER_ID,
        catalogType: "vehicle_type",
        key: "cartera_gestionada",
        label: "  Cartera gestionada  ",
        shortLabel: null,
        sortOrder: 5,
        isSystem: false,
        isActive: true,
        nowIso: NOW,
      });

      expect(option.label).toBe("Cartera gestionada");
      expect(option.normalizedLabel).toBe("cartera gestionada");
      expect(option.shortLabel).toBe("Cartera gestionada");
      expect(option.isSystem).toBe(false);
      expect(option.isActive).toBe(true);
    });

    it("trunca shortLabel derivado a 20 caracteres cuando label es largo", () => {
      const option = createCatalogOption({
        id: crypto.randomUUID(),
        userId: USER_ID,
        catalogType: "vehicle_type",
        key: "cartera_indexada_global",
        label: "Cartera indexada automatizada global",
        shortLabel: undefined,
        sortOrder: 6,
        isSystem: false,
        isActive: true,
        nowIso: NOW,
      });

      expect(option.shortLabel.length).toBeLessThanOrEqual(20);
      expect(option.shortLabel).toBe("Cartera indexada aut");
    });

    it("rechaza claves reservadas o etiquetas vacías con ValidationError", () => {
      expect(() =>
        createCatalogOption({
          id: crypto.randomUUID(),
          userId: USER_ID,
          catalogType: "vehicle_type",
          key: "index",
          label: "Índice",
          sortOrder: 1,
          isSystem: false,
          isActive: true,
          nowIso: NOW,
        }),
      ).toThrow(ValidationError);

      expect(() =>
        createCatalogOption({
          id: crypto.randomUUID(),
          userId: USER_ID,
          catalogType: "account_type",
          key: "cuenta_nueva",
          label: "   ",
          sortOrder: 1,
          isSystem: false,
          isActive: true,
          nowIso: NOW,
        }),
      ).toThrow(ValidationError);
    });

    it("actualiza etiqueta, normalizedLabel, shortLabel, orden y estado", () => {
      const base = createCatalogOption({
        id: crypto.randomUUID(),
        userId: USER_ID,
        catalogType: "vehicle_type",
        key: "fund_portfolio",
        label: "Cartera de fondos",
        shortLabel: "Cartera",
        sortOrder: 1,
        isSystem: true,
        isActive: true,
        nowIso: NOW,
      });

      const updated = updateCatalogOption(
        base,
        {
          label: "Cartera Bancaria",
          shortLabel: "C. Bancaria",
          sortOrder: 3,
          isActive: false,
        },
        "2026-06-16T12:00:00.000Z",
      );

      expect(updated.key).toBe("fund_portfolio");
      expect(updated.label).toBe("Cartera Bancaria");
      expect(updated.normalizedLabel).toBe("cartera bancaria");
      expect(updated.shortLabel).toBe("C. Bancaria");
      expect(updated.sortOrder).toBe(3);
      expect(updated.isActive).toBe(false);
      expect(updated.updatedAt).toBe("2026-06-16T12:00:00.000Z");
    });

    it("ordena opciones por sortOrder ascendente y luego label", () => {
      const a = createCatalogOption({
        id: "1",
        userId: USER_ID,
        catalogType: "account_type",
        key: "zeta",
        label: "Zeta",
        sortOrder: 2,
        isSystem: false,
        isActive: true,
        nowIso: NOW,
      });
      const b = createCatalogOption({
        id: "2",
        userId: USER_ID,
        catalogType: "account_type",
        key: "alfa",
        label: "Alfa",
        sortOrder: 1,
        isSystem: false,
        isActive: true,
        nowIso: NOW,
      });

      expect(sortCatalogOptions([a, b]).map((item) => item.key)).toEqual([
        "alfa",
        "zeta",
      ]);
    });
  });

  describe("contratos de entrada Zod", () => {
    it("valida creación y exige al menos un campo en actualización", () => {
      expect(
        CreateCatalogOptionInputSchema.safeParse({
          catalogType: "vehicle_type",
          label: "Criptomoneda",
          shortLabel: "Cripto",
        }).success,
      ).toBe(true);

      expect(UpdateCatalogOptionInputSchema.safeParse({}).success).toBe(false);
      expect(
        UpdateCatalogOptionInputSchema.safeParse({ isActive: false }).success,
      ).toBe(true);
    });
  });

  describe("CatalogOptionSeed", () => {
    it("genera los 4 tipos de cuenta y 5 tipos de vehículo incluyendo Cartera de fondos", () => {
      let seq = 0;
      const seeded = buildDefaultCatalogOptions(
        USER_ID,
        NOW,
        () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`,
      );

      expect(DEFAULT_ACCOUNT_TYPE_SEEDS).toHaveLength(4);
      expect(DEFAULT_VEHICLE_TYPE_SEEDS).toHaveLength(5);
      expect(seeded).toHaveLength(9);

      const portfolioSeed = seeded.find(
        (item) =>
          item.catalogType === "vehicle_type" && item.key === "fund_portfolio",
      );
      expect(portfolioSeed).toBeDefined();
      expect(portfolioSeed?.label).toBe("Cartera de fondos");
      expect(portfolioSeed?.shortLabel).toBe("Cartera");
      expect(portfolioSeed?.isSystem).toBe(true);
      expect(portfolioSeed?.isActive).toBe(true);
    });

    it("devuelve solo las semillas faltantes de forma idempotente", () => {
      let seq = 0;
      const full = buildDefaultCatalogOptions(
        USER_ID,
        NOW,
        () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`,
      );

      expect(
        buildMissingDefaultCatalogOptions(USER_ID, full, NOW, () => "unused"),
      ).toHaveLength(0);

      const withoutPortfolio = full.filter(
        (item) => item.key !== "fund_portfolio",
      );
      const missing = buildMissingDefaultCatalogOptions(
        USER_ID,
        withoutPortfolio,
        NOW,
        () => "00000000-0000-4000-8000-000000000099",
      );
      expect(missing).toHaveLength(1);
      expect(missing[0]?.key).toBe("fund_portfolio");
    });
  });
});
