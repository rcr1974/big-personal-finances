import {
  extractImportableCsvRows,
  filterCsvRowsByExistingPeriods,
} from "@/application/use-cases/shared/csv-import-helpers";
import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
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

export interface ImportInstrumentCsvRepositories {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
}

async function persistAnnualInstrumentCsvRows(params: {
  readonly repo: ImportInstrumentCsvRepositories["instrumentAnnualReturns"];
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
    return createInstrumentAnnualReturn({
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

async function persistMonthlyInstrumentCsvRows(params: {
  readonly repo: ImportInstrumentCsvRepositories["instrumentMonthlyReturns"];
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
    createInstrumentMonthlyReturn({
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

export class ImportInstrumentCsvUseCase {
  private readonly unitOfWork: UnitOfWork<ImportInstrumentCsvRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ImportInstrumentCsvRepositories>,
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
      const instrument = await repos.analysisInstruments.findById(
        userId,
        instrumentId,
      );
      if (instrument === null) {
        throw new NotFoundError("Instrumento de análisis no encontrado.", {
          instrumentId,
        });
      }

      const result =
        parsedInput.granularity === "annual"
          ? await persistAnnualInstrumentCsvRows({
              repo: repos.instrumentAnnualReturns,
              userId,
              instrumentId,
              validRows,
              conflictPolicy: parsedInput.conflictPolicy,
              nowIso,
            })
          : await persistMonthlyInstrumentCsvRows({
              repo: repos.instrumentMonthlyReturns,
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
