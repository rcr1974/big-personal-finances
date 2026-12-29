import { describe, expect, it } from "vitest";
import {
  AccountDtoSchema,
  CreateAccountInputSchema,
  ListAccountsQuerySchema,
  ListAccountsResponseSchema,
  UpdateAccountInputSchema,
} from "@/shared/contracts/accounts.contract";

describe("accounts.contract — esquemas Zod", () => {
  describe("CreateAccountInputSchema", () => {
    it("acepta una cuenta válida, recorta espacios y permite saldo inicial negativo o cero", () => {
      const parsed = CreateAccountInputSchema.parse({
        name: "  Cuenta Nómina  ",
        institution: "  ING  ",
        type: "checking",
        initialBalanceCents: -15_000,
        startMonth: "2026-01",
      });

      expect(parsed).toEqual({
        name: "Cuenta Nómina",
        institution: "ING",
        type: "checking",
        initialBalanceCents: -15_000,
        startMonth: "2026-01",
      });
    });

    it("rechaza name vacío o solo espacios", () => {
      const result = CreateAccountInputSchema.safeParse({
        name: "   ",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      });
      expect(result.success).toBe(false);
    });

    it("rechaza name o institution mayores de 80 caracteres", () => {
      const longName = CreateAccountInputSchema.safeParse({
        name: "a".repeat(81),
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      });
      expect(longName.success).toBe(false);

      const longInstitution = CreateAccountInputSchema.safeParse({
        name: "Cuenta",
        institution: "b".repeat(81),
        type: "savings",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      });
      expect(longInstitution.success).toBe(false);
    });

    it("rechaza startMonth inválido (2026-13) y initialBalanceCents decimal", () => {
      const badMonth = CreateAccountInputSchema.safeParse({
        name: "Cuenta",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_00,
        startMonth: "2026-13",
      });
      expect(badMonth.success).toBe(false);

      const decimalCents = CreateAccountInputSchema.safeParse({
        name: "Cuenta",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100.5,
        startMonth: "2026-01",
      });
      expect(decimalCents.success).toBe(false);
    });

    it("rechaza claves de tipo de cuenta reservadas o con formato inválido", () => {
      const reservedType = CreateAccountInputSchema.safeParse({
        name: "Cuenta",
        institution: "BBVA",
        type: "liquidity",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      });
      expect(reservedType.success).toBe(false);

      const invalidFormat = CreateAccountInputSchema.safeParse({
        name: "Cuenta",
        institution: "BBVA",
        type: "Tipo-Invalido!",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      });
      expect(invalidFormat.success).toBe(false);
    });

    it("acepta bucketKey y kidRiskLevel opcionales/nullable y rechaza valores inválidos", () => {
      const parsed = CreateAccountInputSchema.parse({
        name: "Cuenta Remunerada",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
        bucketKey: "safety_liquidity",
        kidRiskLevel: 0,
      });
      expect(parsed.bucketKey).toBe("safety_liquidity");
      expect(parsed.kidRiskLevel).toBe(0);

      const parsedNulls = CreateAccountInputSchema.parse({
        name: "Cuenta",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
        bucketKey: null,
        kidRiskLevel: null,
      });
      expect(parsedNulls.bucketKey).toBeNull();
      expect(parsedNulls.kidRiskLevel).toBeNull();

      expect(
        CreateAccountInputSchema.safeParse({
          name: "Cuenta",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 0,
          startMonth: "2026-01",
          bucketKey: "invalid_bucket",
        }).success,
      ).toBe(false);

      expect(
        CreateAccountInputSchema.safeParse({
          name: "Cuenta",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 0,
          startMonth: "2026-01",
          kidRiskLevel: 8,
        }).success,
      ).toBe(false);
    });
  });

  describe("UpdateAccountInputSchema", () => {
    it("acepta actualización parcial válida", () => {
      const parsed = UpdateAccountInputSchema.parse({
        name: "  Cuenta Principal  ",
        initialBalanceCents: 250_000,
      });

      expect(parsed).toEqual({
        name: "Cuenta Principal",
        initialBalanceCents: 250_000,
      });
    });

    it("rechaza objeto vacío o sin campos definidos", () => {
      expect(UpdateAccountInputSchema.safeParse({}).success).toBe(false);
      expect(
        UpdateAccountInputSchema.safeParse({ name: undefined }).success,
      ).toBe(false);
    });

    it("rechaza valores inválidos en campos opcionales", () => {
      expect(
        UpdateAccountInputSchema.safeParse({ startMonth: "2026-00" }).success,
      ).toBe(false);
      expect(
        UpdateAccountInputSchema.safeParse({ initialBalanceCents: 12.34 })
          .success,
      ).toBe(false);
      expect(
        UpdateAccountInputSchema.safeParse({ kidRiskLevel: -1 }).success,
      ).toBe(false);
      expect(
        UpdateAccountInputSchema.safeParse({ bucketKey: "other" }).success,
      ).toBe(false);
    });

    it("acepta actualizar o limpiar a null bucketKey y kidRiskLevel", () => {
      expect(
        UpdateAccountInputSchema.parse({
          bucketKey: "defensive_income",
          kidRiskLevel: 1,
        }),
      ).toEqual({
        bucketKey: "defensive_income",
        kidRiskLevel: 1,
      });
      expect(
        UpdateAccountInputSchema.parse({
          bucketKey: null,
          kidRiskLevel: null,
        }),
      ).toEqual({
        bucketKey: null,
        kidRiskLevel: null,
      });
    });
  });

  describe("ListAccountsQuerySchema", () => {
    it("transforma includeArchived opcional a booleano (false por defecto)", () => {
      expect(ListAccountsQuerySchema.parse({})).toEqual({
        includeArchived: false,
      });
      expect(
        ListAccountsQuerySchema.parse({ includeArchived: "false" }),
      ).toEqual({
        includeArchived: false,
      });
      expect(
        ListAccountsQuerySchema.parse({ includeArchived: "true" }),
      ).toEqual({
        includeArchived: true,
      });
    });

    it("rechaza valores no válidos en includeArchived", () => {
      expect(
        ListAccountsQuerySchema.safeParse({ includeArchived: "yes" }).success,
      ).toBe(false);
    });
  });

  describe("AccountDtoSchema y ListAccountsResponseSchema", () => {
    it("valida un DTO completo y la respuesta de listado", () => {
      const dto = AccountDtoSchema.parse({
        id: "550e8400-e29b-41d4-a716-446655440000",
        name: "Cuenta Remunerada",
        institution: "Trade Republic",
        type: "savings",
        initialBalanceCents: 100_000,
        currentBalanceCents: 125_000,
        startMonth: "2026-01",
        bucketKey: "safety_liquidity",
        kidRiskLevel: 0,
        hasHistory: true,
        archivedAt: null,
        createdAt: "2026-01-01T10:00:00.000Z",
        updatedAt: "2026-02-01T10:00:00.000Z",
      });

      const listResponse = ListAccountsResponseSchema.parse({
        accounts: [dto],
        totalActiveBalanceCents: 125_000,
      });

      expect(listResponse.accounts).toHaveLength(1);
      expect(listResponse.totalActiveBalanceCents).toBe(125_000);
    });
  });
});
