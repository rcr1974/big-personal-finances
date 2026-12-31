import { z } from "zod";
import {
  MarketFundMonthlyQuoteDtoSchema,
  MarketFundSheetDtoSchema,
} from "./market-fund-sheet.contract";

export const BACKUP_MARKET_FUND_SHEETS_MAX = 500;
export const BACKUP_MARKET_FUND_MONTHLY_QUOTES_MAX = 100_000;

export const BackupMarketFundSheetSchema = MarketFundSheetDtoSchema;
export type BackupMarketFundSheetDto = z.infer<
  typeof BackupMarketFundSheetSchema
>;

export const BackupMarketFundMonthlyQuoteSchema =
  MarketFundMonthlyQuoteDtoSchema;
export type BackupMarketFundMonthlyQuoteDto = z.infer<
  typeof BackupMarketFundMonthlyQuoteSchema
>;
