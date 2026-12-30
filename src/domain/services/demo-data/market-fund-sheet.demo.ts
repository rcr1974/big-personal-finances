import {
  createMarketFundMonthlyQuote,
  type MarketFundMonthlyQuote,
} from "@/domain/entities/MarketFundMonthlyQuote";
import {
  createMarketFundSheet,
  type MarketFundSheet,
} from "@/domain/entities/MarketFundSheet";
import { ReturnMath } from "@/domain/services/ReturnMath";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type { DemoBuildContext } from "./deterministic-ids";
import {
  BOND_DEMO_SHEET_FIELDS,
  EQUITY_DEMO_SHEET_FIELDS,
  PARTIAL_UCITS_DEMO_SHEET_FIELDS,
} from "./market-fund-sheet.demo-fixtures";

export interface DemoMarketFundSheetDataResult {
  readonly marketFundSheets: readonly MarketFundSheet[];
  readonly marketFundMonthlyQuotes: readonly MarketFundMonthlyQuote[];
}

const EQUITY_MONTHLY_PATTERN_BPS = [
  195, 115, -85, 205, 145, -55, 235, 105, -135, 185, 215, 120,
] as const;

const BOND_MONTHLY_PATTERN_BPS = [
  35, 25, -40, 45, 30, -25, 50, 20, -35, 40, 35, 30,
] as const;

const UCITS_MONTHLY_PATTERN_BPS = [
  185, 105, -80, 195, 135, -50, 225, 95, -125, 175, 205, 115,
] as const;

function centsToExactDecimal(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = Math.abs(cents % 100);
  if (frac === 0) {
    return String(whole);
  }
  const padded = String(frac).padStart(2, "0");
  return `${String(whole)}.${padded.endsWith("0") ? padded.slice(0, 1) : padded}`;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return isLeap ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function lastCalendarDayOfMonthIso(ym: YearMonth, maxDateIso: string): string {
  const ymStr = ym.toString();
  if (maxDateIso.startsWith(ymStr)) {
    return maxDateIso;
  }
  const day = String(daysInMonth(ym.year, ym.month)).padStart(2, "0");
  return `${ymStr}-${day}`;
}

function buildDemoMonthlySeries(params: {
  readonly ctx: DemoBuildContext;
  readonly yahooTicker: string;
  readonly monthsCount: number;
  readonly startPriceCents: number;
  readonly patternBps: readonly number[];
}): MarketFundMonthlyQuote[] {
  const { ctx, yahooTicker, monthsCount, startPriceCents, patternBps } = params;
  const maxDateIso = ctx.nowIso.slice(0, 10);

  const monthsDesc: YearMonth[] = [];
  let cursor = ctx.currentMonth;
  for (let i = 0; i < monthsCount; i += 1) {
    monthsDesc.push(cursor);
    cursor = cursor.previous();
  }
  const monthsAsc = monthsDesc.reverse();

  const result: MarketFundMonthlyQuote[] = [];
  let currentCents = startPriceCents;
  let prevPriceText: string | null = null;

  for (let i = 0; i < monthsAsc.length; i += 1) {
    const ym = monthsAsc[i];
    if (ym === undefined) {
      continue;
    }
    const bps = patternBps[i % patternBps.length] ?? 100;
    if (i > 0) {
      currentCents = Math.max(
        100,
        Math.round((currentCents * (10_000 + bps)) / 10_000),
      );
    }

    const closePrice = centsToExactDecimal(currentCents);
    const returnBps =
      prevPriceText !== null
        ? ReturnMath.deriveReturnBpsFromPrices(prevPriceText, closePrice)
        : null;
    prevPriceText = closePrice;

    result.push(
      createMarketFundMonthlyQuote({
        id: ctx.id(`market-sheet-quote:${yahooTicker}:${ym.toString()}`),
        userId: ctx.userId,
        yahooTicker,
        yearMonth: ym.toString(),
        lastTradingDate: lastCalendarDayOfMonthIso(ym, maxDateIso),
        closePrice,
        returnBps,
        isPartialMonth: ym.equals(ctx.currentMonth),
        updatedAt: ctx.nowIso,
      }),
    );
  }

  return result;
}

export function buildDemoMarketFundSheets(
  ctx: DemoBuildContext,
): DemoMarketFundSheetDataResult {
  const equityQuotes = buildDemoMonthlySeries({
    ctx,
    yahooTicker: "IWDA.AS",
    monthsCount: 60,
    startPriceCents: 6_850,
    patternBps: EQUITY_MONTHLY_PATTERN_BPS,
  });
  const bondQuotes = buildDemoMonthlySeries({
    ctx,
    yahooTicker: "0P0000BONO.F",
    monthsCount: 36,
    startPriceCents: 9_650,
    patternBps: BOND_MONTHLY_PATTERN_BPS,
  });
  const ucitsQuotes = buildDemoMonthlySeries({
    ctx,
    yahooTicker: "0P00000RQC.F",
    monthsCount: 36,
    startPriceCents: 3_420,
    patternBps: UCITS_MONTHLY_PATTERN_BPS,
  });

  const latestEq = equityQuotes[equityQuotes.length - 1];
  const latestBond = bondQuotes[bondQuotes.length - 1];
  const latestUcits = ucitsQuotes[ucitsQuotes.length - 1];
  const fallbackDate = ctx.nowIso.slice(0, 10);

  const marketFundSheets: MarketFundSheet[] = [
    createMarketFundSheet({
      ...EQUITY_DEMO_SHEET_FIELDS,
      id: ctx.id("market-sheet:IWDA.AS"),
      userId: ctx.userId,
      yahooTicker: "IWDA.AS",
      lastPriceText: latestEq?.closePrice ?? "102.8",
      lastPriceDate: latestEq?.lastTradingDate ?? fallbackDate,
      syncStatus: "ready",
      syncError: null,
      fetchedAt: ctx.nowIso,
      updatedAt: ctx.nowIso,
    }),
    createMarketFundSheet({
      ...BOND_DEMO_SHEET_FIELDS,
      id: ctx.id("market-sheet:0P0000BONO.F"),
      userId: ctx.userId,
      yahooTicker: "0P0000BONO.F",
      lastPriceText: latestBond?.closePrice ?? "101.2",
      lastPriceDate: latestBond?.lastTradingDate ?? fallbackDate,
      syncStatus: "ready",
      syncError: null,
      fetchedAt: ctx.nowIso,
      updatedAt: ctx.nowIso,
    }),
    createMarketFundSheet({
      ...PARTIAL_UCITS_DEMO_SHEET_FIELDS,
      id: ctx.id("market-sheet:0P00000RQC.F"),
      userId: ctx.userId,
      yahooTicker: "0P00000RQC.F",
      lastPriceText: latestUcits?.closePrice ?? "48.62",
      lastPriceDate: latestUcits?.lastTradingDate ?? fallbackDate,
      syncStatus: "ready",
      syncError: null,
      fetchedAt: ctx.nowIso,
      updatedAt: ctx.nowIso,
    }),
  ];

  return {
    marketFundSheets,
    marketFundMonthlyQuotes: [...equityQuotes, ...bondQuotes, ...ucitsQuotes],
  };
}
