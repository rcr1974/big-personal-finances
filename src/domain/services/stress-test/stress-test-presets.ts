import type { CustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import type {
  EffectiveMonthlyReturn,
  ResolvedMonthlySeries,
} from "@/domain/services/quantitative/MonthlyReturnSeriesResolver";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  PatrimonialBucket,
  StressTestProxyKey,
  VehicleType,
} from "@/shared/contracts/enums.contract";
import {
  DEFAULT_STRESS_SHOCK_BPS,
  type StressTestEpisodeDto,
  type StressTestProxyDefinitionDto,
} from "@/shared/contracts/stress-test.contract";

export { DEFAULT_STRESS_SHOCK_BPS };
export const DEFAULT_SYSTEM_CRISIS_ID = "gfc_2007_2009" as const;
export const SYSTEM_MSCI_WORLD_SERIES_ID = "system_msci_world_eur" as const;

export const STRESS_TEST_PROXY_CATALOG: readonly StressTestProxyDefinitionDto[] =
  [
    {
      proxyKey: "equity_global_eur",
      label: "Renta variable global (EUR)",
      defaultDownsideCaptureBps: 10000,
      episodeDrawdownsBps: {
        gfc_2007_2009: -4850,
        correction_2018: -1210,
        covid_2020: -2010,
        inflation_rates_2022: -1670,
      },
    },
    {
      proxyKey: "bond_eur_aggregate",
      label: "Renta fija agregada (EUR)",
      defaultDownsideCaptureBps: 2000,
      episodeDrawdownsBps: {
        gfc_2007_2009: 250,
        correction_2018: 60,
        covid_2020: -210,
        inflation_rates_2022: -1640,
      },
    },
    {
      proxyKey: "cash_money_market_eur",
      label: "Monetario y liquidez (EUR)",
      defaultDownsideCaptureBps: 0,
      episodeDrawdownsBps: {
        gfc_2007_2009: 600,
        correction_2018: -10,
        covid_2020: -10,
        inflation_rates_2022: -20,
      },
    },
    {
      proxyKey: "mixed_balanced_eur",
      label: "Mixto equilibrado 60/40 (EUR)",
      defaultDownsideCaptureBps: 6400,
      episodeDrawdownsBps: {
        gfc_2007_2009: -2720,
        correction_2018: -680,
        covid_2020: -1190,
        inflation_rates_2022: -1560,
      },
    },
    {
      proxyKey: "gold_eur",
      label: "Oro / materias primas refugio (EUR)",
      defaultDownsideCaptureBps: 1000,
      episodeDrawdownsBps: {
        gfc_2007_2009: 3800,
        correction_2018: 850,
        covid_2020: 220,
        inflation_rates_2022: 680,
      },
    },
    {
      proxyKey: "alternatives_illiquid",
      label: "Alternativos e ilíquidos",
      defaultDownsideCaptureBps: 5000,
      episodeDrawdownsBps: {
        gfc_2007_2009: -2500,
        correction_2018: -800,
        covid_2020: -1500,
        inflation_rates_2022: -1200,
      },
    },
  ] as const;

export const STRESS_TEST_PROXIES_BY_KEY: Readonly<
  Record<StressTestProxyKey, StressTestProxyDefinitionDto>
> = Object.fromEntries(
  STRESS_TEST_PROXY_CATALOG.map((proxy) => [proxy.proxyKey, proxy]),
) as Record<StressTestProxyKey, StressTestProxyDefinitionDto>;

export const SYSTEM_STRESS_EPISODES: readonly StressTestEpisodeDto[] = [
  {
    id: "gfc_2007_2009",
    isSystem: true,
    name: "Crisis financiera global (2007–2009)",
    peakMonth: "2007-05",
    troughMonth: "2009-02",
    recoveryMonths: 49,
    msciWorldDrawdownBps: -4850,
    balanced6040DrawdownBps: -2720,
    proxyDrawdownsBps: {
      equity_global_eur: -4850,
      bond_eur_aggregate: 250,
      cash_money_market_eur: 600,
      mixed_balanced_eur: -2720,
      gold_eur: 3800,
      alternatives_illiquid: -2500,
    },
    description:
      "Caída severa de la renta variable global por la crisis subprime y financiera, con fuerte refugio en deuda core, liquidez y oro en EUR.",
  },
  {
    id: "correction_2018",
    isSystem: true,
    name: "Corrección de tipos y comercio (2018)",
    peakMonth: "2018-09",
    troughMonth: "2018-12",
    recoveryMonths: 4,
    msciWorldDrawdownBps: -1210,
    balanced6040DrawdownBps: -680,
    proxyDrawdownsBps: {
      equity_global_eur: -1210,
      bond_eur_aggregate: 60,
      cash_money_market_eur: -10,
      mixed_balanced_eur: -680,
      gold_eur: 850,
      alternatives_illiquid: -800,
    },
    description:
      "Corrección de último trimestre por endurecimiento monetario de la Fed y tensiones comerciales internacionales.",
  },
  {
    id: "covid_2020",
    isSystem: true,
    name: "Caída rápida COVID-19 (2020)",
    peakMonth: "2020-01",
    troughMonth: "2020-03",
    recoveryMonths: 10,
    msciWorldDrawdownBps: -2010,
    balanced6040DrawdownBps: -1190,
    proxyDrawdownsBps: {
      equity_global_eur: -2010,
      bond_eur_aggregate: -210,
      cash_money_market_eur: -10,
      mixed_balanced_eur: -1190,
      gold_eur: 220,
      alternatives_illiquid: -1500,
    },
    description:
      "Desplome abrupto en dos meses por el inicio de la pandemia global seguido de estímulos fiscales y monetarios sin precedentes.",
  },
  {
    id: "inflation_rates_2022",
    isSystem: true,
    name: "Shock de inflación y tipos (2022)",
    peakMonth: "2021-12",
    troughMonth: "2022-09",
    recoveryMonths: 18,
    msciWorldDrawdownBps: -1670,
    balanced6040DrawdownBps: -1560,
    proxyDrawdownsBps: {
      equity_global_eur: -1670,
      bond_eur_aggregate: -1640,
      cash_money_market_eur: -20,
      mixed_balanced_eur: -1560,
      gold_eur: 680,
      alternatives_illiquid: -1200,
    },
    description:
      "Repunte inflacionario y subidas rápidas de tipos de interés que provocaron caídas simultáneas en renta variable y renta fija EUR.",
  },
] as const;

export function mapCustomCrisisToEpisode(
  crisis: CustomStressCrisis,
): StressTestEpisodeDto {
  return {
    id: crisis.id,
    isSystem: false,
    name: crisis.name,
    peakMonth: crisis.peakMonth,
    troughMonth: crisis.troughMonth,
    recoveryMonths: crisis.recoveryMonths,
    msciWorldDrawdownBps: crisis.msciWorldDrawdownBps,
    balanced6040DrawdownBps: crisis.balanced6040DrawdownBps,
    proxyDrawdownsBps: {
      equity_global_eur: crisis.msciWorldDrawdownBps,
      bond_eur_aggregate: crisis.bondEurDrawdownBps,
      cash_money_market_eur: crisis.cashEurDrawdownBps,
      mixed_balanced_eur: crisis.balanced6040DrawdownBps,
      gold_eur: crisis.goldEurDrawdownBps,
      alternatives_illiquid: crisis.alternativesDrawdownBps,
    },
    description: crisis.description,
  };
}

export interface ResolveDefaultProxyParams {
  readonly bucketKey: PatrimonialBucket | null;
  readonly vehicleType: VehicleType;
  readonly kidRiskLevel: number | null;
}

export function resolveDefaultProxyKey(
  params: ResolveDefaultProxyParams,
): StressTestProxyKey {
  const { bucketKey, vehicleType, kidRiskLevel } = params;

  switch (bucketKey) {
    case "safety_liquidity":
      return "cash_money_market_eur";
    case "defensive_income":
      return "bond_eur_aggregate";
    case "liquid_growth":
      return "equity_global_eur";
    case "alternatives_illiquid":
      return "alternatives_illiquid";
    case null:
      break;
  }

  if (kidRiskLevel !== null) {
    if (kidRiskLevel <= 1) {
      return "cash_money_market_eur";
    }
    if (kidRiskLevel <= 3) {
      return "bond_eur_aggregate";
    }
    if (kidRiskLevel === 4) {
      return "mixed_balanced_eur";
    }
    return "equity_global_eur";
  }

  return vehicleType === "pension_plan"
    ? "mixed_balanced_eur"
    : "equity_global_eur";
}

// Serie mensual de referencia local-first de MSCI World EUR (2007-01 a 2025-12, 228 meses en bps)
// calibrada frente a los retornos anuales y las 4 ventanas curadas del sistema.
const MSCI_WORLD_EUR_MONTHLY_RETURNS_BY_YEAR: Readonly<
  Record<number, readonly number[]>
> = {
  2007: [250, -180, 110, 320, 290, -100, -280, 10, 190, 90, -490, -150],
  2008: [-820, -220, -460, 560, 190, -820, -220, 460, -960, -1040, -630, -570],
  2009: [-240, -816, 410, 1050, 410, 50, 740, 350, 260, -240, 290, 620],
  2010: [-130, 380, 670, 160, -210, -280, 170, -130, 210, 190, 400, 540],
  2011: [-10, 230, -340, -50, 80, -260, -100, -720, -180, 640, 100, 370],
  2012: [380, 270, 170, -30, -220, 240, 430, 20, 50, -170, 100, 40],
  2013: [220, 400, 420, 50, 150, -290, 310, -160, 250, 340, 190, 90],
  2014: [-170, 260, 20, 40, 360, 140, 60, 390, 140, 140, 250, 120],
  2015: [520, 670, 280, -200, 260, -390, 270, -810, -340, 920, 410, -460],
  2016: [-560, -110, 190, 100, 350, -90, 350, 50, -40, 60, 490, 290],
  2017: [-10, 460, 40, -30, -110, -100, -90, -60, 280, 340, -20, 60],
  2018: [160, -220, -310, 290, 420, -10, 290, 180, 60, -520, 90, -810],
  2019: [740, 390, 270, 380, -530, 430, 280, -100, 310, 20, 400, 120],
  2020: [70, -760, -1353, 1110, 320, 160, -40, 550, -160, -240, 980, 190],
  2021: [-30, 260, 660, 220, -10, 460, 180, 290, -240, 580, 60, 320],
  2022: [-390, -270, 290, -350, -170, -650, 920, -310, -775, 620, 270, -760],
  2023: [520, 10, 60, 20, 250, 360, 230, -90, -190, -270, 600, 360],
  2024: [290, 460, 340, -270, 290, 330, 80, 40, 100, 70, 750, -60],
  2025: [310, -70, -440, -260, 580, 110, 260, 120, 180, -140, 210, -170],
};

let cachedSystemMsciSeries: ResolvedMonthlySeries | null = null;

function buildSystemMsciWorldEurMonthlySeries(): ResolvedMonthlySeries {
  const points: EffectiveMonthlyReturn[] = [];
  const byYearMonth = new Map<string, number>();

  const years = Object.keys(MSCI_WORLD_EUR_MONTHLY_RETURNS_BY_YEAR)
    .map((key) => Number.parseInt(key, 10))
    .sort((a, b) => a - b);

  for (const year of years) {
    const monthly = MSCI_WORLD_EUR_MONTHLY_RETURNS_BY_YEAR[year];
    if (monthly === undefined) {
      continue;
    }
    for (let monthIndex = 0; monthIndex < monthly.length; monthIndex += 1) {
      const returnBps = monthly[monthIndex];
      if (returnBps === undefined) {
        continue;
      }
      const ym = YearMonth.of(year, monthIndex + 1);
      const yearMonth = ym.toString();
      points.push({
        yearMonth,
        ym,
        returnBps,
        origin: "stored",
      });
      byYearMonth.set(yearMonth, returnBps);
    }
  }

  return Object.freeze({
    instrumentId: SYSTEM_MSCI_WORLD_SERIES_ID,
    points: Object.freeze(points),
    monthsCount: points.length,
    hasMonthlyGaps: false,
    byYearMonth,
  });
}

export function getSystemMsciWorldEurMonthlySeries(): ResolvedMonthlySeries {
  if (cachedSystemMsciSeries === null) {
    cachedSystemMsciSeries = buildSystemMsciWorldEurMonthlySeries();
  }
  return cachedSystemMsciSeries;
}
