import { ValidationError } from "@/domain/errors/DomainError";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import {
  MARKET_SHEET_MAX_RETURN_BPS,
  MARKET_SHEET_MIN_RETURN_BPS,
} from "@/shared/contracts/market-fund-sheet.contract";

export interface MarketFundMonthlyQuote {
  readonly id: string;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly yearMonth: string;
  readonly lastTradingDate: string;
  readonly closePrice: string;
  readonly returnBps: number | null;
  readonly isPartialMonth: boolean;
  readonly updatedAt: string;
}

export interface CreateMarketFundMonthlyQuoteParams {
  readonly id: string;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly yearMonth: string;
  readonly lastTradingDate: string;
  readonly closePrice: string;
  readonly returnBps: number | null;
  readonly isPartialMonth: boolean;
  readonly updatedAt: string;
}

export function createMarketFundMonthlyQuote(
  params: CreateMarketFundMonthlyQuoteParams,
): MarketFundMonthlyQuote {
  const parsedTicker = YahooTickerSchema.safeParse(params.yahooTicker);
  if (!parsedTicker.success) {
    throw new ValidationError("Ticker de Yahoo Finance no válido.", {
      field: "yahooTicker",
    });
  }

  const parsedMonth = YearMonth.parse(params.yearMonth);
  const yearMonth = parsedMonth.toString();

  const parsedDate = IsoDateSchema.safeParse(params.lastTradingDate);
  if (!parsedDate.success) {
    throw new ValidationError(
      "lastTradingDate debe ser una fecha ISO YYYY-MM-DD válida.",
      { field: "lastTradingDate", value: params.lastTradingDate },
    );
  }
  if (!parsedDate.data.startsWith(yearMonth)) {
    throw new ValidationError(
      `lastTradingDate (${parsedDate.data}) debe pertenecer al mes ${yearMonth}.`,
      { field: "lastTradingDate", yearMonth },
    );
  }

  const parsedPrice = ClosePriceTextSchema.safeParse(params.closePrice);
  if (!parsedPrice.success) {
    throw new ValidationError(
      "closePrice debe ser un decimal positivo exacto con máximo 6 decimales.",
      { field: "closePrice", value: params.closePrice },
    );
  }

  let returnBps: number | null = null;
  if (params.returnBps !== null) {
    if (
      !Number.isSafeInteger(params.returnBps) ||
      params.returnBps < MARKET_SHEET_MIN_RETURN_BPS ||
      params.returnBps > MARKET_SHEET_MAX_RETURN_BPS
    ) {
      throw new ValidationError(
        `returnBps debe ser un entero entre ${MARKET_SHEET_MIN_RETURN_BPS} y ${MARKET_SHEET_MAX_RETURN_BPS}.`,
        { field: "returnBps", value: params.returnBps },
      );
    }
    returnBps = Object.is(params.returnBps, -0) ? 0 : params.returnBps;
  }

  return {
    id: params.id,
    userId: params.userId,
    yahooTicker: parsedTicker.data,
    yearMonth,
    lastTradingDate: parsedDate.data,
    closePrice: parsedPrice.data,
    returnBps,
    isPartialMonth: Boolean(params.isPartialMonth),
    updatedAt: params.updatedAt,
  };
}
