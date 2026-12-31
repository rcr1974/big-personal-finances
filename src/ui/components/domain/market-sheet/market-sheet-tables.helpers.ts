import type {
  MarketFundBondMetrics,
  MarketFundBondRatings,
  MarketFundEquityMetrics,
  MarketFundPerformanceOverview,
  MarketFundRiskStat,
  MarketFundSheetDto,
  MarketFundTrailingReturns,
} from "@/shared/contracts/market-fund-sheet.contract";
import {
  formatAumMillions,
  formatBpsToPercent,
  formatHundredthsRatio,
} from "@/shared/formatters";
import {
  formatIsoDateShortEs,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import { formatSignedHundredths } from "@/ui/components/domain/market-sheet/market-sheet-formatters";

export interface FundProfileItem {
  readonly label: string;
  readonly value: string;
}

export function buildFundProfileItems(
  sheet: MarketFundSheetDto,
): readonly FundProfileItem[] {
  const managerValue =
    sheet.managerName !== null
      ? sheet.managerStartDate !== null
        ? `${sheet.managerName} (desde ${formatIsoDateShortEs(sheet.managerStartDate)})`
        : sheet.managerName
      : null;

  return [
    { label: "Gestora", value: sheet.assetManager },
    { label: "Categoría", value: sheet.category },
    {
      label: "Lanzamiento",
      value:
        sheet.fundInceptionDate !== null
          ? formatIsoDateShortEs(sheet.fundInceptionDate)
          : null,
    },
    { label: "Tipo legal", value: sheet.legalType },
    { label: "Gestor", value: managerValue },
  ].filter((item): item is FundProfileItem => item.value !== null);
}

export interface PerformanceOverviewTile {
  readonly label: string;
  readonly value: string;
  readonly tone: string;
}

export function buildPerformanceOverviewTiles(
  overview: MarketFundPerformanceOverview,
): readonly PerformanceOverviewTile[] {
  return [
    {
      label: "Años positivos / negativos",
      value:
        overview.numYearsUp !== null || overview.numYearsDown !== null
          ? `${overview.numYearsUp ?? 0} / ${overview.numYearsDown ?? 0}`
          : "N/D",
      tone: "text-ink-primary",
    },
    {
      label: "Mejor año natural",
      value: formatBpsToPercent(overview.bestOneYrBps, { showSign: true }),
      tone: getReturnToneClass(overview.bestOneYrBps),
    },
    {
      label: "Peor año natural",
      value: formatBpsToPercent(overview.worstOneYrBps, { showSign: true }),
      tone: getReturnToneClass(overview.worstOneYrBps),
    },
    {
      label: "Mejor / Peor 3 años",
      value: `${formatBpsToPercent(overview.bestThreeYrBps, { showSign: true })} · ${formatBpsToPercent(overview.worstThreeYrBps, { showSign: true })}`,
      tone: "text-ink-primary",
    },
  ];
}

export interface TrailingReturnRowDescriptor {
  readonly key: string;
  readonly label: string;
  readonly fundBps: number | null;
  readonly categoryBps: number | null;
  readonly rank: number | null;
}

export function buildTrailingReturnRows(
  trailing: MarketFundTrailingReturns,
): readonly TrailingReturnRowDescriptor[] {
  const rows: TrailingReturnRowDescriptor[] = [
    { key: "ytd", label: "YTD", fundBps: trailing.fund.ytdBps, categoryBps: trailing.category.ytdBps, rank: trailing.rankInCategory.ytd },
    { key: "1m", label: "1 mes", fundBps: trailing.fund.oneMonthBps, categoryBps: trailing.category.oneMonthBps, rank: trailing.rankInCategory.oneMonth },
    { key: "3m", label: "3 meses", fundBps: trailing.fund.threeMonthBps, categoryBps: trailing.category.threeMonthBps, rank: trailing.rankInCategory.threeMonth },
    { key: "1y", label: "1 año", fundBps: trailing.fund.oneYearBps, categoryBps: trailing.category.oneYearBps, rank: trailing.rankInCategory.oneYear },
    { key: "3y", label: "3 años (anual.)", fundBps: trailing.fund.threeYearBps, categoryBps: trailing.category.threeYearBps, rank: trailing.rankInCategory.threeYear },
    { key: "5y", label: "5 años (anual.)", fundBps: trailing.fund.fiveYearBps, categoryBps: trailing.category.fiveYearBps, rank: trailing.rankInCategory.fiveYear },
    { key: "10y", label: "10 años (anual.)", fundBps: trailing.fund.tenYearBps, categoryBps: trailing.category.tenYearBps, rank: trailing.rankInCategory.tenYear },
    { key: "bull", label: "Último alcista", fundBps: trailing.fund.lastBullMktBps, categoryBps: trailing.category.lastBullMktBps, rank: null },
    { key: "bear", label: "Último bajista", fundBps: trailing.fund.lastBearMktBps, categoryBps: trailing.category.lastBearMktBps, rank: null },
  ];
  return rows.filter(
    (row) => row.fundBps !== null || row.categoryBps !== null || row.rank !== null,
  );
}

export interface RiskStatRowDescriptor {
  readonly label: string;
  readonly fund: string;
  readonly category: string;
}

export function buildRiskStatRows(
  stat: MarketFundRiskStat,
): readonly RiskStatRowDescriptor[] {
  return [
    { label: "Alpha", fund: formatBpsToPercent(stat.alphaBps, { showSign: true }), category: formatBpsToPercent(stat.categoryAlphaBps, { showSign: true }) },
    { label: "Beta", fund: formatSignedHundredths(stat.betaHundredths), category: formatSignedHundredths(stat.categoryBetaHundredths) },
    { label: "R² (ajuste)", fund: formatBpsToPercent(stat.rSquaredBps), category: formatBpsToPercent(stat.categoryRSquaredBps) },
    { label: "Volatilidad (Desv. est.)", fund: formatBpsToPercent(stat.stdDevBps), category: formatBpsToPercent(stat.categoryStdDevBps) },
    { label: "Ratio de Sharpe", fund: formatSignedHundredths(stat.sharpeHundredths), category: formatSignedHundredths(stat.categorySharpeHundredths) },
    { label: "Ratio de Treynor", fund: formatSignedHundredths(stat.treynorHundredths), category: formatSignedHundredths(stat.categoryTreynorHundredths) },
    { label: "Rentabilidad media anual", fund: formatBpsToPercent(stat.meanAnnualReturnBps, { showSign: true }), category: formatBpsToPercent(stat.categoryMeanAnnualReturnBps, { showSign: true }) },
  ];
}

export interface EquityMetricRowDescriptor {
  readonly key: string;
  readonly label: string;
  readonly fundValue: string;
  readonly categoryValue: string;
}

export function buildEquityMetricRows(
  metrics: MarketFundEquityMetrics,
  currency: string | null,
): readonly EquityMetricRowDescriptor[] {
  return [
    {
      key: "medianCap",
      label: "Capitalización mediana",
      hasValue: metrics.medianMarketCapMillions !== null || metrics.categoryMedianMarketCapMillions !== null,
      fundValue: formatAumMillions(metrics.medianMarketCapMillions, currency),
      categoryValue: formatAumMillions(metrics.categoryMedianMarketCapMillions, currency),
    },
    {
      key: "pe",
      label: "P/E (PER)",
      hasValue: metrics.peHundredths !== null || metrics.categoryPeHundredths !== null,
      fundValue: formatHundredthsRatio(metrics.peHundredths),
      categoryValue: formatHundredthsRatio(metrics.categoryPeHundredths),
    },
    {
      key: "pb",
      label: "P/B (Valor contable)",
      hasValue: metrics.pbHundredths !== null || metrics.categoryPbHundredths !== null,
      fundValue: formatHundredthsRatio(metrics.pbHundredths),
      categoryValue: formatHundredthsRatio(metrics.categoryPbHundredths),
    },
    {
      key: "ps",
      label: "P/S (Ventas)",
      hasValue: metrics.psHundredths !== null || metrics.categoryPsHundredths !== null,
      fundValue: formatHundredthsRatio(metrics.psHundredths),
      categoryValue: formatHundredthsRatio(metrics.categoryPsHundredths),
    },
    {
      key: "pcf",
      label: "P/CF (Flujo de caja)",
      hasValue: metrics.pcfHundredths !== null || metrics.categoryPcfHundredths !== null,
      fundValue: formatHundredthsRatio(metrics.pcfHundredths),
      categoryValue: formatHundredthsRatio(metrics.categoryPcfHundredths),
    },
    {
      key: "earningsGrowth3y",
      label: "Crecimiento beneficios 3A",
      hasValue: metrics.earningsGrowth3yBps !== null || metrics.categoryEarningsGrowth3yBps !== null,
      fundValue: formatBpsToPercent(metrics.earningsGrowth3yBps, { showSign: true }),
      categoryValue: formatBpsToPercent(metrics.categoryEarningsGrowth3yBps, { showSign: true }),
    },
  ].filter((item) => item.hasValue);
}

export interface BondRatingBarDescriptor {
  readonly key: keyof MarketFundBondRatings;
  readonly label: string;
  readonly bps: number;
  readonly barClassName: string;
}

const BOND_RATING_CONFIG: readonly {
  readonly key: keyof MarketFundBondRatings;
  readonly label: string;
  readonly barClassName: string;
}[] = [
  { key: "usGovernmentBps", label: "Gob. EE. UU.", barClassName: "bg-brand" },
  { key: "aaaBps", label: "AAA", barClassName: "bg-brand" },
  { key: "aaBps", label: "AA", barClassName: "bg-action" },
  { key: "aBps", label: "A", barClassName: "bg-positive" },
  { key: "bbbBps", label: "BBB", barClassName: "bg-positive/70" },
  { key: "bbBps", label: "BB", barClassName: "bg-warning" },
  { key: "bBps", label: "B", barClassName: "bg-warning/80" },
  { key: "belowBBps", label: "<B", barClassName: "bg-negative" },
  { key: "otherBps", label: "Sin calificar / Otros", barClassName: "bg-border-strong" },
];

export function buildBondRatingBars(
  ratings: MarketFundBondRatings,
): readonly BondRatingBarDescriptor[] {
  const result: BondRatingBarDescriptor[] = [];
  for (const item of BOND_RATING_CONFIG) {
    const bps = ratings[item.key];
    if (bps !== null && bps > 0) {
      result.push({ key: item.key, label: item.label, bps, barClassName: item.barClassName });
    }
  }
  return result;
}

export function hasAnyBondMetrics(
  metrics: MarketFundBondMetrics | null,
): boolean {
  if (metrics === null) {
    return false;
  }
  return (
    buildBondRatingBars(metrics.ratings).length > 0 ||
    metrics.effectiveDurationHundredths !== null ||
    metrics.effectiveMaturityHundredths !== null ||
    metrics.creditQuality !== null
  );
}
