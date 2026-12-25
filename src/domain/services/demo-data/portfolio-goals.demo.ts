import {
  createAnnualGoal,
  type AnnualGoal,
} from "@/domain/entities/AnnualGoal";
import {
  createCapitalTransaction,
  type CapitalTransaction,
} from "@/domain/entities/CapitalTransaction";
import { createValuation, type Valuation } from "@/domain/entities/Valuation";
import { createVehicle, type Vehicle } from "@/domain/entities/Vehicle";
import type { DemoAccountRefs } from "./accounts-flows.demo";
import type { DemoBuildContext } from "./deterministic-ids";

export interface DemoVehicleRefs {
  readonly fund: Vehicle;
  readonly etf: Vehicle;
  readonly stock: Vehicle;
  readonly pension: Vehicle;
}

export interface DemoPortfolioAndGoalsResult {
  readonly vehicles: readonly Vehicle[];
  readonly vehicleRefs: DemoVehicleRefs;
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly goals: readonly AnnualGoal[];
}

const FUND_SERIES = [
  { total: 1_890_000, units: "370.0000", price: 5_108 },
  { total: 1_960_000, units: "380.0000", price: 5_158 },
  { total: 2_050_000, units: "395.0000", price: 5_190 },
  { total: 2_010_000, units: "380.0000", price: 5_289 },
  { total: 2_190_000, units: "410.0000", price: 5_341 },
  { total: 2_280_000, units: "420.5000", price: 5_422 },
] as const;

const ETF_SERIES = [
  { total: 965_000, units: "100.0000", price: 9_650 },
  { total: 1_030_000, units: "105.0000", price: 9_810 },
  { total: 1_045_000, units: "105.0000", price: 9_952 },
  { total: 1_125_000, units: "112.0000", price: 10_045 },
  { total: 1_140_000, units: "115.0000", price: 9_913 },
  { total: 1_160_000, units: "115.0000", price: 10_087 },
] as const;

const STOCK_SERIES = [
  { total: 410_000, units: "85.0000", price: 4_824 },
  { total: 425_000, units: "85.0000", price: 5_000 },
  { total: 432_000, units: "85.0000", price: 5_082 },
  { total: 440_000, units: "85.0000", price: 5_176 },
  { total: 355_000, units: "70.0000", price: 5_071 },
  { total: 365_000, units: "70.0000", price: 5_214 },
] as const;

const PENSION_SERIES = [
  { total: 662_000, units: "450.0000", price: 1_471 },
  { total: 678_000, units: "460.0000", price: 1_474 },
  { total: 705_000, units: "475.0000", price: 1_484 },
  { total: 720_000, units: "480.0000", price: 1_500 },
  { total: 745_000, units: "490.0000", price: 1_520 },
  { total: 770_000, units: "495.2500", price: 1_555 },
] as const;

function buildDemoVehicles(ctx: DemoBuildContext): DemoVehicleRefs {
  const { userId, startMonth, nowIso, id } = ctx;

  const fund = createVehicle({
    id: id("vehicle:fund"),
    userId,
    name: "Vanguard Global Stock Index",
    isinOrTicker: "IE00B03HD191",
    yahooTicker: "0P00000RQC.F",
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 1_800_000,
    startMonth,
    infoUnits: "420.5000",
    infoUnitPriceCents: 5_422,
    bucketKey: "liquid_growth",
    kidRiskLevel: 4,
    nowIso,
  });

  const etf = createVehicle({
    id: id("vehicle:etf"),
    userId,
    name: "iShares Core MSCI World ETF",
    isinOrTicker: "IE00B4L5Y983",
    yahooTicker: "IWDA.AS",
    type: "etf",
    institution: "DEGIRO",
    initialValueCents: 950_000,
    startMonth,
    infoUnits: "115.0000",
    infoUnitPriceCents: 10_087,
    bucketKey: "liquid_growth",
    kidRiskLevel: 4,
    nowIso,
  });

  const stock = createVehicle({
    id: id("vehicle:stock"),
    userId,
    name: "Inditex S.A.",
    isinOrTicker: "ITX.MC",
    yahooTicker: "ITX.MC",
    type: "stock",
    institution: "DEGIRO",
    initialValueCents: 400_000,
    startMonth,
    infoUnits: "70.0000",
    infoUnitPriceCents: 5_214,
    bucketKey: "liquid_growth",
    kidRiskLevel: 6,
    nowIso,
  });

  const pension = createVehicle({
    id: id("vehicle:pension_plan"),
    userId,
    name: "Plan Pensiones Indexado Global",
    isinOrTicker: "N5394",
    type: "pension_plan",
    institution: "Indexa Capital",
    initialValueCents: 650_000,
    startMonth,
    infoUnits: "495.2500",
    infoUnitPriceCents: 1_555,
    bucketKey: "alternatives_illiquid",
    kidRiskLevel: 4,
    nowIso,
  });

  return { fund, etf, stock, pension };
}

function buildDemoValuations(
  ctx: DemoBuildContext,
  vehicles: DemoVehicleRefs,
): readonly Valuation[] {
  const { userId, months, nowIso, id } = ctx;
  const valuations: Valuation[] = [];

  const seriesEntries = [
    { key: "fund", vehicleId: vehicles.fund.id, points: FUND_SERIES },
    { key: "etf", vehicleId: vehicles.etf.id, points: ETF_SERIES },
    { key: "stock", vehicleId: vehicles.stock.id, points: STOCK_SERIES },
    { key: "pension", vehicleId: vehicles.pension.id, points: PENSION_SERIES },
  ] as const;

  for (let i = 0; i < 6; i += 1) {
    const month = months[i];
    if (month === undefined) {
      continue;
    }
    const yearMonth = month.toString();

    for (const entry of seriesEntries) {
      const point = entry.points[i];
      if (point === undefined) {
        continue;
      }
      valuations.push(
        createValuation({
          id: id(`val:${entry.key}:${i}`),
          userId,
          vehicleId: entry.vehicleId,
          yearMonth,
          totalValueCents: point.total,
          infoUnits: point.units,
          infoUnitPriceCents: point.price,
          nowIso,
        }),
      );
    }
  }

  return valuations;
}

function buildDemoTransactions(
  ctx: DemoBuildContext,
  accounts: DemoAccountRefs,
  vehicles: DemoVehicleRefs,
): readonly CapitalTransaction[] {
  const { userId, months, nowIso, id } = ctx;
  const [m0, m1, m2, m3, m4, m5] = months;

  // Movimientos de capital cubriendo los 4 tipos: transfer, buy, sell, switch
  return [
    createCapitalTransaction({
      id: id("tx:transfer:savings"),
      userId,
      date: `${m0.toString()}-05`,
      type: "transfer",
      sourceAccountId: accounts.checking.id,
      targetAccountId: accounts.savings.id,
      amountCents: 50_000,
      notes: "Ahorro mensual a cuenta remunerada",
      nowIso,
    }),
    createCapitalTransaction({
      id: id("tx:transfer:broker"),
      userId,
      date: `${m1.toString()}-08`,
      type: "transfer",
      sourceAccountId: accounts.checking.id,
      targetAccountId: accounts.brokerCash.id,
      amountCents: 120_000,
      notes: "Traspaso de liquidez al bróker",
      nowIso,
    }),
    createCapitalTransaction({
      id: id("tx:buy:fund"),
      userId,
      date: `${m1.toString()}-12`,
      type: "buy",
      sourceAccountId: accounts.brokerCash.id,
      targetVehicleId: vehicles.fund.id,
      amountCents: 60_000,
      notes: "Aportación periódica fondo indexado",
      nowIso,
    }),
    createCapitalTransaction({
      id: id("tx:buy:etf"),
      userId,
      date: `${m2.toString()}-10`,
      type: "buy",
      sourceAccountId: accounts.brokerCash.id,
      targetVehicleId: vehicles.etf.id,
      amountCents: 50_000,
      notes: "Compra ETF MSCI World",
      nowIso,
    }),
    createCapitalTransaction({
      id: id("tx:buy:pension"),
      userId,
      date: `${m2.toString()}-20`,
      type: "buy",
      sourceAccountId: accounts.checking.id,
      targetVehicleId: vehicles.pension.id,
      amountCents: 25_000,
      notes: "Aportación plan de pensiones",
      nowIso,
    }),
    createCapitalTransaction({
      id: id("tx:switch:fund_to_etf"),
      userId,
      date: `${m3.toString()}-14`,
      type: "switch",
      sourceVehicleId: vehicles.fund.id,
      targetVehicleId: vehicles.etf.id,
      amountCents: 75_000,
      notes: "Rebalanceo parcial entre vehículos",
      nowIso,
    }),
    createCapitalTransaction({
      id: id("tx:sell:stock"),
      userId,
      date: `${m4.toString()}-18`,
      type: "sell",
      sourceVehicleId: vehicles.stock.id,
      targetAccountId: accounts.brokerCash.id,
      amountCents: 80_000,
      isFullLiquidation: false,
      notes: "Toma parcial de beneficios en renta variable",
      nowIso,
    }),
    createCapitalTransaction({
      id: id("tx:buy:fund_latest"),
      userId,
      date: `${m5.toString()}-06`,
      type: "buy",
      sourceAccountId: accounts.brokerCash.id,
      targetVehicleId: vehicles.fund.id,
      amountCents: 55_000,
      notes: "Aportación del mes en curso",
      nowIso,
    }),
  ];
}

function buildDemoGoals(
  ctx: DemoBuildContext,
  checkingAccountId: string,
): readonly AnnualGoal[] {
  const { userId, currentMonth, nowIso, id } = ctx;
  const goalYear = currentMonth.year;

  return [
    createAnnualGoal({
      id: id("goal:annual_savings"),
      userId,
      year: goalYear,
      name: `Ahorro anual ${goalYear}`,
      type: "annual_savings",
      scope: "global",
      scopeIds: [],
      targetCents: 1_500_000,
      priorAccumulatedCents: 0,
      nowIso,
    }),
    createAnnualGoal({
      id: id("goal:net_worth_target"),
      userId,
      year: goalYear,
      name: "Meta de patrimonio neto",
      type: "net_worth_target",
      scope: "global",
      scopeIds: [],
      targetCents: 7_500_000,
      priorAccumulatedCents: 0,
      nowIso,
    }),
    createAnnualGoal({
      id: id("goal:spending_cap"),
      userId,
      year: goalYear,
      name: "Techo de gasto cuenta principal",
      type: "spending_cap",
      scope: "accounts",
      scopeIds: [checkingAccountId],
      targetCents: 2_400_000,
      priorAccumulatedCents: 0,
      nowIso,
    }),
  ];
}

export function buildDemoPortfolioAndGoals(
  ctx: DemoBuildContext,
  accountRefs: DemoAccountRefs,
): DemoPortfolioAndGoalsResult {
  const vehicleRefs = buildDemoVehicles(ctx);
  const vehicles: readonly Vehicle[] = [
    vehicleRefs.fund,
    vehicleRefs.etf,
    vehicleRefs.stock,
    vehicleRefs.pension,
  ];
  const valuations = buildDemoValuations(ctx, vehicleRefs);
  const transactions = buildDemoTransactions(ctx, accountRefs, vehicleRefs);
  const goals = buildDemoGoals(ctx, accountRefs.checking.id);

  return { vehicles, vehicleRefs, valuations, transactions, goals };
}
