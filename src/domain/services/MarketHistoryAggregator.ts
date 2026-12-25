import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDailySeries } from "@/domain/ports/MarketDataProvider";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  YahooRangePreviewRowDto,
  YahooSymbolMetaDto,
} from "@/shared/contracts/market-data.contract";
import {
  buildAnnualPreviewRow,
  buildMonthlyPreviewRow,
  indexLastQuoteByMonth,
  indexLastQuoteByYear,
  summarizeRangePreview,
  type ExistingAnnualRecord,
  type ExistingMonthlyRecord,
} from "./market-history/market-history-row-builders";
import {
  buildSymbolMetaDto,
  collectValidQuotesInWindow,
  resolveAnnualRangeWindow,
  resolveMonthlyRangeWindow,
  resolveSingleMonthWindow,
  type MarketDateWindow,
} from "./market-history/market-history-windows";

export type { ExistingAnnualRecord, ExistingMonthlyRecord, MarketDateWindow };

export interface MonthlyRangePreviewParams {
  readonly series: MarketDailySeries;
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly clock: Clock;
  readonly existingMonthlyByPeriod: ReadonlyMap<string, ExistingMonthlyRecord>;
}

export interface AnnualRangePreviewParams {
  readonly series: MarketDailySeries;
  readonly fromYear: number;
  readonly toYear: number;
  readonly clock: Clock;
  readonly existingAnnualByYear: ReadonlyMap<number, ExistingAnnualRecord>;
}

export interface SingleMonthPreviewParams {
  readonly series: MarketDailySeries;
  readonly yearMonth: string;
  readonly clock: Clock;
  readonly existingMonthlyByPeriod: ReadonlyMap<string, ExistingMonthlyRecord>;
}

export interface MarketRangePreviewResult {
  readonly meta: YahooSymbolMetaDto;
  readonly warnings: string[];
  readonly totalCount: number;
  readonly newCount: number;
  readonly conflictCount: number;
  readonly partialCount: number;
  readonly rows: YahooRangePreviewRowDto[];
}

export interface SingleMonthPreviewResult {
  readonly meta: YahooSymbolMetaDto;
  readonly isPartialPeriod: boolean;
  readonly row: YahooRangePreviewRowDto;
}

function buildMonthlyRangePreview(
  params: MonthlyRangePreviewParams,
): MarketRangePreviewResult {
  const window = resolveMonthlyRangeWindow(
    params.fromMonth,
    params.toMonth,
    params.clock,
  );
  const fromYm = YearMonth.parse(params.fromMonth);
  const toYm = YearMonth.parse(params.toMonth);
  const currentYm = params.clock.currentYearMonth();
  const meta = buildSymbolMetaDto(params.series.meta);

  const validQuotes = collectValidQuotesInWindow(params.series.quotes, window);
  const lastQuoteByMonth = indexLastQuoteByMonth(validQuotes);

  const rows = fromYm.rangeTo(toYm).map((ym) =>
    buildMonthlyPreviewRow({
      ym,
      isPartialPeriod: ym.equals(currentYm),
      lastQuoteByMonth,
      existingMonthlyByPeriod: params.existingMonthlyByPeriod,
      isNonEurCurrency: meta.isNonEurCurrency,
    }),
  );

  return summarizeRangePreview(meta, rows, "monthly");
}

function buildAnnualRangePreview(
  params: AnnualRangePreviewParams,
): MarketRangePreviewResult {
  const window = resolveAnnualRangeWindow(
    params.fromYear,
    params.toYear,
    params.clock,
  );
  const currentYear = params.clock.currentYearMonth().year;
  const meta = buildSymbolMetaDto(params.series.meta);

  const validQuotes = collectValidQuotesInWindow(params.series.quotes, window);
  const lastQuoteByYear = indexLastQuoteByYear(validQuotes);

  const rows: YahooRangePreviewRowDto[] = [];
  for (let year = params.fromYear; year <= params.toYear; year += 1) {
    rows.push(
      buildAnnualPreviewRow({
        year,
        isPartialPeriod: year === currentYear,
        lastQuoteByYear,
        existingAnnualByYear: params.existingAnnualByYear,
        isNonEurCurrency: meta.isNonEurCurrency,
      }),
    );
  }

  return summarizeRangePreview(meta, rows, "annual");
}

function buildSingleMonthPreview(
  params: SingleMonthPreviewParams,
): SingleMonthPreviewResult {
  const preview = buildMonthlyRangePreview({
    series: params.series,
    fromMonth: params.yearMonth,
    toMonth: params.yearMonth,
    clock: params.clock,
    existingMonthlyByPeriod: params.existingMonthlyByPeriod,
  });

  const row = preview.rows[0];
  if (row === undefined) {
    throw new ValidationError(
      "No se pudo construir la fila del mes solicitado.",
      { yearMonth: params.yearMonth },
    );
  }

  return {
    meta: preview.meta,
    isPartialPeriod: row.isPartialPeriod,
    row,
  };
}

export const MarketHistoryAggregator = {
  resolveMonthlyRangeWindow,
  resolveAnnualRangeWindow,
  resolveSingleMonthWindow,
  buildSymbolMetaDto,
  buildMonthlyRangePreview,
  buildAnnualRangePreview,
  buildSingleMonthPreview,
} as const;
