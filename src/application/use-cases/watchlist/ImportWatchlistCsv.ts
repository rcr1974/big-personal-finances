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
import { InstrumentCsvParser } from "@/domain/services/InstrumentCsvParser";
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

    const errorRows = parsedCsv.rows.filter((row) => row.kind === "error");
    if (parsedCsv.errors.length > 0 || errorRows.length > 0) {
      throw new ValidationError(
        "El archivo CSV contiene errores bloqueantes y no se puede importar.",
        {
          errors: parsedCsv.errors,
          errorCount: errorRows.length,
        },
      );
    }

    const validRows = parsedCsv.rows.filter((row) => row.kind === "valid");
    const ignoredEmptyCount = parsedCsv.rows.filter(
      (row) => row.kind === "ignored_empty",
    ).length;

    if (validRows.length === 0) {
      throw new ValidationError(
        "El archivo CSV no contiene ninguna fila válida para importar.",
      );
    }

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

      if (parsedInput.granularity === "annual") {
        let rowsToPersist = validRows;
        let skippedCount = 0;

        if (parsedInput.conflictPolicy === "replace_all") {
          await repos.watchlistAnnualReturns.deleteByInstrument(
            userId,
            instrumentId,
          );
        } else if (parsedInput.conflictPolicy === "skip_conflicts") {
          const existing =
            await repos.watchlistAnnualReturns.findByInstrument(
              userId,
              instrumentId,
            );
          const existingYears = new Set(existing.map((e) => String(e.year)));
          rowsToPersist = validRows.filter((row) => {
            if (existingYears.has(row.period)) {
              skippedCount += 1;
              return false;
            }
            return true;
          });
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
          await repos.watchlistAnnualReturns.upsertMany(userId, entities);
        }

        return {
          importedCount: entities.length,
          skippedCount,
          ignoredEmptyCount,
          granularity: "annual",
        };
      }

      // Granularidad mensual
      let rowsToPersist = validRows;
      let skippedCount = 0;

      if (parsedInput.conflictPolicy === "replace_all") {
        await repos.watchlistMonthlyReturns.deleteByInstrument(
          userId,
          instrumentId,
        );
      } else if (parsedInput.conflictPolicy === "skip_conflicts") {
        const existing =
          await repos.watchlistMonthlyReturns.findByInstrument(
            userId,
            instrumentId,
          );
        const existingMonths = new Set(existing.map((e) => e.yearMonth));
        rowsToPersist = validRows.filter((row) => {
          if (existingMonths.has(row.period)) {
            skippedCount += 1;
            return false;
          }
          return true;
        });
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
        await repos.watchlistMonthlyReturns.upsertMany(userId, entities);
      }

      return {
        importedCount: entities.length,
        skippedCount,
        ignoredEmptyCount,
        granularity: "monthly",
      };
    });
  }
}
