import { describe, expect, it } from "vitest";
import {
  ListTransactionsQuerySchema,
  ListTransactionsResponseSchema,
  PositiveCentsSchema,
  RecordTransactionInputSchema,
  TransactionDtoSchema,
  UpdateTransactionInputSchema,
} from "@/shared/contracts/transactions.contract";

const ACC_1 = "11111111-1111-4111-8111-111111111111";
const ACC_2 = "22222222-2222-4222-8222-222222222222";
const VEH_1 = "33333333-3333-4333-8333-333333333333";
const VEH_2 = "44444444-4444-4444-8444-444444444444";

describe("transactions.contract — esquemas Zod (S07)", () => {
  describe("PositiveCentsSchema", () => {
    it("acepta enteros estrictamente mayores que cero", () => {
      expect(PositiveCentsSchema.parse(1)).toBe(1);
      expect(PositiveCentsSchema.parse(250_000)).toBe(250_000);
    });

    it("rechaza cero, negativos y decimales", () => {
      expect(PositiveCentsSchema.safeParse(0).success).toBe(false);
      expect(PositiveCentsSchema.safeParse(-100).success).toBe(false);
      expect(PositiveCentsSchema.safeParse(12.5).success).toBe(false);
    });
  });

  describe("RecordTransactionInputSchema", () => {
    it("acepta los 4 tipos válidos y normaliza opcionales y notas", () => {
      const transfer = RecordTransactionInputSchema.parse({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        amountCents: 100_000,
        notes: "  Ahorro mensual  ",
      });
      expect(transfer).toEqual({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        sourceVehicleId: null,
        targetVehicleId: null,
        amountCents: 100_000,
        isFullLiquidation: false,
        notes: "Ahorro mensual",
      });

      const buy = RecordTransactionInputSchema.parse({
        date: "2024-02-29",
        type: "buy",
        sourceAccountId: ACC_1,
        targetVehicleId: VEH_1,
        amountCents: 50_000,
        notes: "   ",
      });
      expect(buy.notes).toBeNull();
      expect(buy.isFullLiquidation).toBe(false);

      const sellFull = RecordTransactionInputSchema.parse({
        date: "2026-11-15",
        type: "sell",
        sourceVehicleId: VEH_1,
        targetAccountId: ACC_1,
        amountCents: 1_000_000,
        isFullLiquidation: true,
      });
      expect(sellFull.isFullLiquidation).toBe(true);

      const switchTx = RecordTransactionInputSchema.parse({
        date: "2026-11-15",
        type: "switch",
        sourceVehicleId: VEH_1,
        targetVehicleId: VEH_2,
        amountCents: 75_000,
      });
      expect(switchTx.sourceVehicleId).toBe(VEH_1);
      expect(switchTx.targetVehicleId).toBe(VEH_2);
    });

    it("rechaza amountCents <= 0", () => {
      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "transfer",
          sourceAccountId: ACC_1,
          targetAccountId: ACC_2,
          amountCents: 0,
        }).success,
      ).toBe(false);

      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "transfer",
          sourceAccountId: ACC_1,
          targetAccountId: ACC_2,
          amountCents: -1,
        }).success,
      ).toBe(false);
    });

    it("rechaza fechas inexistentes en calendario (p. ej. 2026-02-30, 2026-02-29, 2026-04-31)", () => {
      for (const badDate of ["2026-02-30", "2026-02-29", "2026-04-31", "0000-01-01"]) {
        const res = RecordTransactionInputSchema.safeParse({
          date: badDate,
          type: "transfer",
          sourceAccountId: ACC_1,
          targetAccountId: ACC_2,
          amountCents: 10_000,
        });
        expect(res.success).toBe(false);
      }
    });

    it("rechaza transfer con sourceAccountId === targetAccountId o con vehículos", () => {
      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "transfer",
          sourceAccountId: ACC_1,
          targetAccountId: ACC_1,
          amountCents: 10_000,
        }).success,
      ).toBe(false);

      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "transfer",
          sourceAccountId: ACC_1,
          targetAccountId: ACC_2,
          sourceVehicleId: VEH_1,
          amountCents: 10_000,
        }).success,
      ).toBe(false);
    });

    it("rechaza switch con sourceVehicleId === targetVehicleId o con cuentas", () => {
      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "switch",
          sourceVehicleId: VEH_1,
          targetVehicleId: VEH_1,
          amountCents: 10_000,
        }).success,
      ).toBe(false);

      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "switch",
          sourceVehicleId: VEH_1,
          targetVehicleId: VEH_2,
          sourceAccountId: ACC_1,
          amountCents: 10_000,
        }).success,
      ).toBe(false);
    });

    it("rechaza combinaciones inválidas de participantes en buy y sell", () => {
      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "buy",
          sourceAccountId: ACC_1,
          targetAccountId: ACC_2,
          targetVehicleId: VEH_1,
          amountCents: 10_000,
        }).success,
      ).toBe(false);

      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "sell",
          sourceAccountId: ACC_1,
          sourceVehicleId: VEH_1,
          targetAccountId: ACC_2,
          amountCents: 10_000,
        }).success,
      ).toBe(false);
    });

    it("rechaza isFullLiquidation: true en tipos distintos de sell", () => {
      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "transfer",
          sourceAccountId: ACC_1,
          targetAccountId: ACC_2,
          amountCents: 10_000,
          isFullLiquidation: true,
        }).success,
      ).toBe(false);

      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "buy",
          sourceAccountId: ACC_1,
          targetVehicleId: VEH_1,
          amountCents: 10_000,
          isFullLiquidation: true,
        }).success,
      ).toBe(false);

      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "switch",
          sourceVehicleId: VEH_1,
          targetVehicleId: VEH_2,
          amountCents: 10_000,
          isFullLiquidation: true,
        }).success,
      ).toBe(false);
    });

    it("rechaza notes de más de 500 caracteres", () => {
      expect(
        RecordTransactionInputSchema.safeParse({
          date: "2026-11-15",
          type: "transfer",
          sourceAccountId: ACC_1,
          targetAccountId: ACC_2,
          amountCents: 10_000,
          notes: "a".repeat(501),
        }).success,
      ).toBe(false);
    });
  });

  describe("TransactionDtoSchema", () => {
    it("valida un DTO completo de transacción enriquecido con nombres", () => {
      const dto = TransactionDtoSchema.parse({
        id: "55555555-5555-4555-8555-555555555555",
        date: "2026-11-15",
        yearMonth: "2026-11",
        type: "sell",
        sourceAccountId: null,
        sourceAccountName: null,
        targetAccountId: ACC_1,
        targetAccountName: "Cuenta Corriente",
        sourceVehicleId: VEH_1,
        sourceVehicleName: "MSCI World",
        targetVehicleId: null,
        targetVehicleName: null,
        amountCents: 1_000_000,
        isFullLiquidation: true,
        notes: "Liquidación total",
        createdAt: "2026-11-15T10:00:00.000Z",
      });

      expect(dto.yearMonth).toBe("2026-11");
      expect(dto.isFullLiquidation).toBe(true);
    });
  });

  describe("ListTransactionsQuerySchema y ListTransactionsResponseSchema (S08)", () => {
    it("acepta filtros vacíos y filtros combinados válidos", () => {
      expect(ListTransactionsQuerySchema.parse({})).toEqual({});

      const parsed = ListTransactionsQuerySchema.parse({
        fromDate: "2026-10-01",
        toDate: "2026-11-30",
        type: "buy",
        accountId: ACC_1,
        vehicleId: VEH_1,
      });
      expect(parsed).toEqual({
        fromDate: "2026-10-01",
        toDate: "2026-11-30",
        type: "buy",
        accountId: ACC_1,
        vehicleId: VEH_1,
      });
    });

    it("rechaza fechas inexistentes, tipos desconocidos o UUIDs inválidos en filtros", () => {
      expect(
        ListTransactionsQuerySchema.safeParse({ fromDate: "2026-02-30" })
          .success,
      ).toBe(false);
      expect(
        ListTransactionsQuerySchema.safeParse({ toDate: "2026-13-01" }).success,
      ).toBe(false);
      expect(
        ListTransactionsQuerySchema.safeParse({ type: "deposit" }).success,
      ).toBe(false);
      expect(
        ListTransactionsQuerySchema.safeParse({ accountId: "no-uuid" }).success,
      ).toBe(false);
      expect(
        ListTransactionsQuerySchema.safeParse({ vehicleId: "no-uuid" }).success,
      ).toBe(false);
    });

    it("valida la respuesta paginada/listado con totalCount", () => {
      const response = ListTransactionsResponseSchema.parse({
        transactions: [],
        totalCount: 0,
      });
      expect(response.totalCount).toBe(0);
      expect(response.transactions).toEqual([]);

      expect(
        ListTransactionsResponseSchema.safeParse({
          transactions: [],
          totalCount: -1,
        }).success,
      ).toBe(false);
    });
  });

  describe("UpdateTransactionInputSchema (S08)", () => {
    it("acepta actualizaciones parciales válidas y normaliza notes", () => {
      const onlyDate = UpdateTransactionInputSchema.parse({
        date: "2026-11-02",
      });
      expect(onlyDate).toEqual({ date: "2026-11-02" });

      const clearNotes = UpdateTransactionInputSchema.parse({
        notes: "   ",
      });
      expect(clearNotes.notes).toBeNull();

      const trimNotes = UpdateTransactionInputSchema.parse({
        notes: "  Ajuste corregido  ",
        amountCents: 125_000,
      });
      expect(trimNotes).toEqual({
        notes: "Ajuste corregido",
        amountCents: 125_000,
      });
    });

    it("rechaza payload vacío, solo campos undefined o solo isFullLiquidation (no editable)", () => {
      expect(UpdateTransactionInputSchema.safeParse({}).success).toBe(false);
      expect(
        UpdateTransactionInputSchema.safeParse({ date: undefined }).success,
      ).toBe(false);
      expect(
        UpdateTransactionInputSchema.safeParse({ isFullLiquidation: true })
          .success,
      ).toBe(false);
    });

    it("rechaza amountCents <= 0, fecha inválida o notes > 500 caracteres", () => {
      expect(
        UpdateTransactionInputSchema.safeParse({ amountCents: 0 }).success,
      ).toBe(false);
      expect(
        UpdateTransactionInputSchema.safeParse({ date: "2026-02-29" }).success,
      ).toBe(false);
      expect(
        UpdateTransactionInputSchema.safeParse({ notes: "a".repeat(501) })
          .success,
      ).toBe(false);
    });
  });
});
