import { describe, expect, it } from "vitest";
import {
  createCapitalTransaction,
  updateCapitalTransaction,
  validateTransactionParticipants,
} from "@/domain/entities/CapitalTransaction";
import { createValuation } from "@/domain/entities/Valuation";
import {
  createVehicle,
  liquidateAndArchiveVehicle,
} from "@/domain/entities/Vehicle";
import { ValidationError } from "@/domain/errors/DomainError";

const ACC_1 = "11111111-1111-4111-8111-111111111111";
const ACC_2 = "22222222-2222-4222-8222-222222222222";
const VEH_1 = "33333333-3333-4333-8333-333333333333";
const NOW = "2026-11-15T10:00:00.000Z";

describe("CapitalTransaction — reglas de dominio", () => {
  it("crea una transacción válida derivando yearMonth automáticamente y normalizando notes", () => {
    const tx = createCapitalTransaction({
      id: "tx-1",
      userId: "user-1",
      date: "2026-11-15",
      type: "buy",
      sourceAccountId: ACC_1,
      targetVehicleId: VEH_1,
      amountCents: 50_000,
      notes: "  Aportación periódica  ",
      nowIso: NOW,
    });

    expect(tx).toEqual({
      id: "tx-1",
      userId: "user-1",
      date: "2026-11-15",
      yearMonth: "2026-11",
      type: "buy",
      sourceAccountId: ACC_1,
      targetAccountId: null,
      sourceVehicleId: null,
      targetVehicleId: VEH_1,
      amountCents: 50_000,
      isFullLiquidation: false,
      notes: "Aportación periódica",
      createdAt: NOW,
    });
  });

  it("rechaza fechas inexistentes, importe <= 0 y notes > 500 caracteres", () => {
    expect(() =>
      createCapitalTransaction({
        id: "tx-bad-date",
        userId: "user-1",
        date: "2026-02-30",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        amountCents: 10_000,
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCapitalTransaction({
        id: "tx-zero",
        userId: "user-1",
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        amountCents: 0,
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCapitalTransaction({
        id: "tx-neg",
        userId: "user-1",
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        amountCents: -500,
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCapitalTransaction({
        id: "tx-long-notes",
        userId: "user-1",
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        amountCents: 500,
        notes: "x".repeat(501),
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);
  });

  it("valida estrictamente la matriz de participantes por tipo", () => {
    expect(() =>
      validateTransactionParticipants({
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_1,
        sourceVehicleId: null,
        targetVehicleId: null,
        isFullLiquidation: false,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      validateTransactionParticipants({
        type: "switch",
        sourceAccountId: null,
        targetAccountId: null,
        sourceVehicleId: VEH_1,
        targetVehicleId: VEH_1,
        isFullLiquidation: false,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      validateTransactionParticipants({
        type: "buy",
        sourceAccountId: ACC_1,
        targetAccountId: null,
        sourceVehicleId: null,
        targetVehicleId: VEH_1,
        isFullLiquidation: true,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      validateTransactionParticipants({
        type: "sell",
        sourceAccountId: ACC_2,
        targetAccountId: ACC_1,
        sourceVehicleId: VEH_1,
        targetVehicleId: null,
        isFullLiquidation: false,
      }),
    ).toThrow(ValidationError);
  });

  it("createValuation crea valoración a 0,00 € y rechaza valores negativos", () => {
    const val = createValuation({
      id: "val-1",
      userId: "user-1",
      vehicleId: VEH_1,
      yearMonth: "2026-11",
      totalValueCents: 0,
      infoUnits: null,
      infoUnitPriceCents: null,
      nowIso: NOW,
    });
    expect(val.totalValueCents).toBe(0);
    expect(val.infoUnits).toBeNull();
    expect(val.infoUnitPriceCents).toBeNull();

    expect(() =>
      createValuation({
        id: "val-neg",
        userId: "user-1",
        vehicleId: VEH_1,
        yearMonth: "2026-11",
        totalValueCents: -1,
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);
  });

  it("liquidateAndArchiveVehicle archiva el vehículo limpiando infoUnits, infoUnitPriceCents e infoUpdatedAt", () => {
    const vehicle = createVehicle({
      id: VEH_1,
      userId: "user-1",
      name: "MSCI World",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2026-01",
      infoUnits: "100",
      infoUnitPriceCents: 10_000,
      nowIso: "2026-01-01T00:00:00.000Z",
    });

    const liquidated = liquidateAndArchiveVehicle(vehicle, NOW);
    expect(liquidated.archivedAt).toBe(NOW);
    expect(liquidated.infoUnits).toBeNull();
    expect(liquidated.infoUnitPriceCents).toBeNull();
    expect(liquidated.infoUpdatedAt).toBeNull();
    expect(liquidated.updatedAt).toBe(NOW);
  });

  describe("updateCapitalTransaction (S08)", () => {
    it("recalcula yearMonth al cambiar date y conserva id, userId, createdAt e isFullLiquidation", () => {
      const existing = createCapitalTransaction({
        id: "tx-edit-1",
        userId: "user-1",
        date: "2026-10-20",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        amountCents: 100_000,
        notes: "Inicial",
        nowIso: NOW,
      });

      const updated = updateCapitalTransaction(existing, {
        date: "2026-11-02",
        amountCents: 120_000,
        notes: "  Actualizada  ",
      });

      expect(updated).toEqual({
        ...existing,
        date: "2026-11-02",
        yearMonth: "2026-11",
        amountCents: 120_000,
        notes: "Actualizada",
      });
    });

    it("permite cambiar de tipo si los participantes combinados cumplen la matriz", () => {
      const existing = createCapitalTransaction({
        id: "tx-edit-2",
        userId: "user-1",
        date: "2026-10-20",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        amountCents: 100_000,
        nowIso: NOW,
      });

      const converted = updateCapitalTransaction(existing, {
        type: "buy",
        targetAccountId: null,
        targetVehicleId: VEH_1,
      });

      expect(converted.type).toBe("buy");
      expect(converted.sourceAccountId).toBe(ACC_1);
      expect(converted.targetAccountId).toBeNull();
      expect(converted.sourceVehicleId).toBeNull();
      expect(converted.targetVehicleId).toBe(VEH_1);
    });

    it("rechaza cambios vacíos, fecha inválida, importe <= 0 y matriz inválida tras merge", () => {
      const existing = createCapitalTransaction({
        id: "tx-edit-3",
        userId: "user-1",
        date: "2026-10-20",
        type: "transfer",
        sourceAccountId: ACC_1,
        targetAccountId: ACC_2,
        amountCents: 100_000,
        nowIso: NOW,
      });

      expect(() => updateCapitalTransaction(existing, {})).toThrow(
        ValidationError,
      );
      expect(() =>
        updateCapitalTransaction(existing, { date: "2026-02-30" }),
      ).toThrow(ValidationError);
      expect(() =>
        updateCapitalTransaction(existing, { amountCents: 0 }),
      ).toThrow(ValidationError);
      expect(() =>
        updateCapitalTransaction(existing, { targetAccountId: ACC_1 }),
      ).toThrow(ValidationError);
      expect(() =>
        updateCapitalTransaction(existing, {
          type: "buy",
          targetVehicleId: VEH_1,
        }),
      ).toThrow(ValidationError);
    });

    it("preserva isFullLiquidation en ventas totales y rechaza cambiar el tipo fuera de sell", () => {
      const fullSell = createCapitalTransaction({
        id: "tx-full-sell",
        userId: "user-1",
        date: "2026-10-20",
        type: "sell",
        sourceVehicleId: VEH_1,
        targetAccountId: ACC_1,
        amountCents: 500_000,
        isFullLiquidation: true,
        nowIso: NOW,
      });

      const updatedSell = updateCapitalTransaction(fullSell, {
        amountCents: 505_000,
        notes: "Comisión ajustada",
      });
      expect(updatedSell.isFullLiquidation).toBe(true);
      expect(updatedSell.amountCents).toBe(505_000);

      expect(() =>
        updateCapitalTransaction(fullSell, {
          type: "transfer",
          sourceVehicleId: null,
          sourceAccountId: ACC_2,
          targetAccountId: ACC_1,
        }),
      ).toThrow(ValidationError);
    });
  });
});
