import type {
  StressTestEpisodeDto,
  StressTestEpisodeSummaryRowDto,
} from "@/shared/contracts/stress-test.contract";

export const SAMPLE_CUSTOM_CRISIS_ID =
  "99999999-9999-4999-8999-999999999999";

export const SAMPLE_EPISODE_GFC: StressTestEpisodeDto = {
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
    "Caída severa de la renta variable global en EUR mientras la renta fija soberana y el oro actuaron como refugio.",
};

export const SAMPLE_EPISODE_2018: StressTestEpisodeDto = {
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
    "Corrección de fin de año por tensiones comerciales y subidas de tipos.",
};

export const SAMPLE_EPISODE_COVID: StressTestEpisodeDto = {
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
  description: "Desplome rápido por confinamientos seguido de fuerte rebote.",
};

export const SAMPLE_EPISODE_2022: StressTestEpisodeDto = {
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
    "A diferencia de 2008 o 2020, en 2022 la renta fija sufrió casi tanto como la renta variable por la subida de tipos.",
};

export const SAMPLE_EPISODE_CUSTOM_2011: StressTestEpisodeDto = {
  id: SAMPLE_CUSTOM_CRISIS_ID,
  isSystem: false,
  name: "Deuda europea 2011",
  peakMonth: "2011-05",
  troughMonth: "2011-10",
  recoveryMonths: 14,
  msciWorldDrawdownBps: -1920,
  balanced6040DrawdownBps: -1040,
  proxyDrawdownsBps: {
    equity_global_eur: -1920,
    bond_eur_aggregate: -320,
    cash_money_market_eur: 40,
    mixed_balanced_eur: -1040,
    gold_eur: 1450,
    alternatives_illiquid: -1100,
  },
  description: "Crisis de deuda soberana europea en EUR.",
};

export const SAMPLE_ALL_EPISODES: readonly StressTestEpisodeDto[] = [
  SAMPLE_EPISODE_GFC,
  SAMPLE_EPISODE_2018,
  SAMPLE_EPISODE_COVID,
  SAMPLE_EPISODE_2022,
  SAMPLE_EPISODE_CUSTOM_2011,
];

export const SAMPLE_EPISODE_SUMMARIES: readonly StressTestEpisodeSummaryRowDto[] =
  [
    {
      episodeId: SAMPLE_EPISODE_GFC.id,
      name: SAMPLE_EPISODE_GFC.name,
      isSystem: true,
      peakMonth: SAMPLE_EPISODE_GFC.peakMonth,
      troughMonth: SAMPLE_EPISODE_GFC.troughMonth,
      recoveryMonths: SAMPLE_EPISODE_GFC.recoveryMonths,
      portfolioDrawdownBps: -2940,
      portfolioImpactCents: -3_844_638,
      msciWorldDrawdownBps: -4850,
      balanced6040DrawdownBps: -2720,
      deltaVsMsciWorldBps: 1910,
      deltaVsBalanced6040Bps: -220,
    },
    {
      episodeId: SAMPLE_EPISODE_2018.id,
      name: SAMPLE_EPISODE_2018.name,
      isSystem: true,
      peakMonth: SAMPLE_EPISODE_2018.peakMonth,
      troughMonth: SAMPLE_EPISODE_2018.troughMonth,
      recoveryMonths: SAMPLE_EPISODE_2018.recoveryMonths,
      portfolioDrawdownBps: -760,
      portfolioImpactCents: -993_852,
      msciWorldDrawdownBps: -1210,
      balanced6040DrawdownBps: -680,
      deltaVsMsciWorldBps: 450,
      deltaVsBalanced6040Bps: -80,
    },
    {
      episodeId: SAMPLE_EPISODE_COVID.id,
      name: SAMPLE_EPISODE_COVID.name,
      isSystem: true,
      peakMonth: SAMPLE_EPISODE_COVID.peakMonth,
      troughMonth: SAMPLE_EPISODE_COVID.troughMonth,
      recoveryMonths: SAMPLE_EPISODE_COVID.recoveryMonths,
      portfolioDrawdownBps: -1140,
      portfolioImpactCents: -1_490_778,
      msciWorldDrawdownBps: -2010,
      balanced6040DrawdownBps: -1190,
      deltaVsMsciWorldBps: 870,
      deltaVsBalanced6040Bps: 50,
    },
    {
      episodeId: SAMPLE_EPISODE_2022.id,
      name: SAMPLE_EPISODE_2022.name,
      isSystem: true,
      peakMonth: SAMPLE_EPISODE_2022.peakMonth,
      troughMonth: SAMPLE_EPISODE_2022.troughMonth,
      recoveryMonths: SAMPLE_EPISODE_2022.recoveryMonths,
      portfolioDrawdownBps: -1289,
      portfolioImpactCents: -1_685_432,
      msciWorldDrawdownBps: -1670,
      balanced6040DrawdownBps: -1560,
      deltaVsMsciWorldBps: 381,
      deltaVsBalanced6040Bps: 271,
    },
    {
      episodeId: SAMPLE_EPISODE_CUSTOM_2011.id,
      name: SAMPLE_EPISODE_CUSTOM_2011.name,
      isSystem: false,
      peakMonth: SAMPLE_EPISODE_CUSTOM_2011.peakMonth,
      troughMonth: SAMPLE_EPISODE_CUSTOM_2011.troughMonth,
      recoveryMonths: SAMPLE_EPISODE_CUSTOM_2011.recoveryMonths,
      portfolioDrawdownBps: -1180,
      portfolioImpactCents: -1_543_086,
      msciWorldDrawdownBps: -1920,
      balanced6040DrawdownBps: -1040,
      deltaVsMsciWorldBps: 740,
      deltaVsBalanced6040Bps: -140,
    },
  ];
