import type {
  MarketDataGranularity,
  MarketDataScope,
  ReturnSource,
} from "@/shared/contracts/enums.contract";
import {
  type ApplyYahooRangeInput,
  type PreviewYahooRangeInput,
  type PreviewYahooRangeResponseDto,
  type YahooMonthlyBatchPreviewRowDto,
  type YahooRangePreviewRowDto,
  YahooTickerSchema,
} from "@/shared/contracts/market-data.contract";
import { formatBpsToPercent, formatDecimalPrice } from "@/shared/formatters";
import { getReturnSourceLabel } from "@/ui/components/domain/historical/historical-utils";

export type YahooMarketDataTab = "range" | "monthly_batch";
export type BatchScopeFilter = "all" | MarketDataScope;

export interface CatalogEntry {
  readonly key: string;
  readonly scope: MarketDataScope;
  readonly id: string;
  readonly name: string;
  readonly isin: string | null;
  readonly yahooTicker: string | null;
  readonly isBenchmark: boolean;
}

export interface RangeFieldErrors {
  readonly yahooTicker?: string | undefined;
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly general?: string | undefined;
}

export const STICKY_TABLE_HEADER_CLASS =
  "bg-surface-subtle [&_th]:sticky [&_th]:top-0 [&_th]:z-20 [&_th]:bg-surface-subtle [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]";

export const COMPACT_MODAL_TABLE_CLASS = "[&_th]:px-3.5 [&_td]:px-3.5";

export function removeFromSet(
  prev: ReadonlySet<string>,
  key: string,
): ReadonlySet<string> {
  if (!prev.has(key)) {
    return prev;
  }
  const next = new Set(prev);
  next.delete(key);
  return next;
}

export function removeFromMap<T>(
  prev: ReadonlyMap<string, T>,
  key: string,
): ReadonlyMap<string, T> {
  if (!prev.has(key)) {
    return prev;
  }
  const next = new Map(prev);
  next.delete(key);
  return next;
}

export function resolveCatalogErrorMessage(params: {
  readonly analysisIsError: boolean;
  readonly analysisError: unknown;
  readonly watchlistIsError: boolean;
  readonly watchlistError: unknown;
}): string | null {
  if (!params.analysisIsError && !params.watchlistIsError) {
    return null;
  }
  if (params.analysisError instanceof Error) {
    return params.analysisError.message;
  }
  if (params.watchlistError instanceof Error) {
    return params.watchlistError.message;
  }
  return "No se pudo cargar el catálogo de instrumentos.";
}

export function filterBatchEntriesByScope(params: {
  readonly scopeFilter: BatchScopeFilter;
  readonly analysisEntries: readonly CatalogEntry[];
  readonly watchlistEntries: readonly CatalogEntry[];
  readonly allCatalogEntries: readonly CatalogEntry[];
}): readonly CatalogEntry[] {
  if (params.scopeFilter === "analysis") {
    return params.analysisEntries;
  }
  if (params.scopeFilter === "watchlist") {
    return params.watchlistEntries;
  }
  return params.allCatalogEntries;
}

export function countNonEurBatchRows(
  entries: readonly CatalogEntry[],
  rowsByKey: ReadonlyMap<string, YahooMonthlyBatchPreviewRowDto>,
): number {
  let count = 0;
  for (const entry of entries) {
    if (rowsByKey.get(entry.key)?.isNonEurCurrency === true) {
      count += 1;
    }
  }
  return count;
}

export function getCurrentYearMonthLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function shiftYearMonthLocal(
  yearMonth: string,
  deltaMonths: number,
): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(yearMonth);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    return yearMonth;
  }
  const year = Number.parseInt(match[1], 10);
  const monthIndex = Number.parseInt(match[2], 10) - 1;
  const totalMonths = year * 12 + monthIndex + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth + 1).padStart(2, "0")}`;
}

export function resolveDefaultInstrument(
  entries: readonly CatalogEntry[],
  preferredId: string | null | undefined,
): CatalogEntry | null {
  if (preferredId !== undefined && preferredId !== null) {
    const exact = entries.find((entry) => entry.id === preferredId);
    if (exact !== undefined) {
      return exact;
    }
  }
  const firstNonBenchmark = entries.find((entry) => !entry.isBenchmark);
  return firstNonBenchmark ?? entries[0] ?? null;
}

export function formatExistingDbValue(params: {
  readonly hasConflict: boolean;
  readonly existingReturnBps: number | null;
  readonly existingClosePrice: string | null;
  readonly existingSource: ReturnSource | null;
}): string {
  if (!params.hasConflict) {
    return "Sin dato";
  }
  const sourceLabel = getReturnSourceLabel(params.existingSource);
  if (params.existingReturnBps !== null) {
    return `${formatBpsToPercent(params.existingReturnBps, { showSign: true })} · ${sourceLabel}`;
  }
  if (params.existingClosePrice !== null) {
    return `${formatDecimalPrice(params.existingClosePrice)} · ${sourceLabel}`;
  }
  return sourceLabel;
}

export function buildPreviewRangeInput(params: {
  readonly scope: MarketDataScope;
  readonly instrumentId: string;
  readonly yahooTicker: string;
  readonly granularity: MarketDataGranularity;
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly fromYear: string;
  readonly toYear: string;
}): PreviewYahooRangeInput {
  if (params.granularity === "monthly") {
    return {
      scope: params.scope,
      instrumentId: params.instrumentId,
      yahooTicker: params.yahooTicker,
      granularity: "monthly",
      fromMonth: params.fromMonth.trim(),
      toMonth: params.toMonth.trim(),
    };
  }
  const parsedFromYear = Number(params.fromYear.trim());
  const parsedToYear = Number(params.toYear.trim());
  return {
    scope: params.scope,
    instrumentId: params.instrumentId,
    yahooTicker: params.yahooTicker,
    granularity: "annual",
    fromYear: Number.isInteger(parsedFromYear) ? parsedFromYear : -1,
    toYear: Number.isInteger(parsedToYear) ? parsedToYear : -1,
  };
}

export function mapRangeValidationErrors(
  issues: readonly {
    readonly path: readonly PropertyKey[];
    readonly message: string;
  }[],
): RangeFieldErrors {
  const nextErrors: {
    yahooTicker?: string | undefined;
    from?: string | undefined;
    to?: string | undefined;
    general?: string | undefined;
  } = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (key === "yahooTicker" && nextErrors.yahooTicker === undefined) {
      nextErrors.yahooTicker = issue.message;
    } else if (
      (key === "fromMonth" || key === "fromYear") &&
      nextErrors.from === undefined
    ) {
      nextErrors.from = issue.message;
    } else if (
      (key === "toMonth" || key === "toYear") &&
      nextErrors.to === undefined
    ) {
      nextErrors.to = issue.message;
    } else if (nextErrors.general === undefined) {
      nextErrors.general = issue.message;
    }
  }
  return nextErrors;
}

export function buildApplyRangePayload(params: {
  readonly preview: PreviewYahooRangeResponseDto;
  readonly yahooTicker: string;
  readonly saveYahooTicker: boolean;
  readonly replaceAll: boolean;
  readonly selectedRows: readonly YahooRangePreviewRowDto[];
}): ApplyYahooRangeInput | null {
  if (params.preview.granularity === "monthly") {
    return {
      scope: params.preview.scope,
      instrumentId: params.preview.instrumentId,
      yahooTicker: params.yahooTicker,
      saveYahooTicker: params.saveYahooTicker,
      granularity: "monthly",
      replaceAll: params.replaceAll,
      entries: params.selectedRows.map((row) => ({
        yearMonth: row.period,
        closePrice: row.closePrice,
        returnBps: row.returnBps,
      })),
    };
  }
  const annualEntries = params.selectedRows
    .filter((row) => row.returnBps !== null)
    .map((row) => ({
      year: Number.parseInt(row.period, 10),
      returnBps: row.returnBps ?? 0,
    }));
  if (annualEntries.length === 0) {
    return null;
  }
  return {
    scope: params.preview.scope,
    instrumentId: params.preview.instrumentId,
    yahooTicker: params.yahooTicker,
    saveYahooTicker: params.saveYahooTicker,
    granularity: "annual",
    replaceAll: params.replaceAll,
    entries: annualEntries,
  };
}

export type BatchValidationResult =
  | {
      readonly ok: true;
      readonly validItems: Array<{
        scope: MarketDataScope;
        instrumentId: string;
        yahooTicker: string;
      }>;
    }
  | {
      readonly ok: false;
      readonly error: string;
      readonly invalidKeys: ReadonlySet<string>;
    };

export function validateMonthlyBatchInput(params: {
  readonly batchMonth: string;
  readonly currentYm: string;
  readonly visibleEntriesWithTicker: readonly CatalogEntry[];
  readonly batchTickersByKey: Readonly<Record<string, string>>;
}): BatchValidationResult {
  if (params.batchMonth > params.currentYm) {
    return {
      ok: false,
      error: "No se pueden consultar meses futuros posteriores al mes en curso.",
      invalidKeys: new Set(),
    };
  }
  if (params.visibleEntriesWithTicker.length === 0) {
    return {
      ok: false,
      error: "Añade al menos un ticker de Yahoo Finance para consultar este mes.",
      invalidKeys: new Set(),
    };
  }
  if (params.visibleEntriesWithTicker.length > 50) {
    return {
      ok: false,
      error:
        "Máximo 50 instrumentos por consulta en lote. Filtra por Análisis o Watchlist.",
      invalidKeys: new Set(),
    };
  }

  const invalidKeys = new Set<string>();
  const validItems: Array<{
    scope: MarketDataScope;
    instrumentId: string;
    yahooTicker: string;
  }> = [];

  for (const entry of params.visibleEntriesWithTicker) {
    const parsed = YahooTickerSchema.safeParse(
      params.batchTickersByKey[entry.key] ?? "",
    );
    if (!parsed.success) {
      invalidKeys.add(entry.key);
    } else {
      validItems.push({
        scope: entry.scope,
        instrumentId: entry.id,
        yahooTicker: parsed.data,
      });
    }
  }

  if (invalidKeys.size > 0) {
    return {
      ok: false,
      error:
        "Revisa el formato de los tickers marcados en rojo (ej. VWCE.DE o 0P00000RQC.F).",
      invalidKeys,
    };
  }

  return { ok: true, validItems };
}

export function buildBatchPreviewState(
  rows: readonly YahooMonthlyBatchPreviewRowDto[],
): {
  readonly rowsByKey: ReadonlyMap<string, YahooMonthlyBatchPreviewRowDto>;
  readonly selectedKeys: ReadonlySet<string>;
} {
  const rowsByKey = new Map<string, YahooMonthlyBatchPreviewRowDto>();
  const selectedKeys = new Set<string>();
  for (const row of rows) {
    const key = `${row.scope}::${row.instrumentId}`;
    rowsByKey.set(key, row);
    if (row.selectable && row.defaultSelected) {
      selectedKeys.add(key);
    }
  }
  return { rowsByKey, selectedKeys };
}
