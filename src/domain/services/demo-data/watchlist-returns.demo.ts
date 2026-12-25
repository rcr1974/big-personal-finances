import {
  createWatchlistAnnualReturn,
  type WatchlistAnnualReturn,
} from "@/domain/entities/WatchlistAnnualReturn";
import {
  createWatchlistMonthlyReturn,
  type WatchlistMonthlyReturn,
} from "@/domain/entities/WatchlistMonthlyReturn";
import type { DemoBuildContext } from "./deterministic-ids";
import { LINKED_FUND_ANNUAL_SPECS } from "./instruments.demo";

export interface WatchlistReturnTargetIds {
  readonly sp500IndexId: string;
  readonly vanguardGlobalId: string;
  readonly vanguardSp500EtfId: string;
  readonly fundsmithQualityId: string;
}

const WL_SP500_ANNUAL_SPECS = [
  { year: 2019, returnBps: 3325 },
  { year: 2020, returnBps: 815 },
  { year: 2021, returnBps: 3820 },
  { year: 2022, returnBps: -1305 },
  { year: 2023, returnBps: 2170 },
  { year: 2024, returnBps: 3310 },
  { year: 2025, returnBps: 745 },
] as const;

const WL_VANGUARD_SP500_PRIOR_SPECS = [
  { year: 2021, returnBps: 3805 },
  { year: 2022, returnBps: -1312 },
  { year: 2023, returnBps: 2158 },
] as const;

const WL_FUNDSMITH_ANNUAL_SPECS = [
  { year: 2019, returnBps: 3250 },
  { year: 2020, returnBps: 1085 },
  { year: 2021, returnBps: 2890 },
  { year: 2022, returnBps: -1755 },
  { year: 2023, returnBps: 1410 },
  { year: 2024, returnBps: 1585 },
  { year: 2025, returnBps: 420 },
] as const;

const WL_SP500_MONTHLY_SPECS: readonly {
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

function mapWatchlistAnnualReturns(
  ctx: DemoBuildContext,
  instrumentId: string,
  keyPrefix: string,
  specs: readonly { readonly year: number; readonly returnBps: number }[],
): readonly WatchlistAnnualReturn[] {
  return specs.map((entry) =>
    createWatchlistAnnualReturn({
      id: ctx.id(`${keyPrefix}:${entry.year}`),
      userId: ctx.userId,
      instrumentId,
      year: entry.year,
      returnBps: entry.returnBps,
      source: "manual",
      updatedAt: ctx.nowIso,
    }),
  );
}

export function buildDemoWatchlistAnnualReturns(
  ctx: DemoBuildContext,
  targets: WatchlistReturnTargetIds,
  benchmarkAnnualReturns: readonly WatchlistAnnualReturn[],
): readonly WatchlistAnnualReturn[] {
  return [
    ...benchmarkAnnualReturns,
    ...mapWatchlistAnnualReturns(
      ctx,
      targets.sp500IndexId,
      "watchlist:annual:sp500_eur",
      WL_SP500_ANNUAL_SPECS,
    ),
    ...mapWatchlistAnnualReturns(
      ctx,
      targets.vanguardGlobalId,
      "watchlist:annual:vanguard_global",
      LINKED_FUND_ANNUAL_SPECS,
    ),
    ...mapWatchlistAnnualReturns(
      ctx,
      targets.vanguardSp500EtfId,
      "watchlist:annual:vanguard_sp500_etf",
      WL_VANGUARD_SP500_PRIOR_SPECS,
    ),
    ...mapWatchlistAnnualReturns(
      ctx,
      targets.fundsmithQualityId,
      "watchlist:annual:fundsmith_equity",
      WL_FUNDSMITH_ANNUAL_SPECS,
    ),
  ];
}

export function buildDemoWatchlistMonthlyReturns(
  ctx: DemoBuildContext,
  vanguardSp500EtfId: string,
): readonly WatchlistMonthlyReturn[] {
  return WL_SP500_MONTHLY_SPECS.map((entry) =>
    createWatchlistMonthlyReturn({
      id: ctx.id(`watchlist:monthly:vanguard_sp500_etf:${entry.yearMonth}`),
      userId: ctx.userId,
      instrumentId: vanguardSp500EtfId,
      yearMonth: entry.yearMonth,
      closePrice: entry.closePrice,
      returnBps: entry.returnBps,
      source: "csv",
      updatedAt: ctx.nowIso,
    }),
  );
}
