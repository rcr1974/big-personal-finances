import { ValidationError } from "@/domain/errors/DomainError";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";
import {
  DividendEventSchema,
  SplitEventSchema,
  type DividendEvent,
  type SplitEvent,
} from "@/shared/contracts/dividends.contract";
import {
  MarketDataScopeSchema,
  type MarketDataScope,
} from "@/shared/contracts/enums.contract";

const MAX_CURRENCY_LENGTH = 12;

export interface InstrumentDividendSnapshot {
  readonly id: string;
  readonly userId: string;
  readonly scope: MarketDataScope;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly yahooTicker: string;
  readonly currency: string | null;
  readonly fromDate: string;
  readonly toDate: string;
  readonly dividends: readonly DividendEvent[];
  readonly splits: readonly SplitEvent[];
  readonly fetchedAt: string;
  readonly updatedAt: string;
}

export interface CreateInstrumentDividendSnapshotParams {
  readonly id: string;
  readonly userId: string;
  readonly scope: MarketDataScope;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly yahooTicker: string;
  readonly currency?: string | null | undefined;
  readonly fromDate: string;
  readonly toDate: string;
  readonly dividends: readonly DividendEvent[];
  readonly splits: readonly SplitEvent[];
  readonly fetchedAt: string;
  readonly updatedAt: string;
}

function validateScopeForeignKeys(
  scope: MarketDataScope,
  analysisInstrumentId: string | null,
  watchlistInstrumentId: string | null,
): void {
  if (scope === "analysis") {
    if (
      analysisInstrumentId === null ||
      analysisInstrumentId.trim().length === 0 ||
      watchlistInstrumentId !== null
    ) {
      throw new ValidationError(
        "Un snapshot de dividendos de análisis requiere analysisInstrumentId y watchlistInstrumentId nulo.",
        { scope, analysisInstrumentId, watchlistInstrumentId },
      );
    }
    return;
  }

  if (
    watchlistInstrumentId === null ||
    watchlistInstrumentId.trim().length === 0 ||
    analysisInstrumentId !== null
  ) {
    throw new ValidationError(
      "Un snapshot de dividendos de Watchlist requiere watchlistInstrumentId y analysisInstrumentId nulo.",
      { scope, analysisInstrumentId, watchlistInstrumentId },
    );
  }
}

function normalizeCurrency(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_CURRENCY_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_CURRENCY_LENGTH} caracteres.`, {
      field: "currency",
    });
  }
  return trimmed;
}

function normalizeDividends(raw: readonly DividendEvent[]): DividendEvent[] {
  const result: DividendEvent[] = [];
  for (const item of raw) {
    const parsed = DividendEventSchema.safeParse(item);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Evento de dividendo no válido.",
        { field: "dividends" },
      );
    }
    result.push(parsed.data);
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}

function normalizeSplits(raw: readonly SplitEvent[]): SplitEvent[] {
  const result: SplitEvent[] = [];
  for (const item of raw) {
    const parsed = SplitEventSchema.safeParse(item);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Evento de split no válido.",
        { field: "splits" },
      );
    }
    result.push(parsed.data);
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}

export function createInstrumentDividendSnapshot(
  params: CreateInstrumentDividendSnapshotParams,
): InstrumentDividendSnapshot {
  const parsedScope = MarketDataScopeSchema.safeParse(params.scope);
  if (!parsedScope.success) {
    throw new ValidationError("Ámbito de snapshot de dividendos no válido.", {
      field: "scope",
    });
  }
  validateScopeForeignKeys(
    parsedScope.data,
    params.analysisInstrumentId,
    params.watchlistInstrumentId,
  );

  const parsedTicker = YahooTickerSchema.safeParse(params.yahooTicker);
  if (!parsedTicker.success) {
    throw new ValidationError("Ticker de Yahoo Finance no válido.", {
      field: "yahooTicker",
    });
  }

  if (
    !IsoDateSchema.safeParse(params.fromDate).success ||
    !IsoDateSchema.safeParse(params.toDate).success ||
    params.fromDate > params.toDate
  ) {
    throw new ValidationError(
      "El rango de fechas del snapshot de dividendos no es válido (fromDate <= toDate).",
      { fromDate: params.fromDate, toDate: params.toDate },
    );
  }

  return {
    id: params.id,
    userId: params.userId,
    scope: parsedScope.data,
    analysisInstrumentId: params.analysisInstrumentId,
    watchlistInstrumentId: params.watchlistInstrumentId,
    yahooTicker: parsedTicker.data,
    currency: normalizeCurrency(params.currency),
    fromDate: params.fromDate,
    toDate: params.toDate,
    dividends: normalizeDividends(params.dividends),
    splits: normalizeSplits(params.splits),
    fetchedAt: params.fetchedAt,
    updatedAt: params.updatedAt,
  };
}
