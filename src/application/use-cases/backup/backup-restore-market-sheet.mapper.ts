import {
  createMarketFundMonthlyQuote,
  type MarketFundMonthlyQuote,
} from "@/domain/entities/MarketFundMonthlyQuote";
import {
  createMarketFundSheet,
  type MarketFundSheet,
} from "@/domain/entities/MarketFundSheet";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

export interface RestoredMarketFundSheetEntities {
  readonly marketFundSheets: MarketFundSheet[];
  readonly marketFundMonthlyQuotes: MarketFundMonthlyQuote[];
}

export function mapMarketFundSheetBackupEntities(
  backup: BackupFileDto,
  userId: string,
): RestoredMarketFundSheetEntities {
  if (backup.schemaVersion !== 11) {
    return {
      marketFundSheets: [],
      marketFundMonthlyQuotes: [],
    };
  }

  const marketFundSheets: MarketFundSheet[] = backup.data.marketFundSheets.map(
    (item) =>
      createMarketFundSheet({
        ...item,
        userId,
      }),
  );

  const marketFundMonthlyQuotes: MarketFundMonthlyQuote[] =
    backup.data.marketFundMonthlyQuotes.map((item) =>
      createMarketFundMonthlyQuote({
        ...item,
        userId,
      }),
    );

  return {
    marketFundSheets,
    marketFundMonthlyQuotes,
  };
}
