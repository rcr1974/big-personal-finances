import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { createWatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { createWatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ApplyYahooRangeInputSchema,
  ApplyYahooRangeResponseSchema,
  type ApplyYahooRangeInput,
  type ApplyYahooRangeResponseDto,
} from "@/shared/contracts/market-data.contract";

export interface ApplyYahooRangeRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findById" | "update"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "update"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
}

type ParsedApplyRangeInput = ReturnType<typeof ApplyYahooRangeInputSchema.parse>;

function validateRangeEntries(
  parsed: ParsedApplyRangeInput,
  currentYm: YearMonth,
): void {
  if (parsed.granularity === "monthly") {
    const seenMonths = new Set<string>();
    for (const entry of parsed.entries) {
      if (seenMonths.has(entry.yearMonth)) {
        throw new ValidationError(
          `Hay meses duplicados en la solicitud (${entry.yearMonth}).`,
          { yearMonth: entry.yearMonth },
        );
      }
      seenMonths.add(entry.yearMonth);

      if (YearMonth.parse(entry.yearMonth).isAfter(currentYm)) {
        throw new ValidationError(
          "No se pueden integrar meses futuros posteriores al mes actual.",
          { yearMonth: entry.yearMonth, currentMonth: currentYm.toString() },
        );
      }
    }
    return;
  }

  const seenYears = new Set<number>();
  for (const entry of parsed.entries) {
    if (seenYears.has(entry.year)) {
      throw new ValidationError(
        `Hay años duplicados en la solicitud (${String(entry.year)}).`,
        { year: entry.year },
      );
    }
    seenYears.add(entry.year);

    if (entry.year > currentYm.year) {
      throw new ValidationError(
        "No se pueden integrar años futuros posteriores al año actual.",
        { year: entry.year, currentYear: currentYm.year },
      );
    }
  }
}

async function persistMonthlyRangeEntries<TEntity>(params: {
  readonly repo: {
    findByInstrument(
      userId: string,
      instrumentId: string,
    ): Promise<readonly { readonly yearMonth: string }[]>;
    deleteByInstrument(userId: string, instrumentId: string): Promise<void>;
    upsertMany(userId: string, entities: readonly TEntity[]): Promise<void>;
  };
  readonly createEntity: (entry: {
    readonly id: string;
    readonly userId: string;
    readonly instrumentId: string;
    readonly yearMonth: string;
    readonly closePrice: string | null;
    readonly returnBps: number | null;
    readonly source: "yahoo_finance";
    readonly updatedAt: string;
  }) => TEntity;
  readonly userId: string;
  readonly parsed: Extract<ParsedApplyRangeInput, { granularity: "monthly" }>;
  readonly nowIso: string;
}): Promise<number> {
  const { repo, createEntity, userId, parsed, nowIso } = params;
  const existing = await repo.findByInstrument(userId, parsed.instrumentId);
  const existingPeriods = new Set(existing.map((row) => row.yearMonth));
  const overwrittenCount = parsed.entries.filter((entry) =>
    existingPeriods.has(entry.yearMonth),
  ).length;

  if (parsed.replaceAll) {
    await repo.deleteByInstrument(userId, parsed.instrumentId);
  }

  const entities = parsed.entries.map((entry) =>
    createEntity({
      id: crypto.randomUUID(),
      userId,
      instrumentId: parsed.instrumentId,
      yearMonth: entry.yearMonth,
      closePrice: entry.closePrice,
      returnBps: entry.returnBps,
      source: "yahoo_finance",
      updatedAt: nowIso,
    }),
  );

  await repo.upsertMany(userId, entities);
  return overwrittenCount;
}

async function persistAnnualRangeEntries<TEntity>(params: {
  readonly repo: {
    findByInstrument(
      userId: string,
      instrumentId: string,
    ): Promise<readonly { readonly year: number }[]>;
    deleteByInstrument(userId: string, instrumentId: string): Promise<void>;
    upsertMany(userId: string, entities: readonly TEntity[]): Promise<void>;
  };
  readonly createEntity: (entry: {
    readonly id: string;
    readonly userId: string;
    readonly instrumentId: string;
    readonly year: number;
    readonly returnBps: number;
    readonly source: "yahoo_finance";
    readonly updatedAt: string;
  }) => TEntity;
  readonly userId: string;
  readonly parsed: Extract<ParsedApplyRangeInput, { granularity: "annual" }>;
  readonly nowIso: string;
}): Promise<number> {
  const { repo, createEntity, userId, parsed, nowIso } = params;
  const existing = await repo.findByInstrument(userId, parsed.instrumentId);
  const existingYears = new Set(existing.map((row) => row.year));
  const overwrittenCount = parsed.entries.filter((entry) =>
    existingYears.has(entry.year),
  ).length;

  if (parsed.replaceAll) {
    await repo.deleteByInstrument(userId, parsed.instrumentId);
  }

  const entities = parsed.entries.map((entry) =>
    createEntity({
      id: crypto.randomUUID(),
      userId,
      instrumentId: parsed.instrumentId,
      year: entry.year,
      returnBps: entry.returnBps,
      source: "yahoo_finance",
      updatedAt: nowIso,
    }),
  );

  await repo.upsertMany(userId, entities);
  return overwrittenCount;
}

async function applyAnalysisRange(
  repos: ApplyYahooRangeRepositories,
  userId: string,
  parsed: ParsedApplyRangeInput,
  nowIso: string,
): Promise<{ readonly overwrittenCount: number; readonly tickerSaved: boolean }> {
  const instrument = await repos.analysisInstruments.findById(
    userId,
    parsed.instrumentId,
  );
  if (instrument === null) {
    throw new NotFoundError("Instrumento de análisis no encontrado.", {
      instrumentId: parsed.instrumentId,
    });
  }

  const overwrittenCount =
    parsed.granularity === "monthly"
      ? await persistMonthlyRangeEntries({
          repo: repos.instrumentMonthlyReturns,
          createEntity: createInstrumentMonthlyReturn,
          userId,
          parsed,
          nowIso,
        })
      : await persistAnnualRangeEntries({
          repo: repos.instrumentAnnualReturns,
          createEntity: createInstrumentAnnualReturn,
          userId,
          parsed,
          nowIso,
        });

  let tickerSaved = false;
  if (parsed.saveYahooTicker && instrument.yahooTicker !== parsed.yahooTicker) {
    const updated = updateAnalysisInstrument(
      instrument,
      { yahooTicker: parsed.yahooTicker },
      nowIso,
    );
    await repos.analysisInstruments.update(userId, updated);
    tickerSaved = true;
  }

  return { overwrittenCount, tickerSaved };
}

async function applyWatchlistRange(
  repos: ApplyYahooRangeRepositories,
  userId: string,
  parsed: ParsedApplyRangeInput,
  nowIso: string,
): Promise<{ readonly overwrittenCount: number; readonly tickerSaved: boolean }> {
  const instrument = await repos.watchlistInstruments.findById(
    userId,
    parsed.instrumentId,
  );
  if (instrument === null) {
    throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
      instrumentId: parsed.instrumentId,
    });
  }

  const overwrittenCount =
    parsed.granularity === "monthly"
      ? await persistMonthlyRangeEntries({
          repo: repos.watchlistMonthlyReturns,
          createEntity: createWatchlistMonthlyReturn,
          userId,
          parsed,
          nowIso,
        })
      : await persistAnnualRangeEntries({
          repo: repos.watchlistAnnualReturns,
          createEntity: createWatchlistAnnualReturn,
          userId,
          parsed,
          nowIso,
        });

  let tickerSaved = false;
  if (parsed.saveYahooTicker && instrument.yahooTicker !== parsed.yahooTicker) {
    const updated = updateWatchlistInstrument(
      instrument,
      { yahooTicker: parsed.yahooTicker },
      nowIso,
    );
    await repos.watchlistInstruments.update(userId, updated);
    tickerSaved = true;
  }

  return { overwrittenCount, tickerSaved };
}

export class ApplyYahooHistoricalRangeUseCase {
  private readonly unitOfWork: UnitOfWork<ApplyYahooRangeRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ApplyYahooRangeRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: ApplyYahooRangeInput,
  ): Promise<ApplyYahooRangeResponseDto> {
    const parsed = ApplyYahooRangeInputSchema.parse(input);
    const currentYm = this.clock.currentYearMonth();
    const nowIso = this.clock.nowIso();

    validateRangeEntries(parsed, currentYm);

    return this.unitOfWork.run(async (repos) => {
      const { overwrittenCount, tickerSaved } =
        parsed.scope === "analysis"
          ? await applyAnalysisRange(repos, userId, parsed, nowIso)
          : await applyWatchlistRange(repos, userId, parsed, nowIso);

      return parseOutputDto(ApplyYahooRangeResponseSchema, {
        scope: parsed.scope,
        instrumentId: parsed.instrumentId,
        granularity: parsed.granularity,
        importedCount: parsed.entries.length,
        overwrittenCount,
        tickerSaved,
      });
    });
  }
}
