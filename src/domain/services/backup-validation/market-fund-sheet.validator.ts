import { createMarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import { createMarketFundSheet } from "@/domain/entities/MarketFundSheet";
import { ValidationError } from "@/domain/errors/DomainError";
import type {
  BackupMarketFundMonthlyQuoteDto,
  BackupMarketFundSheetDto,
} from "@/shared/contracts/backup-v11.contract";
import { MAX_MARKET_FUND_MONTHLY_QUOTES } from "@/shared/contracts/market-fund-sheet.contract";
import { validateYahooTickerField } from "./field-validators";

export interface MarketFundSheetBackupSectionData {
  readonly marketFundSheets: readonly BackupMarketFundSheetDto[];
  readonly marketFundMonthlyQuotes: readonly BackupMarketFundMonthlyQuoteDto[];
}

function validateMarketFundSheetsList(
  errors: string[],
  sheets: readonly BackupMarketFundSheetDto[],
): Set<string> {
  const seenIds = new Set<string>();
  const validTickers = new Set<string>();

  for (const sheet of sheets) {
    const ctx = `Ficha de mercado "${sheet.id}"`;
    if (seenIds.has(sheet.id)) {
      errors.push(`${ctx} duplicada.`);
    } else {
      seenIds.add(sheet.id);
    }

    validateYahooTickerField(
      errors,
      `${ctx} (yahooTicker)`,
      sheet.yahooTicker,
    );

    const normalizedTicker = sheet.yahooTicker.trim().toUpperCase();
    if (validTickers.has(normalizedTicker)) {
      errors.push(
        `Ficha de mercado duplicada para el ticker "${normalizedTicker}".`,
      );
    } else {
      validTickers.add(normalizedTicker);
    }

    try {
      createMarketFundSheet({
        ...sheet,
        userId: "backup-validation",
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        errors.push(`${ctx}: ${err.message}`);
      } else {
        throw err;
      }
    }
  }

  return validTickers;
}

function validateMarketFundMonthlyQuotesList(
  errors: string[],
  quotes: readonly BackupMarketFundMonthlyQuoteDto[],
  validSheetTickers: ReadonlySet<string>,
): void {
  const seenIds = new Set<string>();
  const seenCompositeKeys = new Set<string>();
  const countByTicker = new Map<string, number>();

  for (const quote of quotes) {
    const ctx = `Cotización mensual de mercado "${quote.id}"`;
    if (seenIds.has(quote.id)) {
      errors.push(`${ctx} duplicada.`);
    } else {
      seenIds.add(quote.id);
    }

    validateYahooTickerField(
      errors,
      `${ctx} (yahooTicker)`,
      quote.yahooTicker,
    );

    const normalizedTicker = quote.yahooTicker.trim().toUpperCase();
    if (!validSheetTickers.has(normalizedTicker)) {
      errors.push(
        `${ctx} referencia una ficha de mercado inexistente ("${normalizedTicker}").`,
      );
    }

    const compositeKey = `${normalizedTicker}::${quote.yearMonth}`;
    if (seenCompositeKeys.has(compositeKey)) {
      errors.push(
        `Cotización mensual de mercado duplicada para "${normalizedTicker}" en el mes "${quote.yearMonth}".`,
      );
    } else {
      seenCompositeKeys.add(compositeKey);
    }

    countByTicker.set(
      normalizedTicker,
      (countByTicker.get(normalizedTicker) ?? 0) + 1,
    );

    try {
      createMarketFundMonthlyQuote({
        ...quote,
        userId: "backup-validation",
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        errors.push(`${ctx}: ${err.message}`);
      } else {
        throw err;
      }
    }
  }

  for (const [ticker, count] of countByTicker) {
    if (count > MAX_MARKET_FUND_MONTHLY_QUOTES) {
      errors.push(
        `Cotizaciones mensuales de "${ticker}": supera el máximo permitido de ${MAX_MARKET_FUND_MONTHLY_QUOTES} meses (${String(count)}).`,
      );
    }
  }
}

export function validateMarketFundSheetSection(
  errors: string[],
  data: MarketFundSheetBackupSectionData,
): void {
  const validSheetTickers = validateMarketFundSheetsList(
    errors,
    data.marketFundSheets,
  );
  validateMarketFundMonthlyQuotesList(
    errors,
    data.marketFundMonthlyQuotes,
    validSheetTickers,
  );
}
