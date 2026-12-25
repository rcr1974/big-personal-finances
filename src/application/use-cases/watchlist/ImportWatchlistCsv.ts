import {
  extractImportableCsvRows,
  filterCsvRowsByExistingPeriods,
} from "@/application/use-cases/shared/csv-import-helpers";
import { createWatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import { createWatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  InstrumentCsvParser,
  type ParsedCsvRow,
} from "@/domain/services/InstrumentCsvParser";
import type { CsvConflictPolicy } from "@/shared/contracts/enums.contract";
import {
  CsvImportApplyInputSchema,
  type CsvImportApplyInput,
  type CsvImportApplyResponseDto,
} from "@/shared/contracts/instruments.contract";

export interface ImportWatchlistCsvRepositories {
  readonly watchlistInstruments: Pick<WatchlistInstrumentRepository, "findById">;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
}

async function persistAnnualWatchlistCsvRows(params: {
  readonly repo: ImportWatchlistCsvRepositories["watchlistAnnualReturns"];
  readonly userId: string;
  readonly instrumentId: string;
  readonly validRows: readonly ParsedCsvRow[];
  readonly conflictPolicy: CsvConflictPolicy;
  readonly nowIso: string;
}): Promise<{ readonly importedCount: number; readonly skippedCount: number }> {
  const { repo, userId, instrumentId, validRows, conflictPolicy, nowIso } =
    params;
  let rowsToPersist: readonly ParsedCsvRow[] = validRows;
  let skippedCount = 0;

  if (conflictPolicy === "replace_all") {
    await repo.deleteByInstrument(userId, instrumentId);
  } else if (conflictPolicy === "skip_conflicts") {
    const existing = await repo.findByInstrument(userId, instrumentId);
    const filtered = filterCsvRowsByExistingPeriods(
      validRows,
      new Set(existing.map((e) => String(e.year))),
    );
    rowsToPersist = filtered.rowsToPersist;
    skippedCount = filtered.skippedCount;
  }

  const entities = rowsToPersist.map((row) => {
    if (row.returnBps === null) {
      throw new ValidationError(
        `Línea ${row.lineNumber}: falta la rentabilidad anual.`,
      );
    }
    return createWatchlistAnnualReturn({
      id: crypto.randomUUID(),
      userId,
      instrumentId,
      year: Number.parseInt(row.period, 10),
      returnBps: row.returnBps,
      source: "csv",
      updatedAt: nowIso,
    });
  });

  if (entities.length > 0) {
    await repo.upsertMany(userId, entities);
  }

  return { importedCount: entities.length, skippedCount };
}

async function persistMonthlyWatchlistCsvRows(params: {
  readonly repo: ImportWatchlistCsvRepositories["watchlistMonthlyReturns"];
  readonly userId: string;
  readonly instrumentId: string;
  readonly validRows: readonly ParsedCsvRow[];
  readonly conflictPolicy: CsvConflictPolicy;
  readonly nowIso: string;
}): Promise<{ readonly importedCount: number; readonly skippedCount: number }> {
  const { repo, userId, instrumentId, validRows, conflictPolicy, nowIso } =
    params;
  let rowsToPersist: readonly ParsedCsvRow[] = validRows;
  let skippedCount = 0;

  if (conflictPolicy === "replace_all") {
    await repo.deleteByInstrument(userId, instrumentId);
  } else if (conflictPolicy === "skip_conflicts") {
    const existing = await repo.findByInstrument(userId, instrumentId);
    const filtered = filterCsvRowsByExistingPeriods(
      validRows,
      new Set(existing.map((e) => e.yearMonth)),
    );
    rowsToPersist = filtered.rowsToPersist;
    skippedCount = filtered.skippedCount;
  }

  const entities = rowsToPersist.map((row) =>
    createWatchlistMonthlyReturn({
      id: crypto.randomUUID(),
      userId,
      instrumentId,
      yearMonth: row.period,
      closePrice: row.closePrice,
      returnBps: row.returnBps,
      source: "csv",
      updatedAt: nowIso,
    }),
  );

  if (entities.length > 0) {
    await repo.upsertMany(userId, entities);
  }

  return { importedCount: entities.length, skippedCount };
}

export class ImportWatchlistCsvUseCase {
  private readonly unitOfWork: UnitOfWork<ImportWatchlistCsvRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ImportWatchlistCsvRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    instrumentId: string,
    input: CsvImportApplyInput,
  ): Promise<CsvImportApplyResponseDto> {
    const parsedInput = CsvImportApplyInputSchema.parse(input);
    const parsedCsv = InstrumentCsvParser.parse(
      parsedInput.csvContent,
      parsedInput.granularity,
    );
    const { validRows, ignoredEmptyCount } =
      extractImportableCsvRows(parsedCsv);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const instrument = await repos.watchlistInstruments.findById(
        userId,
        instrumentId,
      );
      if (instrument === null) {
        throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
          instrumentId,
        });
      }

      const result =
        parsedInput.granularity === "annual"
          ? await persistAnnualWatchlistCsvRows({
              repo: repos.watchlistAnnualReturns,
              userId,
              instrumentId,
              validRows,
              conflictPolicy: parsedInput.conflictPolicy,
              nowIso,
            })
          : await persistMonthlyWatchlistCsvRows({
              repo: repos.watchlistMonthlyReturns,
              userId,
              instrumentId,
              validRows,
              conflictPolicy: parsedInput.conflictPolicy,
              nowIso,
            });

      return {
        importedCount: result.importedCount,
        skippedCount: result.skippedCount,
        ignoredEmptyCount,
        granularity: parsedInput.granularity,
      };
    });
  }
}
