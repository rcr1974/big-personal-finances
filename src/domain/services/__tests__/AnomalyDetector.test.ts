import { describe, expect, it } from "vitest";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import {
  AnomalyDetector,
  DEFAULT_ANOMALY_CONFIG,
  calculateNetVehicleFlowsInMonthCents,
} from "@/domain/services/AnomalyDetector";

const ACCOUNT_ID_1 = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID_2 = "22222222-2222-4222-8222-222222222222";
const VEHICLE_ID_1 = "33333333-3333-4333-8333-333333333333";
const VEHICLE_ID_2 = "44444444-4444-4444-8444-444444444444";

describe("AnomalyDetector (Spec 07 — S15)", () => {
  describe("reglas de vehículos (VEHICLE_VALUATION_ANOMALY)", () => {
    it("emite alerta cuando un vehículo sin compras varía +30% (>= 25%)", () => {
      const anomalies = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "MSCI World",
            previousValueCents: 1_000_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 1_300_000,
          },
        ],
      });

      expect(anomalies).toHaveLength(1);
      expect(anomalies[0]).toMatchObject({
        code: "VEHICLE_VALUATION_ANOMALY",
        entityId: VEHICLE_ID_1,
        entityName: "MSCI World",
        baselineCents: 1_000_000,
        proposedCents: 1_300_000,
        deviationRatio: 0.3,
        thresholdPct: 25,
      });
      expect(anomalies[0]?.message).toContain("MSCI World");
      expect(anomalies[0]?.message).toContain("+30,0%");
    });

    it("evita falsos positivos descontando compras del mes (10.000 € + 5.000 € -> 15.500 € = +3,3%)", () => {
      const anomalies = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "MSCI World",
            previousValueCents: 1_000_000,
            netVehicleFlowsInMonthCents: 500_000,
            proposedValueCents: 1_550_000,
          },
        ],
      });

      expect(anomalies).toEqual([]);
    });

    it("detecta anomalía real incluso con compras si la valoración desvía >= 25% sobre la base esperada", () => {
      const anomalies = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "MSCI World",
            previousValueCents: 1_000_000,
            netVehicleFlowsInMonthCents: 500_000,
            proposedValueCents: 1_900_000,
          },
        ],
      });

      expect(anomalies).toHaveLength(1);
      expect(anomalies[0]).toMatchObject({
        code: "VEHICLE_VALUATION_ANOMALY",
        baselineCents: 1_500_000,
        proposedCents: 1_900_000,
        thresholdPct: 25,
      });
      expect(anomalies[0]?.deviationRatio).toBeCloseTo(400_000 / 1_500_000, 10);
    });

    it("evalúa límites exactos de vehículo: exactamente +25% y -25% disparan alerta; ±24,9999% no disparan", () => {
      const exactPositive = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "Fondo Positivo",
            previousValueCents: 1_000_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 1_250_000,
          },
        ],
      });
      expect(exactPositive).toHaveLength(1);
      expect(exactPositive[0]?.deviationRatio).toBe(0.25);

      const exactNegative = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "Fondo Negativo",
            previousValueCents: 1_000_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 750_000,
          },
        ],
      });
      expect(exactNegative).toHaveLength(1);
      expect(exactNegative[0]?.deviationRatio).toBe(-0.25);

      const justBelowPositive = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "Fondo Casi +25",
            previousValueCents: 1_000_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 1_249_999,
          },
        ],
      });
      expect(justBelowPositive).toEqual([]);

      const justAboveNegative = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "Fondo Casi -25",
            previousValueCents: 1_000_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 750_001,
          },
        ],
      });
      expect(justAboveNegative).toEqual([]);
    });

    it("no emite alerta si la base esperada del vehículo es 0 o negativa (alta inicial o liquidación total)", () => {
      const anomalies = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "Vehículo Nuevo 0€",
            previousValueCents: 0,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 500_000,
          },
          {
            vehicleId: VEHICLE_ID_2,
            vehicleName: "Liquidado",
            previousValueCents: 1_000_000,
            netVehicleFlowsInMonthCents: -1_000_000,
            proposedValueCents: 0,
          },
          {
            vehicleId: VEHICLE_ID_2,
            vehicleName: "Base Negativa",
            previousValueCents: 500_000,
            netVehicleFlowsInMonthCents: -600_000,
            proposedValueCents: 0,
          },
        ],
      });

      expect(anomalies).toEqual([]);
    });
  });

  describe("reglas de cuentas (ACCOUNT_BALANCE_ANOMALY)", () => {
    it("emite alerta cuando una cuenta cae de 4.000 € a 2.500 € (-37,5%)", () => {
      const anomalies = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [
          {
            accountId: ACCOUNT_ID_1,
            accountName: "Cuenta Nómina",
            openingBalanceCents: 400_000,
            closingBalanceCents: 250_000,
          },
        ],
        vehicles: [],
      });

      expect(anomalies).toHaveLength(1);
      expect(anomalies[0]).toMatchObject({
        code: "ACCOUNT_BALANCE_ANOMALY",
        entityId: ACCOUNT_ID_1,
        entityName: "Cuenta Nómina",
        baselineCents: 400_000,
        proposedCents: 250_000,
        deviationRatio: -0.375,
        thresholdPct: 25,
      });
      expect(anomalies[0]?.message).toContain("Cuenta Nómina");
      expect(anomalies[0]?.message).toContain("-37,5%");
    });

    it("evalúa límites exactos de cuenta: exactamente ±25% disparan alerta; ±24,999% no disparan", () => {
      const exact = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [
          {
            accountId: ACCOUNT_ID_1,
            accountName: "Subida exacta",
            openingBalanceCents: 400_000,
            closingBalanceCents: 500_000,
          },
          {
            accountId: ACCOUNT_ID_2,
            accountName: "Bajada exacta",
            openingBalanceCents: 400_000,
            closingBalanceCents: 300_000,
          },
        ],
        vehicles: [],
      });
      expect(exact).toHaveLength(2);
      expect(exact[0]?.deviationRatio).toBe(0.25);
      expect(exact[1]?.deviationRatio).toBe(-0.25);

      const below = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [
          {
            accountId: ACCOUNT_ID_1,
            accountName: "Subida bajo umbral",
            openingBalanceCents: 400_000,
            closingBalanceCents: 499_999,
          },
          {
            accountId: ACCOUNT_ID_2,
            accountName: "Bajada bajo umbral",
            openingBalanceCents: 400_000,
            closingBalanceCents: 300_001,
          },
        ],
        vehicles: [],
      });
      expect(below).toEqual([]);
    });

    it("no emite alerta si el saldo inicial de la cuenta es 0 o negativo", () => {
      const anomalies = AnomalyDetector.detect({
        config: DEFAULT_ANOMALY_CONFIG,
        accounts: [
          {
            accountId: ACCOUNT_ID_1,
            accountName: "Cuenta a cero",
            openingBalanceCents: 0,
            closingBalanceCents: 200_000,
          },
          {
            accountId: ACCOUNT_ID_2,
            accountName: "Cuenta en descubierto",
            openingBalanceCents: -50_000,
            closingBalanceCents: 100_000,
          },
        ],
        vehicles: [],
      });

      expect(anomalies).toEqual([]);
    });
  });

  describe("configuración de alertas (enabled y thresholdPct)", () => {
    it("devuelve [] cuando anomalyAlertsEnabled es false aunque la variación sea +200%", () => {
      const anomalies = AnomalyDetector.detect({
        config: { enabled: false, thresholdPct: 25 },
        accounts: [
          {
            accountId: ACCOUNT_ID_1,
            accountName: "Cuenta Nómina",
            openingBalanceCents: 100_000,
            closingBalanceCents: 300_000,
          },
        ],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "MSCI World",
            previousValueCents: 100_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 300_000,
          },
        ],
      });

      expect(anomalies).toEqual([]);
    });

    it("aplica umbral personalizado (10% dispara en +12% y +10% exacto; no en +9,99%) sin errores de coma flotante", () => {
      const anomalies = AnomalyDetector.detect({
        config: { enabled: true, thresholdPct: 10 },
        accounts: [
          {
            accountId: ACCOUNT_ID_1,
            accountName: "Cuenta +10%",
            openingBalanceCents: 100_000,
            closingBalanceCents: 110_000,
          },
          {
            accountId: ACCOUNT_ID_2,
            accountName: "Cuenta +9.99%",
            openingBalanceCents: 100_000,
            closingBalanceCents: 109_999,
          },
        ],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "Fondo +12%",
            previousValueCents: 100_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 112_000,
          },
        ],
      });

      expect(anomalies).toHaveLength(2);
      expect(anomalies.map((a) => a.entityName)).toEqual([
        "Cuenta +10%",
        "Fondo +12%",
      ]);
      expect(anomalies.every((a) => a.thresholdPct === 10)).toBe(true);

      // Comprobación de umbral exacto 14% (0.14 no es exacto en binario IEEE-754)
      const boundary14 = AnomalyDetector.detect({
        config: { enabled: true, thresholdPct: 14 },
        accounts: [],
        vehicles: [
          {
            vehicleId: VEHICLE_ID_1,
            vehicleName: "Exacto 14%",
            previousValueCents: 100_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 114_000,
          },
          {
            vehicleId: VEHICLE_ID_2,
            vehicleName: "Bajo 14%",
            previousValueCents: 100_000,
            netVehicleFlowsInMonthCents: 0,
            proposedValueCents: 113_999,
          },
        ],
      });
      expect(boundary14).toHaveLength(1);
      expect(boundary14[0]?.entityName).toBe("Exacto 14%");
    });

    it("lanza ValidationError si thresholdPct es <= 0 o no es un entero seguro cuando está activado", () => {
      expect(() =>
        AnomalyDetector.detect({
          config: { enabled: true, thresholdPct: 0 },
          accounts: [],
          vehicles: [],
        }),
      ).toThrow("umbral de detección de anomalías");

      expect(() =>
        AnomalyDetector.detect({
          config: { enabled: true, thresholdPct: -10 },
          accounts: [],
          vehicles: [],
        }),
      ).toThrow("umbral de detección de anomalías");

      expect(() =>
        AnomalyDetector.detect({
          config: { enabled: true, thresholdPct: 12.5 },
          accounts: [],
          vehicles: [],
        }),
      ).toThrow("umbral de detección de anomalías");
    });
  });

  describe("calculateNetVehicleFlowsInMonthCents", () => {
    it("calcula flujos netos del mes para compras, ventas y traspasos ignorando otros meses y transferencias", () => {
      const transactions: CapitalTransaction[] = [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
          userId: "user-1",
          date: "2026-11-05",
          yearMonth: "2026-11",
          type: "buy",
          sourceAccountId: ACCOUNT_ID_1,
          targetAccountId: null,
          sourceVehicleId: null,
          targetVehicleId: VEHICLE_ID_1,
          amountCents: 500_000,
          isFullLiquidation: false,
          notes: null,
          createdAt: "2026-11-05T10:00:00.000Z",
        },
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
          userId: "user-1",
          date: "2026-11-12",
          yearMonth: "2026-11",
          type: "switch",
          sourceAccountId: null,
          targetAccountId: null,
          sourceVehicleId: VEHICLE_ID_1,
          targetVehicleId: VEHICLE_ID_2,
          amountCents: 150_000,
          isFullLiquidation: false,
          notes: null,
          createdAt: "2026-11-12T10:00:00.000Z",
        },
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
          userId: "user-1",
          date: "2026-11-20",
          yearMonth: "2026-11",
          type: "sell",
          sourceAccountId: null,
          targetAccountId: ACCOUNT_ID_1,
          sourceVehicleId: VEHICLE_ID_2,
          targetVehicleId: null,
          amountCents: 50_000,
          isFullLiquidation: false,
          notes: null,
          createdAt: "2026-11-20T10:00:00.000Z",
        },
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4",
          userId: "user-1",
          date: "2026-10-20",
          yearMonth: "2026-10",
          type: "buy",
          sourceAccountId: ACCOUNT_ID_1,
          targetAccountId: null,
          sourceVehicleId: null,
          targetVehicleId: VEHICLE_ID_1,
          amountCents: 900_000,
          isFullLiquidation: false,
          notes: null,
          createdAt: "2026-10-20T10:00:00.000Z",
        },
      ];

      expect(
        calculateNetVehicleFlowsInMonthCents(
          VEHICLE_ID_1,
          transactions,
          "2026-11",
        ),
      ).toBe(350_000);
      expect(
        calculateNetVehicleFlowsInMonthCents(
          VEHICLE_ID_2,
          transactions,
          "2026-11",
        ),
      ).toBe(100_000);
    });
  });
});
