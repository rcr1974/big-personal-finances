import { createInstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  InstrumentDividendSnapshotRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  RefreshInstrumentDividendsInputSchema,
  type GetInstrumentDividendsResponseDto,
  type RefreshInstrumentDividendsInput,
} from "@/shared/contracts/dividends.contract";
import { buildGetInstrumentDividendsResponse } from "./enrichment-dto.mapper";
import {
  assertTargetInstrumentExists,
  loadAndMaybeSaveTargetTicker,
} from "./enrichment-target.helpers";

const DEFAULT_LOOKBACK_YEARS = 10;
const MAX_RANGE_YEARS = 30;

export interface RefreshInstrumentDividendsRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findById" | "update"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "update"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "findByScopeAndInstrumentId" | "upsert"
  >;
}

export interface RefreshInstrumentDividendsDeps {
  readonly unitOfWork: UnitOfWork<RefreshInstrumentDividendsRepositories>;
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById"
  >;
  readonly marketDataProvider: Pick<
    MarketDataProvider,
    "fetchDividendAndSplitEvents"
  >;
  readonly clock: Clock;
}

function resolveDateRange(
  clock: Clock,
  rawFromDate: string | undefined,
  rawToDate: string | undefined,
): { readonly fromDate: string; readonly toDate: string } {
  const todayIso = clock.todayIso();
  const currentYear = clock.currentYearMonth().year;
  const toDate = rawToDate ?? todayIso;
  const fromDate =
    rawFromDate ?? `${String(currentYear - DEFAULT_LOOKBACK_YEARS)}-01-01`;

  if (fromDate > toDate) {
    throw new ValidationError(
      "La fecha inicial no puede ser posterior a la fecha final.",
      { fromDate, toDate },
    );
  }
  if (toDate > todayIso) {
    throw new ValidationError(
      "La fecha final no puede ser posterior al día actual.",
      { toDate, todayIso },
    );
  }

  const fromYear = Number(fromDate.slice(0, 4));
  const toYear = Number(toDate.slice(0, 4));
  if (toYear - fromYear > MAX_RANGE_YEARS) {
    throw new ValidationError(
      `El rango máximo permitido para consultar dividendos es de ${MAX_RANGE_YEARS} años.`,
      { fromDate, toDate },
    );
  }

  return { fromDate, toDate };
}

export class RefreshInstrumentDividendsUseCase {
  private readonly deps: RefreshInstrumentDividendsDeps;

  constructor(deps: RefreshInstrumentDividendsDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: RefreshInstrumentDividendsInput,
  ): Promise<GetInstrumentDividendsResponseDto> {
    const parsed = RefreshInstrumentDividendsInputSchema.parse(input);
    const { scope, instrumentId, yahooTicker, saveYahooTicker } = parsed;
    const { fromDate, toDate } = resolveDateRange(
      this.deps.clock,
      parsed.fromDate,
      parsed.toDate,
    );

    await assertTargetInstrumentExists({
      scope,
      userId,
      instrumentId,
      analysisInstruments: this.deps.analysisInstruments,
      watchlistInstruments: this.deps.watchlistInstruments,
    });

    const events =
      await this.deps.marketDataProvider.fetchDividendAndSplitEvents({
        symbol: yahooTicker,
        fromDate,
        toDate,
      });

    const nowIso = this.deps.clock.nowIso();
    const currentYear = this.deps.clock.currentYearMonth().year;

    return this.deps.unitOfWork.run(async (repos) => {
      const existingSnapshot =
        await repos.instrumentDividendSnapshots.findByScopeAndInstrumentId(
          userId,
          scope,
          instrumentId,
        );

      const { instrumentName, effectiveTicker } =
        await loadAndMaybeSaveTargetTicker({
          repos,
          scope,
          userId,
          instrumentId,
          yahooTicker,
          saveYahooTicker,
          nowIso,
        });

      const snapshot = createInstrumentDividendSnapshot({
        id: existingSnapshot?.id ?? crypto.randomUUID(),
        userId,
        scope,
        analysisInstrumentId: scope === "analysis" ? instrumentId : null,
        watchlistInstrumentId: scope === "watchlist" ? instrumentId : null,
        yahooTicker,
        currency: events.meta.currency,
        fromDate,
        toDate,
        dividends: events.dividends,
        splits: events.splits,
        fetchedAt: nowIso,
        updatedAt: nowIso,
      });

      await repos.instrumentDividendSnapshots.upsert(userId, snapshot);

      return buildGetInstrumentDividendsResponse({
        scope,
        instrumentId,
        instrumentName,
        yahooTicker: effectiveTicker,
        snapshot,
        currentYear,
      });
    });
  }
}
