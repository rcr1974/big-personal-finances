import { describe, expect, it } from "vitest";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ACC_ID,
  VEH_A_ID,
  VEH_B_ID,
  makeVehicle,
  makeValuation,
  makeTx,
} from "./fixtures/portfolio-calculator.fixtures";

describe("PortfolioCalculator (detalle de vehículo y casos límite)", () => {
  describe("calculateVehicleDetail (Gráfica 4, monthlyChangeCents y tabla de valoraciones)", () => {
    it("devuelve monthlyChangeCents=null en el mes de inicio, calcula variaciones reales incluso tras recorte 6m, y construye valuations DESC con weightRatio", () => {
      const vehicle = makeVehicle({
        id: VEH_A_ID,
        name: "Vanguard S&P 500",
        initialValueCents: 100_000,
        startMonth: "2026-04",
      });

      const valuations = [
        makeValuation({
          id: "00000000-0000-4000-8000-000000000101",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-05",
          totalValueCents: 105_000,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000102",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-06",
          totalValueCents: 112_000,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000103",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-10",
          totalValueCents: 120_000,
        }),
      ];

      // Rango "all" (2026-04 .. 2026-11 = 8 meses)
      const detailAll = PortfolioCalculator.calculateVehicleDetail({
        vehicle,
        valuations,
        transactions: [],
        asOfMonth: YearMonth.parse("2026-11"),
        range: "all",
        totalPortfolioValueCents: 240_000,
        hasHistory: true,
      });

      expect(detailAll.position.currentValueCents).toBe(120_000);
      expect(detailAll.position.isEstimated).toBe(true);
      expect(detailAll.position.lastValuationMonth).toBe("2026-10");
      expect(detailAll.position.weightRatio).toBeCloseTo(0.5, 10);

      expect(detailAll.vehicleHistory).toHaveLength(8);
      // Primer punto sin mes previo (startMonth = 2026-04) -> monthlyChangeCents = null
      expect(detailAll.vehicleHistory[0]).toEqual({
        yearMonth: "2026-04",
        totalValueCents: 100_000,
        netContributedCents: 100_000,
        gainLossCents: 0,
        gainLossRatio: 0,
        monthlyChangeCents: null,
        isEstimated: true,
      });
      // 2026-05: 105k - 100k = +5k (explícita)
      expect(detailAll.vehicleHistory[1]).toMatchObject({
        yearMonth: "2026-05",
        totalValueCents: 105_000,
        monthlyChangeCents: 5_000,
        isEstimated: false,
      });
      // 2026-06: 112k - 105k = +7k (explícita)
      expect(detailAll.vehicleHistory[2]).toMatchObject({
        yearMonth: "2026-06",
        totalValueCents: 112_000,
        monthlyChangeCents: 7_000,
        isEstimated: false,
      });
      // 2026-07: carry-forward 112k - 112k = 0 (estimada)
      expect(detailAll.vehicleHistory[3]).toMatchObject({
        yearMonth: "2026-07",
        totalValueCents: 112_000,
        monthlyChangeCents: 0,
        isEstimated: true,
      });
      // 2026-11: carry-forward 120k - 120k = 0 (estimada)
      expect(detailAll.vehicleHistory[7]).toMatchObject({
        yearMonth: "2026-11",
        totalValueCents: 120_000,
        monthlyChangeCents: 0,
        isEstimated: true,
      });

      // Rango "6m" (2026-06 .. 2026-11): 2026-06 tiene mes previo real (2026-05 = 105k), así que monthlyChangeCents = +7k
      const detail6m = PortfolioCalculator.calculateVehicleDetail({
        vehicle,
        valuations,
        transactions: [],
        asOfMonth: YearMonth.parse("2026-11"),
        range: "6m",
        totalPortfolioValueCents: 240_000,
      });
      expect(detail6m.vehicleHistory).toHaveLength(6);
      expect(detail6m.vehicleHistory[0]).toMatchObject({
        yearMonth: "2026-06",
        totalValueCents: 112_000,
        monthlyChangeCents: 7_000,
      });

      // Tabla valuations ordenada DESC con monthlyChangeCents y monthlyChangeRatio respecto a valoración explícita anterior
      expect(detailAll.valuations.map((v) => v.yearMonth)).toEqual([
        "2026-10",
        "2026-06",
        "2026-05",
      ]);
      expect(detailAll.valuations[0]).toMatchObject({
        yearMonth: "2026-10",
        monthlyChangeCents: 8_000,
        monthlyChangeRatio: 8_000 / 112_000,
      });
      expect(detailAll.valuations[1]).toMatchObject({
        yearMonth: "2026-06",
        monthlyChangeCents: 7_000,
        monthlyChangeRatio: 7_000 / 105_000,
      });
      expect(detailAll.valuations[2]).toMatchObject({
        yearMonth: "2026-05",
        monthlyChangeCents: null,
        monthlyChangeRatio: null,
      });
    });

    it("devuelve vehicleHistory=[] cuando asOfMonth es anterior a startMonth", () => {
      const vehicle = makeVehicle({
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });
      const detail = PortfolioCalculator.calculateVehicleDetail({
        vehicle,
        valuations: [],
        transactions: [],
        asOfMonth: YearMonth.parse("2026-08"),
        range: "1y",
      });
      expect(detail.vehicleHistory).toEqual([]);
      expect(detail.position.currentValueCents).toBe(0);
      expect(detail.position.weightRatio).toBeNull();
    });
  });

  describe("calculatePortfolioTotalValueAtMonth", () => {
    it("suma el valor resuelto de todos los vehículos activos y archivados en el mes objetivo", () => {
      const fundA = makeVehicle({
        id: VEH_A_ID,
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });
      const fundB = makeVehicle({
        id: VEH_B_ID,
        initialValueCents: 50_000,
        startMonth: "2026-09",
      });
      const valuations = [
        makeValuation({
          id: "00000000-0000-4000-8000-000000000201",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-10",
          totalValueCents: 120_000,
        }),
      ];

      expect(
        PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
          [fundA, fundB],
          valuations,
          YearMonth.parse("2026-11"),
        ),
      ).toBe(170_000);
    });
  });

  describe("casos límite adicionales (caídas mensuales, valor previo 0 y corte temporal asOfMonth)", () => {
    it("ignora transacciones posteriores a asOfMonth, calcula caídas negativas en vehicleHistory y devuelve monthlyChangeRatio=null cuando la valoración previa es 0", () => {
      const vehicle = makeVehicle({
        id: VEH_A_ID,
        initialValueCents: 0,
        startMonth: "2026-09",
      });

      const txSep = makeTx({
        id: "10000000-0000-4000-8000-000000000301",
        date: "2026-09-10",
        type: "buy",
        amountCents: 100_000,
        sourceAccountId: ACC_ID,
        targetVehicleId: VEH_A_ID,
      });
      const txFuture = makeTx({
        id: "10000000-0000-4000-8000-000000000302",
        date: "2026-12-05",
        type: "buy",
        amountCents: 50_000,
        sourceAccountId: ACC_ID,
        targetVehicleId: VEH_A_ID,
      });

      const valuations = [
        makeValuation({
          id: "00000000-0000-4000-8000-000000000301",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-09",
          totalValueCents: 0,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000302",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-10",
          totalValueCents: 110_000,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000303",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-11",
          totalValueCents: 95_000,
        }),
      ];

      const detail = PortfolioCalculator.calculateVehicleDetail({
        vehicle,
        valuations,
        transactions: [txSep, txFuture],
        asOfMonth: YearMonth.parse("2026-11"),
        range: "all",
        totalPortfolioValueCents: 95_000,
      });

      // txFuture (2026-12) no entra en asOfMonth = 2026-11
      expect(detail.position.netContributedCents).toBe(100_000);
      expect(detail.position.gainLossCents).toBe(-5_000);
      expect(detail.position.gainLossRatio).toBeCloseTo(-0.05, 10);
      expect(detail.position.weightRatio).toBe(1);

      // Caída de 110k -> 95k = -15_000 (primer punto sin mes previo -> null)
      expect(detail.vehicleHistory.map((p) => p.monthlyChangeCents)).toEqual([
        null, 110_000, -15_000,
      ]);

      // En tabla valuations: 2026-10 respecto a 2026-09 (0€) -> monthlyChangeRatio=null (sin Infinity)
      const valOct = detail.valuations.find((v) => v.yearMonth === "2026-10");
      expect(valOct?.monthlyChangeCents).toBe(110_000);
      expect(valOct?.monthlyChangeRatio).toBeNull();
    });
  });
});
