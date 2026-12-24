import { createAccount, type Account } from "@/domain/entities/Account";
import {
  createAnalysisInstrument,
  type AnalysisInstrument,
} from "@/domain/entities/AnalysisInstrument";
import {
  createAnnualGoal,
  type AnnualGoal,
} from "@/domain/entities/AnnualGoal";
import {
  createDefaultAppSettings,
  type AppSettings,
} from "@/domain/entities/AppSettings";
import {
  createBucketTarget,
  DEFAULT_BUCKET_TARGETS,
  PATRIMONIAL_BUCKET_ORDER,
  type BucketTarget,
} from "@/domain/entities/BucketTarget";
import {
  createCapitalTransaction,
  type CapitalTransaction,
} from "@/domain/entities/CapitalTransaction";
import {
  createInstrumentAnnualReturn,
  type InstrumentAnnualReturn,
} from "@/domain/entities/InstrumentAnnualReturn";
import {
  createInstrumentMonthlyReturn,
  type InstrumentMonthlyReturn,
} from "@/domain/entities/InstrumentMonthlyReturn";
import {
  createMonthlyFlow,
  type MonthlyFlow,
} from "@/domain/entities/MonthlyFlow";
import { createValuation, type Valuation } from "@/domain/entities/Valuation";
import { createVehicle, type Vehicle } from "@/domain/entities/Vehicle";
import {
  createWatchlistAnnualReturn,
  type WatchlistAnnualReturn,
} from "@/domain/entities/WatchlistAnnualReturn";
import {
  createWatchlistInstrument,
  type WatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";
import {
  buildWatchlistLinks,
  type WatchlistLink,
} from "@/domain/entities/WatchlistLink";
import {
  createWatchlistMonthlyReturn,
  type WatchlistMonthlyReturn,
} from "@/domain/entities/WatchlistMonthlyReturn";
import {
  deduplicateWatchlistTags,
  type WatchlistTag,
} from "@/domain/entities/WatchlistTag";
import type { Clock } from "@/domain/ports/Clock";
import { DefaultBenchmarkSeed } from "@/domain/services/DefaultBenchmarkSeed";
import type { YearMonth } from "@/domain/value-objects/YearMonth";

export interface DemoDataSet {
  readonly settings: AppSettings;
  readonly accounts: readonly Account[];
  readonly vehicles: readonly Vehicle[];
  readonly monthlyFlows: readonly MonthlyFlow[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly goals: readonly AnnualGoal[];
  readonly analysisInstruments: readonly AnalysisInstrument[];
  readonly instrumentAnnualReturns: readonly InstrumentAnnualReturn[];
  readonly instrumentMonthlyReturns: readonly InstrumentMonthlyReturn[];
  readonly watchlistInstruments: readonly WatchlistInstrument[];
  readonly watchlistLinks: readonly WatchlistLink[];
  readonly watchlistTags: readonly WatchlistTag[];
  readonly watchlistAnnualReturns: readonly WatchlistAnnualReturn[];
  readonly watchlistMonthlyReturns: readonly WatchlistMonthlyReturn[];
  readonly bucketTargets: readonly BucketTarget[];
}

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function toHex8(value: number): string {
  return (value >>> 0).toString(16).padStart(8, "0");
}

function deterministicUuid(userId: string, key: string): string {
  const base = `${userId}::demo::${key}`;
  const h1 = fnv1a32(`${base}:0`, 0x811c9dc5);
  const h2 = fnv1a32(`${base}:1`, 0x9e3779b9);
  const h3 = fnv1a32(`${base}:2`, 0x85ebca6b);
  const h4 = fnv1a32(`${base}:3`, 0xc2b2ae35);

  const part1 = toHex8(h1);
  const part2 = toHex8(h2).slice(0, 4);
  const part3 = `4${toHex8(h2).slice(5, 8)}`;
  const variantNibble = ((h3 >>> 28) & 0x3) | 0x8;
  const part4 = `${variantNibble.toString(16)}${toHex8(h3).slice(1, 4)}`;
  const part5 = `${toHex8(h3).slice(4, 8)}${toHex8(h4)}`;

  return `${part1}-${part2}-${part3}-${part4}-${part5}`;
}

type SixMonthsTuple = readonly [
  YearMonth,
  YearMonth,
  YearMonth,
  YearMonth,
  YearMonth,
  YearMonth,
];

function buildSixMonthsWindow(currentMonth: YearMonth): SixMonthsTuple {
  const m5 = currentMonth;
  const m4 = m5.previous();
  const m3 = m4.previous();
  const m2 = m3.previous();
  const m1 = m2.previous();
  const m0 = m1.previous();
  return [m0, m1, m2, m3, m4, m5];
}

export class DemoDataBuilder {
  static build(userId: string, clock: Clock): DemoDataSet {
    const nowIso = clock.nowIso();
    const currentMonth = clock.currentYearMonth();
    const months = buildSixMonthsWindow(currentMonth);
    const [m0, m1, m2, m3, m4, m5] = months;
    const startMonth = m0.toString();

    const id = (key: string): string => deterministicUuid(userId, key);

    const settings = createDefaultAppSettings(userId, nowIso);

    const checkingAccount = createAccount({
      id: id("account:checking"),
      userId,
      name: "Cuenta Nómina",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 450_000,
      startMonth,
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso,
    });

    const savingsAccount = createAccount({
      id: id("account:savings"),
      userId,
      name: "Cuenta Remunerada",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 1_200_000,
      startMonth,
      bucketKey: "defensive_income",
      kidRiskLevel: 1,
      nowIso,
    });

    const brokerCashAccount = createAccount({
      id: id("account:broker_cash"),
      userId,
      name: "Efectivo Bróker",
      institution: "MyInvestor",
      type: "broker_cash",
      initialBalanceCents: 150_000,
      startMonth,
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso,
    });

    const accounts: readonly Account[] = [
      checkingAccount,
      savingsAccount,
      brokerCashAccount,
    ];

    const fundVehicle = createVehicle({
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

    const etfVehicle = createVehicle({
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

    const stockVehicle = createVehicle({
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

    const pensionVehicle = createVehicle({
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

    const vehicles: readonly Vehicle[] = [
      fundVehicle,
      etfVehicle,
      stockVehicle,
      pensionVehicle,
    ];

    // 6 meses de flujos mensuales (m0..m4 cerrados, m5 abierto)
    const checkingIncomes = [
      320_000, 320_000, 325_000, 325_000, 330_000, 330_000,
    ] as const;
    const checkingExpenses = [
      185_000, 192_000, 178_000, 189_000, 184_000, 175_000,
    ] as const;
    const savingsInterests = [2_500, 2_600, 2_750, 2_900, 3_050, 3_200] as const;

    const monthlyFlows: MonthlyFlow[] = [];
    for (let i = 0; i < 6; i += 1) {
      const month = months[i];
      const incomeCents = checkingIncomes[i];
      const expenseCents = checkingExpenses[i];
      const interestCents = savingsInterests[i];
      if (
        month === undefined ||
        incomeCents === undefined ||
        expenseCents === undefined ||
        interestCents === undefined
      ) {
        continue;
      }
      const ym = month.toString();
      const isClosed = i < 5;

      monthlyFlows.push(
        createMonthlyFlow({
          id: id(`flow:checking:${i}`),
          userId,
          accountId: checkingAccount.id,
          yearMonth: ym,
          incomeCents,
          expenseCents,
          adjustmentCents: 0,
          isClosed,
          nowIso,
        }),
      );

      monthlyFlows.push(
        createMonthlyFlow({
          id: id(`flow:savings:${i}`),
          userId,
          accountId: savingsAccount.id,
          yearMonth: ym,
          incomeCents: interestCents,
          expenseCents: 0,
          adjustmentCents: 0,
          isClosed,
          nowIso,
        }),
      );

      monthlyFlows.push(
        createMonthlyFlow({
          id: id(`flow:broker_cash:${i}`),
          userId,
          accountId: brokerCashAccount.id,
          yearMonth: ym,
          incomeCents: 0,
          expenseCents: 0,
          adjustmentCents: 0,
          isClosed,
          nowIso,
        }),
      );
    }

    // 6 meses de valoraciones coherentes para los 4 vehículos
    const fundSeries = [
      { total: 1_890_000, units: "370.0000", price: 5_108 },
      { total: 1_960_000, units: "380.0000", price: 5_158 },
      { total: 2_050_000, units: "395.0000", price: 5_190 },
      { total: 2_010_000, units: "380.0000", price: 5_289 },
      { total: 2_190_000, units: "410.0000", price: 5_341 },
      { total: 2_280_000, units: "420.5000", price: 5_422 },
    ] as const;

    const etfSeries = [
      { total: 965_000, units: "100.0000", price: 9_650 },
      { total: 1_030_000, units: "105.0000", price: 9_810 },
      { total: 1_045_000, units: "105.0000", price: 9_952 },
      { total: 1_125_000, units: "112.0000", price: 10_045 },
      { total: 1_140_000, units: "115.0000", price: 9_913 },
      { total: 1_160_000, units: "115.0000", price: 10_087 },
    ] as const;

    const stockSeries = [
      { total: 410_000, units: "85.0000", price: 4_824 },
      { total: 425_000, units: "85.0000", price: 5_000 },
      { total: 432_000, units: "85.0000", price: 5_082 },
      { total: 440_000, units: "85.0000", price: 5_176 },
      { total: 355_000, units: "70.0000", price: 5_071 },
      { total: 365_000, units: "70.0000", price: 5_214 },
    ] as const;

    const pensionSeries = [
      { total: 662_000, units: "450.0000", price: 1_471 },
      { total: 678_000, units: "460.0000", price: 1_474 },
      { total: 705_000, units: "475.0000", price: 1_484 },
      { total: 720_000, units: "480.0000", price: 1_500 },
      { total: 745_000, units: "490.0000", price: 1_520 },
      { total: 770_000, units: "495.2500", price: 1_555 },
    ] as const;

    const valuations: Valuation[] = [];
    for (let i = 0; i < 6; i += 1) {
      const month = months[i];
      const fundPoint = fundSeries[i];
      const etfPoint = etfSeries[i];
      const stockPoint = stockSeries[i];
      const pensionPoint = pensionSeries[i];
      if (
        month === undefined ||
        fundPoint === undefined ||
        etfPoint === undefined ||
        stockPoint === undefined ||
        pensionPoint === undefined
      ) {
        continue;
      }
      const ym = month.toString();

      valuations.push(
        createValuation({
          id: id(`val:fund:${i}`),
          userId,
          vehicleId: fundVehicle.id,
          yearMonth: ym,
          totalValueCents: fundPoint.total,
          infoUnits: fundPoint.units,
          infoUnitPriceCents: fundPoint.price,
          nowIso,
        }),
      );
      valuations.push(
        createValuation({
          id: id(`val:etf:${i}`),
          userId,
          vehicleId: etfVehicle.id,
          yearMonth: ym,
          totalValueCents: etfPoint.total,
          infoUnits: etfPoint.units,
          infoUnitPriceCents: etfPoint.price,
          nowIso,
        }),
      );
      valuations.push(
        createValuation({
          id: id(`val:stock:${i}`),
          userId,
          vehicleId: stockVehicle.id,
          yearMonth: ym,
          totalValueCents: stockPoint.total,
          infoUnits: stockPoint.units,
          infoUnitPriceCents: stockPoint.price,
          nowIso,
        }),
      );
      valuations.push(
        createValuation({
          id: id(`val:pension:${i}`),
          userId,
          vehicleId: pensionVehicle.id,
          yearMonth: ym,
          totalValueCents: pensionPoint.total,
          infoUnits: pensionPoint.units,
          infoUnitPriceCents: pensionPoint.price,
          nowIso,
        }),
      );
    }

    // Movimientos de capital cubriendo los 4 tipos: transfer, buy, sell, switch
    const transactions: readonly CapitalTransaction[] = [
      createCapitalTransaction({
        id: id("tx:transfer:savings"),
        userId,
        date: `${m0.toString()}-05`,
        type: "transfer",
        sourceAccountId: checkingAccount.id,
        targetAccountId: savingsAccount.id,
        amountCents: 50_000,
        notes: "Ahorro mensual a cuenta remunerada",
        nowIso,
      }),
      createCapitalTransaction({
        id: id("tx:transfer:broker"),
        userId,
        date: `${m1.toString()}-08`,
        type: "transfer",
        sourceAccountId: checkingAccount.id,
        targetAccountId: brokerCashAccount.id,
        amountCents: 120_000,
        notes: "Traspaso de liquidez al bróker",
        nowIso,
      }),
      createCapitalTransaction({
        id: id("tx:buy:fund"),
        userId,
        date: `${m1.toString()}-12`,
        type: "buy",
        sourceAccountId: brokerCashAccount.id,
        targetVehicleId: fundVehicle.id,
        amountCents: 60_000,
        notes: "Aportación periódica fondo indexado",
        nowIso,
      }),
      createCapitalTransaction({
        id: id("tx:buy:etf"),
        userId,
        date: `${m2.toString()}-10`,
        type: "buy",
        sourceAccountId: brokerCashAccount.id,
        targetVehicleId: etfVehicle.id,
        amountCents: 50_000,
        notes: "Compra ETF MSCI World",
        nowIso,
      }),
      createCapitalTransaction({
        id: id("tx:buy:pension"),
        userId,
        date: `${m2.toString()}-20`,
        type: "buy",
        sourceAccountId: checkingAccount.id,
        targetVehicleId: pensionVehicle.id,
        amountCents: 25_000,
        notes: "Aportación plan de pensiones",
        nowIso,
      }),
      createCapitalTransaction({
        id: id("tx:switch:fund_to_etf"),
        userId,
        date: `${m3.toString()}-14`,
        type: "switch",
        sourceVehicleId: fundVehicle.id,
        targetVehicleId: etfVehicle.id,
        amountCents: 75_000,
        notes: "Rebalanceo parcial entre vehículos",
        nowIso,
      }),
      createCapitalTransaction({
        id: id("tx:sell:stock"),
        userId,
        date: `${m4.toString()}-18`,
        type: "sell",
        sourceVehicleId: stockVehicle.id,
        targetAccountId: brokerCashAccount.id,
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
        sourceAccountId: brokerCashAccount.id,
        targetVehicleId: fundVehicle.id,
        amountCents: 55_000,
        notes: "Aportación del mes en curso",
        nowIso,
      }),
    ];

    const goalYear = currentMonth.year;
    const goals: readonly AnnualGoal[] = [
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
        scopeIds: [checkingAccount.id],
        targetCents: 2_400_000,
        priorAccumulatedCents: 0,
        nowIso,
      }),
    ];

    // Bloque Análisis (Spec 13): MSCI World (2001-2025) + 3 instrumentos demo
    let benchmarkSeq = 0;
    const benchmarkSeed = DefaultBenchmarkSeed.build({
      userId,
      nowIso,
      generateId: () => {
        const key =
          benchmarkSeq === 0
            ? "analysis:instrument:msci_world_eur"
            : `analysis:annual:msci_world_eur:${benchmarkSeq}`;
        benchmarkSeq += 1;
        return id(key);
      },
    });

    const linkedFundInstrument = createAnalysisInstrument({
      id: id("analysis:instrument:vanguard_global"),
      userId,
      name: "Vanguard Global Stock Index",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      linkedVehicleId: fundVehicle.id,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Fondo indexado global vinculado a tu posición en Cartera.",
      nowIso,
    });

    const etfMonthlyInstrument = createAnalysisInstrument({
      id: id("analysis:instrument:ishares_msci_world_etf"),
      userId,
      name: "iShares Core MSCI World ETF",
      isinOrTicker: "IWDA / IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
      linkedVehicleId: etfVehicle.id,
      benchmarkKey: null,
      isBenchmark: false,
      notes:
        "ETF con histórico mensual realista 2024–2026 incluyendo meses N/D.",
      nowIso,
    });

    const pensionAnnualInstrument = createAnalysisInstrument({
      id: id("analysis:instrument:pension_indexado"),
      userId,
      name: "Plan Pensiones Indexado Global",
      isinOrTicker: "N5394",
      type: "pension_plan",
      linkedVehicleId: pensionVehicle.id,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Plan de pensiones con histórico únicamente anual.",
      nowIso,
    });

    const analysisInstruments: readonly AnalysisInstrument[] = [
      benchmarkSeed.instrument,
      linkedFundInstrument,
      etfMonthlyInstrument,
      pensionAnnualInstrument,
    ];

    const linkedFundAnnualSpecs = [
      { year: 2019, returnBps: 2975 },
      { year: 2020, returnBps: 612 },
      { year: 2021, returnBps: 3082 },
      { year: 2022, returnBps: -1295 },
      { year: 2023, returnBps: 1938 },
      { year: 2024, returnBps: 2635 },
      { year: 2025, returnBps: 658 },
    ] as const;

    const etfPriorAnnualSpecs = [
      { year: 2021, returnBps: 3090 },
      { year: 2022, returnBps: -1282 },
      { year: 2023, returnBps: 1948 },
    ] as const;

    const pensionAnnualSpecs = [
      { year: 2020, returnBps: 485 },
      { year: 2021, returnBps: 2410 },
      { year: 2022, returnBps: -1140 },
      { year: 2023, returnBps: 1580 },
      { year: 2024, returnBps: 2190 },
      { year: 2025, returnBps: 590 },
    ] as const;

    const instrumentAnnualReturns: readonly InstrumentAnnualReturn[] = [
      ...benchmarkSeed.annualReturns,
      ...linkedFundAnnualSpecs.map((entry) =>
        createInstrumentAnnualReturn({
          id: id(`analysis:annual:vanguard_global:${entry.year}`),
          userId,
          instrumentId: linkedFundInstrument.id,
          year: entry.year,
          returnBps: entry.returnBps,
          source: "manual",
          updatedAt: nowIso,
        }),
      ),
      ...etfPriorAnnualSpecs.map((entry) =>
        createInstrumentAnnualReturn({
          id: id(`analysis:annual:ishares_etf:${entry.year}`),
          userId,
          instrumentId: etfMonthlyInstrument.id,
          year: entry.year,
          returnBps: entry.returnBps,
          source: "manual",
          updatedAt: nowIso,
        }),
      ),
      ...pensionAnnualSpecs.map((entry) =>
        createInstrumentAnnualReturn({
          id: id(`analysis:annual:pension:${entry.year}`),
          userId,
          instrumentId: pensionAnnualInstrument.id,
          year: entry.year,
          returnBps: entry.returnBps,
          source: "manual",
          updatedAt: nowIso,
        }),
      ),
    ];

    // Serie mensual 2024-2026 del ETF (2024 y 2025 completos 12/12 m; 2026 con hueco N/D en 2026-08 y sin 2026-11/12)
    const etfMonthlySpecs: readonly {
      readonly yearMonth: string;
      readonly closePrice: string | null;
      readonly returnBps: number | null;
    }[] = [
      { yearMonth: "2024-01", closePrice: "84.120", returnBps: 285 },
      { yearMonth: "2024-02", closePrice: "87.905", returnBps: 450 },
      { yearMonth: "2024-03", closePrice: "90.894", returnBps: 340 },
      { yearMonth: "2024-04", closePrice: "88.349", returnBps: -280 },
      { yearMonth: "2024-05", closePrice: "91.044", returnBps: null },
      { yearMonth: "2024-06", closePrice: "94.003", returnBps: 325 },
      { yearMonth: "2024-07", closePrice: "94.849", returnBps: 90 },
      { yearMonth: "2024-08", closePrice: "95.228", returnBps: 40 },
      { yearMonth: "2024-09", closePrice: "96.133", returnBps: 95 },
      { yearMonth: "2024-10", closePrice: "96.854", returnBps: 75 },
      { yearMonth: "2024-11", closePrice: "104.070", returnBps: 745 },
      { yearMonth: "2024-12", closePrice: "103.342", returnBps: -70 },
      { yearMonth: "2025-01", closePrice: "106.597", returnBps: 315 },
      { yearMonth: "2025-02", closePrice: "105.798", returnBps: -75 },
      { yearMonth: "2025-03", closePrice: "97.440", returnBps: -790 },
      { yearMonth: "2025-04", closePrice: "93.396", returnBps: -415 },
      { yearMonth: "2025-05", closePrice: "99.046", returnBps: 605 },
      { yearMonth: "2025-06", closePrice: "99.987", returnBps: 95 },
      { yearMonth: "2025-07", closePrice: "103.787", returnBps: 380 },
      { yearMonth: "2025-08", closePrice: "104.098", returnBps: 30 },
      { yearMonth: "2025-09", closePrice: "107.013", returnBps: 280 },
      { yearMonth: "2025-10", closePrice: "110.972", returnBps: 370 },
      { yearMonth: "2025-11", closePrice: "110.695", returnBps: -25 },
      { yearMonth: "2025-12", closePrice: "110.474", returnBps: -20 },
      { yearMonth: "2026-01", closePrice: "112.904", returnBps: 220 },
      { yearMonth: "2026-02", closePrice: "111.606", returnBps: -115 },
      { yearMonth: "2026-03", closePrice: "114.787", returnBps: 285 },
      { yearMonth: "2026-04", closePrice: "116.394", returnBps: 140 },
      { yearMonth: "2026-05", closePrice: "118.431", returnBps: 175 },
      { yearMonth: "2026-06", closePrice: "117.661", returnBps: -65 },
      { yearMonth: "2026-07", closePrice: "120.427", returnBps: 235 },
      { yearMonth: "2026-09", closePrice: "121.692", returnBps: 105 },
      { yearMonth: "2026-10", closePrice: "123.578", returnBps: 155 },
    ];

    const instrumentMonthlyReturns: readonly InstrumentMonthlyReturn[] =
      etfMonthlySpecs.map((entry) =>
        createInstrumentMonthlyReturn({
          id: id(`analysis:monthly:ishares_etf:${entry.yearMonth}`),
          userId,
          instrumentId: etfMonthlyInstrument.id,
          yearMonth: entry.yearMonth,
          closePrice: entry.closePrice,
          returnBps: entry.returnBps,
          source: "csv",
          updatedAt: nowIso,
        }),
      );

    // Bloque Watchlist (Spec 15 — S36): MSCI World + S&P 500 + 3 instrumentos realistas
    let wlBenchmarkSeq = 0;
    const wlBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
      userId,
      nowIso,
      generateId: () => {
        const key =
          wlBenchmarkSeq === 0
            ? "watchlist:instrument:msci_world_eur"
            : `watchlist:annual:msci_world_eur:${wlBenchmarkSeq}`;
        wlBenchmarkSeq += 1;
        return id(key);
      },
    });

    const wlSp500Index = createWatchlistInstrument({
      id: id("watchlist:instrument:sp500_eur"),
      userId,
      name: "S&P 500 (EUR, Acumulación)",
      isin: null,
      ticker: "SPXEUR",
      yahooTicker: "^GSPC",
      morningstarId: null,
      type: "index",
      assetManager: "S&P Dow Jones Indices",
      terBps: null,
      benchmarkInstrumentId: null,
      benchmarkLabel: null,
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Índice de las 500 mayores empresas cotizadas de Estados Unidos en EUR (dividendos netos reinvertidos).",
      notes: "Referencia secundaria para fondos y ETFs de bolsa estadounidense.",
      nowIso,
    });

    const wlVanguardGlobal = createWatchlistInstrument({
      id: id("watchlist:instrument:vanguard_global"),
      userId,
      name: "Vanguard Global Stock Index Fund EUR Acc",
      isin: "IE00B03HD191",
      ticker: "0P00000T7J",
      yahooTicker: "0P00000RQC.F",
      morningstarId: "F0GBR04SKK",
      type: "fund",
      assetManager: "Vanguard",
      terBps: 18,
      benchmarkInstrumentId: wlBenchmarkSeed.instrument.id,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Fondo índice de acumulación que replica el MSCI World con traspasabilidad fiscal en España.",
      notes:
        "Coincide por ISIN con la posición principal de Cartera; listo para sincronizar históricos hacia Análisis.",
      nowIso,
    });

    const wlVanguardSp500Etf = createWatchlistInstrument({
      id: id("watchlist:instrument:vanguard_sp500_etf"),
      userId,
      name: "Vanguard S&P 500 UCITS ETF (EUR Acc)",
      isin: "IE00BFMXXD54",
      ticker: "VUAA",
      yahooTicker: "VUAA.DE",
      morningstarId: "0P0001I3RL",
      type: "etf",
      assetManager: "Vanguard",
      terBps: 7,
      benchmarkInstrumentId: wlSp500Index.id,
      benchmarkLabel: "S&P 500 NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "ETF UCITS de réplica física completa sobre el S&P 500 en acumulación con costes ultrabajos.",
      notes:
        "Candidato en seguimiento con serie mensual 2024–2026 (incluye hueco N/D en agosto 2026).",
      nowIso,
    });

    const wlFundsmithQuality = createWatchlistInstrument({
      id: id("watchlist:instrument:fundsmith_equity"),
      userId,
      name: "Fundsmith Equity Fund T EUR Acc",
      isin: "LU0690375182",
      ticker: "FSEQTEA",
      morningstarId: "F00000OHB3",
      type: "fund",
      assetManager: "Fundsmith",
      terBps: 104,
      benchmarkInstrumentId: wlBenchmarkSeed.instrument.id,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Fondo de gestión activa estilo quality growth concentrado en compañías globales con altos retornos sobre capital.",
      notes:
        "Seguimiento con histórico únicamente anual para comparar alpha y consistencia frente al MSCI World.",
      nowIso,
    });

    // Índices primero para satisfacer la auto-FK benchmark_instrument_id en inserción por lotes
    const watchlistInstruments: readonly WatchlistInstrument[] = [
      wlBenchmarkSeed.instrument,
      wlSp500Index,
      wlVanguardGlobal,
      wlVanguardSp500Etf,
      wlFundsmithQuality,
    ];

    let wlLinkSeq = 0;
    const nextWlLinkId = () => {
      wlLinkSeq += 1;
      return id(`watchlist:link:${wlLinkSeq}`);
    };

    const watchlistLinks: readonly WatchlistLink[] = [
      ...buildWatchlistLinks({
        userId,
        instrumentId: wlVanguardGlobal.id,
        createdAt: nowIso,
        generateId: nextWlLinkId,
        links: [
          {
            provider: "morningstar",
            label: "Morningstar España",
            url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F0GBR04SKK",
          },
          {
            provider: "finect",
            label: "Ficha Finect",
            url: "https://www.finect.com/fondos-inversion/IE00B03HD191-Vanguard_global_stock_index_eur_acc",
          },
        ],
      }),
      ...buildWatchlistLinks({
        userId,
        instrumentId: wlVanguardSp500Etf.id,
        createdAt: nowIso,
        generateId: nextWlLinkId,
        links: [
          {
            provider: "justetf",
            label: "Ficha JustETF",
            url: "https://www.justetf.com/en/etf-profile.html?isin=IE00BFMXXD54",
          },
          {
            provider: "morningstar",
            label: "Morningstar ETF",
            url: "https://www.morningstar.es/es/etf/snapshot/snapshot.aspx?id=0P0001I3RL",
          },
        ],
      }),
      ...buildWatchlistLinks({
        userId,
        instrumentId: wlFundsmithQuality.id,
        createdAt: nowIso,
        generateId: nextWlLinkId,
        links: [
          {
            provider: "morningstar",
            label: "Morningstar España",
            url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000OHB3",
          },
          {
            provider: "finect",
            label: "Ficha Finect",
            url: "https://www.finect.com/fondos-inversion/LU0690375182-Fundsmith_equity_t_eur_acc",
          },
          {
            provider: "prospectus",
            label: "Folleto Fundsmith",
            url: "https://www.fundsmith.eu/factsheets/",
          },
        ],
      }),
    ];

    let wlTagSeq = 0;
    const nextWlTagId = () => {
      wlTagSeq += 1;
      return id(`watchlist:tag:${wlTagSeq}`);
    };

    const watchlistTags: readonly WatchlistTag[] = [
      ...deduplicateWatchlistTags({
        userId,
        instrumentId: wlVanguardGlobal.id,
        createdAt: nowIso,
        generateId: nextWlTagId,
        tags: ["Renta Variable Global", "Indexado", "Core"],
      }),
      ...deduplicateWatchlistTags({
        userId,
        instrumentId: wlVanguardSp500Etf.id,
        createdAt: nowIso,
        generateId: nextWlTagId,
        tags: ["EE. UU.", "Indexado", "Bajo coste"],
      }),
      ...deduplicateWatchlistTags({
        userId,
        instrumentId: wlFundsmithQuality.id,
        createdAt: nowIso,
        generateId: nextWlTagId,
        tags: ["Quality", "Gestión Activa", "Renta Variable Global"],
      }),
    ];

    const wlSp500AnnualSpecs = [
      { year: 2019, returnBps: 3325 },
      { year: 2020, returnBps: 815 },
      { year: 2021, returnBps: 3820 },
      { year: 2022, returnBps: -1305 },
      { year: 2023, returnBps: 2170 },
      { year: 2024, returnBps: 3310 },
      { year: 2025, returnBps: 745 },
    ] as const;

    const wlVanguardSp500PriorSpecs = [
      { year: 2021, returnBps: 3805 },
      { year: 2022, returnBps: -1312 },
      { year: 2023, returnBps: 2158 },
    ] as const;

    const wlFundsmithAnnualSpecs = [
      { year: 2019, returnBps: 3250 },
      { year: 2020, returnBps: 1085 },
      { year: 2021, returnBps: 2890 },
      { year: 2022, returnBps: -1755 },
      { year: 2023, returnBps: 1410 },
      { year: 2024, returnBps: 1585 },
      { year: 2025, returnBps: 420 },
    ] as const;

    const watchlistAnnualReturns: readonly WatchlistAnnualReturn[] = [
      ...wlBenchmarkSeed.annualReturns,
      ...wlSp500AnnualSpecs.map((entry) =>
        createWatchlistAnnualReturn({
          id: id(`watchlist:annual:sp500_eur:${entry.year}`),
          userId,
          instrumentId: wlSp500Index.id,
          year: entry.year,
          returnBps: entry.returnBps,
          source: "manual",
          updatedAt: nowIso,
        }),
      ),
      ...linkedFundAnnualSpecs.map((entry) =>
        createWatchlistAnnualReturn({
          id: id(`watchlist:annual:vanguard_global:${entry.year}`),
          userId,
          instrumentId: wlVanguardGlobal.id,
          year: entry.year,
          returnBps: entry.returnBps,
          source: "manual",
          updatedAt: nowIso,
        }),
      ),
      ...wlVanguardSp500PriorSpecs.map((entry) =>
        createWatchlistAnnualReturn({
          id: id(`watchlist:annual:vanguard_sp500_etf:${entry.year}`),
          userId,
          instrumentId: wlVanguardSp500Etf.id,
          year: entry.year,
          returnBps: entry.returnBps,
          source: "manual",
          updatedAt: nowIso,
        }),
      ),
      ...wlFundsmithAnnualSpecs.map((entry) =>
        createWatchlistAnnualReturn({
          id: id(`watchlist:annual:fundsmith_equity:${entry.year}`),
          userId,
          instrumentId: wlFundsmithQuality.id,
          year: entry.year,
          returnBps: entry.returnBps,
          source: "manual",
          updatedAt: nowIso,
        }),
      ),
    ];

    const wlSp500MonthlySpecs: readonly {
      readonly yearMonth: string;
      readonly closePrice: string | null;
      readonly returnBps: number | null;
    }[] = [
      { yearMonth: "2024-01", closePrice: "87.450", returnBps: 310 },
      { yearMonth: "2024-02", closePrice: "91.997", returnBps: 520 },
      { yearMonth: "2024-03", closePrice: "95.309", returnBps: 360 },
      { yearMonth: "2024-04", closePrice: "92.259", returnBps: -320 },
      { yearMonth: "2024-05", closePrice: "95.857", returnBps: null },
      { yearMonth: "2024-06", closePrice: "99.979", returnBps: 430 },
      { yearMonth: "2024-07", closePrice: "100.379", returnBps: 40 },
      { yearMonth: "2024-08", closePrice: "100.680", returnBps: 30 },
      { yearMonth: "2024-09", closePrice: "101.989", returnBps: 130 },
      { yearMonth: "2024-10", closePrice: "103.519", returnBps: 150 },
      { yearMonth: "2024-11", closePrice: "112.422", returnBps: 860 },
      { yearMonth: "2024-12", closePrice: "111.747", returnBps: -60 },
      { yearMonth: "2025-01", closePrice: "114.652", returnBps: 260 },
      { yearMonth: "2025-02", closePrice: "113.047", returnBps: -140 },
      { yearMonth: "2025-03", closePrice: "102.760", returnBps: -910 },
      { yearMonth: "2025-04", closePrice: "97.828", returnBps: -480 },
      { yearMonth: "2025-05", closePrice: "104.285", returnBps: 660 },
      { yearMonth: "2025-06", closePrice: "105.641", returnBps: 130 },
      { yearMonth: "2025-07", closePrice: "110.289", returnBps: 440 },
      { yearMonth: "2025-08", closePrice: "110.730", returnBps: 40 },
      { yearMonth: "2025-09", closePrice: "114.273", returnBps: 320 },
      { yearMonth: "2025-10", closePrice: "118.958", returnBps: 410 },
      { yearMonth: "2025-11", closePrice: "118.482", returnBps: -40 },
      { yearMonth: "2025-12", closePrice: "118.127", returnBps: -30 },
      { yearMonth: "2026-01", closePrice: "120.962", returnBps: 240 },
      { yearMonth: "2026-02", closePrice: "119.389", returnBps: -130 },
      { yearMonth: "2026-03", closePrice: "123.090", returnBps: 310 },
      { yearMonth: "2026-04", closePrice: "124.936", returnBps: 150 },
      { yearMonth: "2026-05", closePrice: "127.310", returnBps: 190 },
      { yearMonth: "2026-06", closePrice: "126.292", returnBps: -80 },
      { yearMonth: "2026-07", closePrice: "129.576", returnBps: 260 },
      { yearMonth: "2026-09", closePrice: "131.131", returnBps: 120 },
      { yearMonth: "2026-10", closePrice: "133.426", returnBps: 175 },
    ];

    const watchlistMonthlyReturns: readonly WatchlistMonthlyReturn[] =
      wlSp500MonthlySpecs.map((entry) =>
        createWatchlistMonthlyReturn({
          id: id(`watchlist:monthly:vanguard_sp500_etf:${entry.yearMonth}`),
          userId,
          instrumentId: wlVanguardSp500Etf.id,
          yearMonth: entry.yearMonth,
          closePrice: entry.closePrice,
          returnBps: entry.returnBps,
          source: "csv",
          updatedAt: nowIso,
        }),
      );

    const bucketTargets: readonly BucketTarget[] = PATRIMONIAL_BUCKET_ORDER.map(
      (bucketKey) => {
        const defaults = DEFAULT_BUCKET_TARGETS[bucketKey];
        return createBucketTarget({
          id: id(`bucket_target:${bucketKey}`),
          userId,
          bucketKey,
          targetBps: defaults.targetBps,
          toleranceBps: defaults.toleranceBps,
          updatedAt: nowIso,
        });
      },
    );

    return {
      settings,
      accounts,
      vehicles,
      monthlyFlows,
      valuations,
      transactions,
      goals,
      analysisInstruments,
      instrumentAnnualReturns,
      instrumentMonthlyReturns,
      watchlistInstruments,
      watchlistLinks,
      watchlistTags,
      watchlistAnnualReturns,
      watchlistMonthlyReturns,
      bucketTargets,
    };
  }
}
