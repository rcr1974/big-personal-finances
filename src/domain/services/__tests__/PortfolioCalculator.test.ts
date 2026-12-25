import { describe, expect, it } from "vitest";
import {
  createCapitalTransaction,
  type CapitalTransaction,
} from "@/domain/entities/CapitalTransaction";
import { createValuation, type Valuation } from "@/domain/entities/Valuation";
import {
  createVehicle,
  liquidateAndArchiveVehicle,
  type Vehicle,
} from "@/domain/entities/Vehicle";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";

const USER_ID = "user-1";
const ACC_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VEH_A_ID = "11111111-1111-4111-8111-111111111111";
const VEH_B_ID = "22222222-2222-4222-8222-222222222222";
const VEH_C_ID = "33333333-3333-4333-8333-333333333333";

function makeVehicle(overrides?: {
  id?: string;
  name?: string;
  initialValueCents?: number;
  startMonth?: string;
  archivedAt?: string | null;
}): Vehicle {
  const base = createVehicle({
    id: overrides?.id ?? VEH_A_ID,
    userId: USER_ID,
    name: overrides?.name ?? "Vanguard Global Stock",
    isinOrTicker: "IE00B03HCZ61",
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: overrides?.initialValueCents ?? 100_000,
    startMonth: overrides?.startMonth ?? "2026-09",
    nowIso: "2026-09-01T10:00:00.000Z",
  });
  if (overrides?.archivedAt !== undefined && overrides.archivedAt !== null) {
    return liquidateAndArchiveVehicle(base, overrides.archivedAt);
  }
  return base;
}

function makeValuation(params: {
  id: string;
  vehicleId: string;
  yearMonth: string;
  totalValueCents: number;
  infoUnits?: string | null;
  infoUnitPriceCents?: number | null;
  nowIso?: string;
}): Valuation {
  return createValuation({
    id: params.id,
    userId: USER_ID,
    vehicleId: params.vehicleId,
    yearMonth: params.yearMonth,
    totalValueCents: params.totalValueCents,
    infoUnits: params.infoUnits ?? null,
    infoUnitPriceCents: params.infoUnitPriceCents ?? null,
    nowIso: params.nowIso ?? `${params.yearMonth}-28T18:00:00.000Z`,
  });
}

function makeTx(params: {
  id: string;
  date: string;
  type: "buy" | "sell" | "switch" | "transfer";
  amountCents: number;
  sourceAccountId?: string | null;
  targetAccountId?: string | null;
  sourceVehicleId?: string | null;
  targetVehicleId?: string | null;
  isFullLiquidation?: boolean;
}): CapitalTransaction {
  return createCapitalTransaction({
    id: params.id,
    userId: USER_ID,
    date: params.date,
    type: params.type,
    amountCents: params.amountCents,
    sourceAccountId: params.sourceAccountId ?? null,
    targetAccountId: params.targetAccountId ?? null,
    sourceVehicleId: params.sourceVehicleId ?? null,
    targetVehicleId: params.targetVehicleId ?? null,
    isFullLiquidation: params.isFullLiquidation ?? false,
    nowIso: `${params.date}T12:00:00.000Z`,
  });
}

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
