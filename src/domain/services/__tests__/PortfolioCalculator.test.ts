import { describe, expect, it } from "vitest";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ACC_ID,
  VEH_A_ID,
  VEH_B_ID,
  VEH_C_ID,
  makeVehicle,
  makeValuation,
  makeTx,
} from "./fixtures/portfolio-calculator.fixtures";

describe("PortfolioCalculator (servicio de dominio puro)", () => {
  describe("resolveVehicleValueAtMonth (carry-forward)", () => {
    it("devuelve 0 sin estimación si el mes objetivo es anterior a startMonth", () => {
      const vehicle = makeVehicle({
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });

      const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
        vehicle,
        [],
        YearMonth.parse("2026-08"),
      );

      expect(resolved).toEqual({
        valueCents: 0,
        isEstimated: false,
        lastValuationMonth: null,
      });
    });

    it("arrastra initialValueCents con isEstimated=true cuando no hay valoraciones previas", () => {
      const vehicle = makeVehicle({
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });

      const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
        vehicle,
        [],
        YearMonth.parse("2026-09"),
      );

      expect(resolved).toEqual({
        valueCents: 100_000,
        isEstimated: true,
        lastValuationMonth: null,
      });
    });

    it("usa valoración explícita (isEstimated=false) y arrastra la más reciente en meses posteriores (isEstimated=true)", () => {
      const vehicle = makeVehicle({
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });
      const valuations = [
        makeValuation({
          id: "00000000-0000-4000-8000-000000000001",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-10",
          totalValueCents: 110_000,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000002",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-12",
          totalValueCents: 125_000,
        }),
      ];

      expect(
        PortfolioCalculator.resolveVehicleValueAtMonth(
          vehicle,
          valuations,
          YearMonth.parse("2026-10"),
        ),
      ).toEqual({
        valueCents: 110_000,
        isEstimated: false,
        lastValuationMonth: "2026-10",
      });

      expect(
        PortfolioCalculator.resolveVehicleValueAtMonth(
          vehicle,
          valuations,
          YearMonth.parse("2026-11"),
        ),
      ).toEqual({
        valueCents: 110_000,
        isEstimated: true,
        lastValuationMonth: "2026-10",
      });
    });
  });

  describe("calculateVehiclePosition (ganancia, pérdida y casos límite)", () => {
    it("calcula ganancia positiva, pérdida negativa y ratios exactos", () => {
      const vehicle = makeVehicle({
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });
      const buyTx = makeTx({
        id: "10000000-0000-4000-8000-000000000001",
        date: "2026-10-05",
        type: "buy",
        amountCents: 50_000,
        sourceAccountId: ACC_ID,
        targetVehicleId: VEH_A_ID,
      });
      const gainVal = makeValuation({
        id: "00000000-0000-4000-8000-000000000003",
        vehicleId: VEH_A_ID,
        yearMonth: "2026-10",
        totalValueCents: 180_000,
      });

      const posGain = PortfolioCalculator.calculateVehiclePosition({
        vehicle,
        valuations: [gainVal],
        transactions: [buyTx],
        asOfMonth: YearMonth.parse("2026-10"),
        totalPortfolioValueCents: 360_000,
      });

      expect(posGain.currentValueCents).toBe(180_000);
      expect(posGain.netContributedCents).toBe(150_000);
      expect(posGain.gainLossCents).toBe(30_000);
      expect(posGain.gainLossRatio).toBeCloseTo(0.2, 10);
      expect(posGain.weightRatio).toBeCloseTo(0.5, 10);
      expect(posGain.isEstimated).toBe(false);
      expect(posGain.lastValuationMonth).toBe("2026-10");
      expect(posGain.vehicle.hasHistory).toBe(true);

      const lossVal = makeValuation({
        id: "00000000-0000-4000-8000-000000000004",
        vehicleId: VEH_A_ID,
        yearMonth: "2026-10",
        totalValueCents: 120_000,
      });
      const posLoss = PortfolioCalculator.calculateVehiclePosition({
        vehicle,
        valuations: [lossVal],
        transactions: [buyTx],
        asOfMonth: YearMonth.parse("2026-10"),
        totalPortfolioValueCents: 0,
      });
      expect(posLoss.gainLossCents).toBe(-30_000);
      expect(posLoss.gainLossRatio).toBeCloseTo(-0.2, 10);
      expect(posLoss.weightRatio).toBeNull();
    });

    it("devuelve gainLossRatio=null si netContributedCents <= 0 (aportación cero o venta con plusvalía)", () => {
      const zeroInitial = makeVehicle({
        initialValueCents: 0,
        startMonth: "2026-09",
      });
      const posZero = PortfolioCalculator.calculateVehiclePosition({
        vehicle: zeroInitial,
        valuations: [],
        transactions: [],
        asOfMonth: YearMonth.parse("2026-09"),
        totalPortfolioValueCents: 0,
      });
      expect(posZero.netContributedCents).toBe(0);
      expect(posZero.gainLossCents).toBe(0);
      expect(posZero.gainLossRatio).toBeNull();
      expect(posZero.weightRatio).toBeNull();

      // Venta total con plusvalía: initial = 100k, sell = 130k, value = 0 -> netContributed = -30k, gain = +30k
      const soldVehicle = makeVehicle({
        initialValueCents: 100_000,
        startMonth: "2026-09",
        archivedAt: "2026-10-15T12:00:00.000Z",
      });
      const sellTx = makeTx({
        id: "10000000-0000-4000-8000-000000000002",
        date: "2026-10-15",
        type: "sell",
        amountCents: 130_000,
        sourceVehicleId: VEH_A_ID,
        targetAccountId: ACC_ID,
        isFullLiquidation: true,
      });
      const zeroVal = makeValuation({
        id: "00000000-0000-4000-8000-000000000005",
        vehicleId: VEH_A_ID,
        yearMonth: "2026-10",
        totalValueCents: 0,
      });

      const posSold = PortfolioCalculator.calculateVehiclePosition({
        vehicle: soldVehicle,
        valuations: [zeroVal],
        transactions: [sellTx],
        asOfMonth: YearMonth.parse("2026-10"),
        totalPortfolioValueCents: 0,
      });
      expect(posSold.currentValueCents).toBe(0);
      expect(posSold.netContributedCents).toBe(-30_000);
      expect(posSold.gainLossCents).toBe(30_000);
      expect(posSold.gainLossRatio).toBeNull();
    });
  });

  describe("calculatePortfolioOverview (cartera vacía, traspasos neutros, archivados y Gráfica 3)", () => {
    it("gestiona cartera vacía sin errores ni ceros espurios", () => {
      const overview = PortfolioCalculator.calculatePortfolioOverview({
        vehicles: [],
        valuations: [],
        transactions: [],
        asOfMonth: YearMonth.parse("2026-11"),
        range: "1y",
        includeArchived: false,
      });

      expect(overview).toEqual({
        asOfMonth: "2026-11",
        range: "1y",
        kpis: {
          totalValueCents: 0,
          netContributedCents: 0,
          gainLossCents: 0,
          gainLossRatio: null,
          hasEstimatedPositions: false,
        },
        positions: [],
        portfolioHistory: [],
      });
    });

    it("mantiene traspasos (switch) estrictamente neutros a nivel global ajustando cada posición individual", () => {
      const fundA = makeVehicle({
        id: VEH_A_ID,
        name: "Fondo A",
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });
      const fundB = makeVehicle({
        id: VEH_B_ID,
        name: "Fondo B",
        initialValueCents: 0,
        startMonth: "2026-09",
      });

      const switchTx = makeTx({
        id: "10000000-0000-4000-8000-000000000010",
        date: "2026-10-10",
        type: "switch",
        amountCents: 40_000,
        sourceVehicleId: VEH_A_ID,
        targetVehicleId: VEH_B_ID,
      });

      const valuations = [
        makeValuation({
          id: "00000000-0000-4000-8000-000000000011",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-10",
          totalValueCents: 65_000,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000012",
          vehicleId: VEH_B_ID,
          yearMonth: "2026-10",
          totalValueCents: 45_000,
        }),
      ];

      const overview = PortfolioCalculator.calculatePortfolioOverview({
        vehicles: [fundA, fundB],
        valuations,
        transactions: [switchTx],
        asOfMonth: YearMonth.parse("2026-10"),
        range: "all",
        includeArchived: false,
      });

      // Posiciones individuales ajustadas por switch
      const posA = overview.positions.find((p) => p.vehicle.id === VEH_A_ID);
      const posB = overview.positions.find((p) => p.vehicle.id === VEH_B_ID);
      expect(posA?.netContributedCents).toBe(60_000);
      expect(posA?.gainLossCents).toBe(5_000);
      expect(posB?.netContributedCents).toBe(40_000);
      expect(posB?.gainLossCents).toBe(5_000);

      // Global: switch impacto neto 0 -> netContributed sigue siendo 100_000
      expect(overview.kpis).toEqual({
        totalValueCents: 110_000,
        netContributedCents: 100_000,
        gainLossCents: 10_000,
        gainLossRatio: 0.1,
        hasEstimatedPositions: false,
      });

      // Ordenados por currentValueCents DESC (A=65k > B=45k)
      expect(overview.positions.map((p) => p.vehicle.id)).toEqual([
        VEH_A_ID,
        VEH_B_ID,
      ]);
      expect(posA?.weightRatio).toBeCloseTo(65_000 / 110_000, 10);
      expect(posB?.weightRatio).toBeCloseTo(45_000 / 110_000, 10);
    });

    it("preserva ganancia realizada de vehículos vendidos/archivados, no los marca como estimados en meses posteriores y respeta includeArchived", () => {
      const activeFund = makeVehicle({
        id: VEH_A_ID,
        name: "Fondo Activo",
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });
      const liquidatedFund = makeVehicle({
        id: VEH_B_ID,
        name: "Fondo Vendido",
        initialValueCents: 50_000,
        startMonth: "2026-09",
        archivedAt: "2026-10-20T15:00:00.000Z",
      });

      const sellTx = makeTx({
        id: "10000000-0000-4000-8000-000000000020",
        date: "2026-10-20",
        type: "sell",
        amountCents: 60_000,
        sourceVehicleId: VEH_B_ID,
        targetAccountId: ACC_ID,
        isFullLiquidation: true,
      });

      const valuations = [
        makeValuation({
          id: "00000000-0000-4000-8000-000000000021",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-09",
          totalValueCents: 100_000,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000022",
          vehicleId: VEH_B_ID,
          yearMonth: "2026-09",
          totalValueCents: 55_000,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000023",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-10",
          totalValueCents: 105_000,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000024",
          vehicleId: VEH_B_ID,
          yearMonth: "2026-10",
          totalValueCents: 0,
        }),
        makeValuation({
          id: "00000000-0000-4000-8000-000000000025",
          vehicleId: VEH_A_ID,
          yearMonth: "2026-11",
          totalValueCents: 110_000,
        }),
      ];

      const overviewActiveOnly = PortfolioCalculator.calculatePortfolioOverview({
        vehicles: [activeFund, liquidatedFund],
        valuations,
        transactions: [sellTx],
        asOfMonth: YearMonth.parse("2026-11"),
        range: "all",
        includeArchived: false,
      });

      // En 2026-11: totalValue=110k, netContributed=100k+50k-60k=90k, gain=+20k (+10k activo +10k realizado)
      expect(overviewActiveOnly.kpis).toEqual({
        totalValueCents: 110_000,
        netContributedCents: 90_000,
        gainLossCents: 20_000,
        gainLossRatio: 20_000 / 90_000,
        hasEstimatedPositions: false,
      });
      expect(overviewActiveOnly.positions).toHaveLength(1);
      expect(overviewActiveOnly.positions[0]?.vehicle.id).toBe(VEH_A_ID);

      // En 2026-11 el fondo archivado en 2026-10 NO hace isEstimated=true
      expect(overviewActiveOnly.portfolioHistory).toEqual([
        {
          yearMonth: "2026-09",
          totalValueCents: 155_000,
          netContributedCents: 150_000,
          gainLossCents: 5_000,
          gainLossRatio: 5_000 / 150_000,
          isEstimated: false,
        },
        {
          yearMonth: "2026-10",
          totalValueCents: 105_000,
          netContributedCents: 90_000,
          gainLossCents: 15_000,
          gainLossRatio: 15_000 / 90_000,
          isEstimated: false,
        },
        {
          yearMonth: "2026-11",
          totalValueCents: 110_000,
          netContributedCents: 90_000,
          gainLossCents: 20_000,
          gainLossRatio: 20_000 / 90_000,
          isEstimated: false,
        },
      ]);

      // Con includeArchived=true aparece el archivado al final
      const overviewWithArchived =
        PortfolioCalculator.calculatePortfolioOverview({
          vehicles: [liquidatedFund, activeFund],
          valuations,
          transactions: [sellTx],
          asOfMonth: YearMonth.parse("2026-11"),
          range: "all",
          includeArchived: true,
        });
      expect(overviewWithArchived.positions.map((p) => p.vehicle.id)).toEqual([
        VEH_A_ID,
        VEH_B_ID,
      ]);
    });

    it("recorta portfolioHistory con range 6m, 1y y all sin rellenar ceros anteriores al primer startMonth", () => {
      const oldFund = makeVehicle({
        id: VEH_A_ID,
        name: "Fondo Largo Plazo",
        initialValueCents: 100_000,
        startMonth: "2025-06",
      });
      const recentFund = makeVehicle({
        id: VEH_C_ID,
        name: "Fondo Reciente",
        initialValueCents: 20_000,
        startMonth: "2026-09",
      });

      const asOf = YearMonth.parse("2026-11"); // 18 meses desde 2025-06

      const res6m = PortfolioCalculator.calculatePortfolioOverview({
        vehicles: [oldFund, recentFund],
        valuations: [],
        transactions: [],
        asOfMonth: asOf,
        range: "6m",
        includeArchived: false,
      });
      expect(res6m.portfolioHistory).toHaveLength(6);
      expect(res6m.portfolioHistory[0]?.yearMonth).toBe("2026-06");
      expect(res6m.portfolioHistory[5]?.yearMonth).toBe("2026-11");
      // En 2026-08 aún no existe recentFund -> solo 100k; en 2026-09 ya aporta 20k -> 120k
      expect(
        res6m.portfolioHistory.find((p) => p.yearMonth === "2026-08")
          ?.totalValueCents,
      ).toBe(100_000);
      expect(
        res6m.portfolioHistory.find((p) => p.yearMonth === "2026-09")
          ?.totalValueCents,
      ).toBe(120_000);

      const res1y = PortfolioCalculator.calculatePortfolioOverview({
        vehicles: [oldFund, recentFund],
        valuations: [],
        transactions: [],
        asOfMonth: asOf,
        range: "1y",
        includeArchived: false,
      });
      expect(res1y.portfolioHistory).toHaveLength(12);
      expect(res1y.portfolioHistory[0]?.yearMonth).toBe("2025-12");

      const resAll = PortfolioCalculator.calculatePortfolioOverview({
        vehicles: [oldFund, recentFund],
        valuations: [],
        transactions: [],
        asOfMonth: asOf,
        range: "all",
        includeArchived: false,
      });
      expect(resAll.portfolioHistory).toHaveLength(18);
      expect(resAll.portfolioHistory[0]?.yearMonth).toBe("2025-06");

      // Si asOfMonth es anterior al primer startMonth -> []
      const resBefore = PortfolioCalculator.calculatePortfolioOverview({
        vehicles: [oldFund],
        valuations: [],
        transactions: [],
        asOfMonth: YearMonth.parse("2025-05"),
        range: "all",
        includeArchived: false,
      });
      expect(resBefore.portfolioHistory).toEqual([]);
    });
  });
});
