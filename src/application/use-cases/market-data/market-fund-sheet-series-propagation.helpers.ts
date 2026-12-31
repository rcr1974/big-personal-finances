import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type { MarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import type { MarketFundSheet } from "@/domain/entities/MarketFundSheet";
import {
  updateWatchlistInstrument,
  type WatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";
import { createWatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import type {
  InstrumentMonthlyReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";

export async function syncInstrumentMonthlySeries(params: {
  readonly mode: "replace_yahoo" | "hydrate_if_missing";
  readonly repo:
    | Pick<
        InstrumentMonthlyReturnRepository,
        "findByInstrument" | "deleteByInstrumentAndYearMonths" | "insertMany"
      >
    | Pick<
        WatchlistMonthlyReturnRepository,
        "findByInstrument" | "deleteByInstrumentAndYearMonths" | "insertMany"
      >;
  readonly isWatchlist: boolean;
  readonly userId: string;
  readonly instrumentId: string;
  readonly monthlyQuotes: readonly MarketFundMonthlyQuote[];
  readonly nowIso: string;
}): Promise<boolean> {
  const existingRows = await params.repo.findByInstrument(
    params.userId,
    params.instrumentId,
  );
  const existingYahooMonths = existingRows
    .filter((row) => row.source === "yahoo_finance")
    .map((row) => row.yearMonth);

  if (params.mode === "hydrate_if_missing" && existingYahooMonths.length > 0) {
    return false;
  }

  const protectedMonths = new Set(
    existingRows
      .filter((row) => row.source !== "yahoo_finance")
      .map((row) => row.yearMonth),
  );

  if (params.mode === "replace_yahoo" && existingYahooMonths.length > 0) {
    await params.repo.deleteByInstrumentAndYearMonths(
      params.userId,
      params.instrumentId,
      existingYahooMonths,
    );
  }

  const factory = params.isWatchlist
    ? createWatchlistMonthlyReturn
    : createInstrumentMonthlyReturn;

  const toInsert = params.monthlyQuotes
    .filter((quote) => !protectedMonths.has(quote.yearMonth))
    .map((quote) =>
      factory({
        id: crypto.randomUUID(),
        userId: params.userId,
        instrumentId: params.instrumentId,
        yearMonth: quote.yearMonth,
        closePrice: quote.closePrice,
        returnBps: quote.returnBps,
        source: "yahoo_finance",
        updatedAt: params.nowIso,
      }),
    );

  if (toInsert.length > 0) {
    await params.repo.insertMany(params.userId, toInsert);
  }

  return (
    (params.mode === "replace_yahoo" && existingYahooMonths.length > 0) ||
    toInsert.length > 0
  );
}

type WatchlistProfilePatch = Parameters<typeof updateWatchlistInstrument>[1];

function buildWatchlistNullProfilePatch(
  inst: WatchlistInstrument,
  sheet: MarketFundSheet,
): WatchlistProfilePatch | null {
  const patch: {
    assetManager?: string | null;
    category?: string | null;
    terBps?: number | null;
    aumMillions?: number | null;
    aumCurrency?: string | null;
    dividendYieldBps?: number | null;
    description?: string | null;
  } = {};

  if (inst.assetManager === null && sheet.assetManager !== null) {
    patch.assetManager = sheet.assetManager;
  }
  if (inst.category === null && sheet.category !== null) {
    patch.category = sheet.category;
  }
  if (inst.terBps === null && sheet.terBps !== null) {
    patch.terBps = sheet.terBps;
  }
  if (inst.aumMillions === null && sheet.aumMillions !== null) {
    patch.aumMillions = sheet.aumMillions;
    patch.aumCurrency = inst.aumCurrency ?? sheet.aumCurrency ?? sheet.currency;
  }
  if (inst.dividendYieldBps === null && sheet.dividendYieldBps !== null) {
    patch.dividendYieldBps = sheet.dividendYieldBps;
  }
  if (inst.description === null && sheet.description !== null) {
    patch.description = sheet.description;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

export async function propagateWatchlistNullProfileFields(params: {
  readonly watchlistRepo: Pick<WatchlistInstrumentRepository, "update">;
  readonly userId: string;
  readonly watchlistInstruments: readonly WatchlistInstrument[];
  readonly sheet: MarketFundSheet;
  readonly updatedWatchlistIds: Set<string>;
  readonly nowIso: string;
}): Promise<void> {
  for (const inst of params.watchlistInstruments) {
    const patch = buildWatchlistNullProfilePatch(inst, params.sheet);
    if (patch === null) {
      continue;
    }
    const updated = updateWatchlistInstrument(inst, patch, params.nowIso);
    await params.watchlistRepo.update(params.userId, updated);
    params.updatedWatchlistIds.add(inst.id);
  }
}
